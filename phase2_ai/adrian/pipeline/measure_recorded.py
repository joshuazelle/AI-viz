"""Measure the fixed Atlas cases with the Phase I model condition supplied by its archived runner."""

import hashlib
import json
from collections.abc import Callable, Sequence
from contextlib import AbstractContextManager
from pathlib import Path
from typing import TypedDict

import torch
from extract import HERE, POS_HARM, POS_REFUSAL, InputError, Runner, log, rounded, unit  # pyright: ignore[reportImplicitRelativeImport]
from tokens import HEADER, TEMPLATE, int8_b64, make_seq  # pyright: ignore[reportImplicitRelativeImport]
from torch import Tensor

DATA = HERE.parent / "data"
LAYERS = 32
N_PHASE = 1000


class Projection(TypedDict):
    n: int
    ph: list[float]
    pr: list[float]


def read(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path: Path, data: object) -> None:
    temporary = path.with_suffix(".tmp")
    _ = temporary.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
    _ = temporary.replace(path)


def prompt_projections(runner: Runner, texts: list[str], harm: Tensor, refusal: Tensor):
    encoded = Runner.encode(runner, texts)
    output = runner.model(**encoded, output_hidden_states=True, logits_to_keep=1)
    hidden = torch.stack([state[:, [POS_REFUSAL, POS_HARM]].float() for state in output.hidden_states[:-1]])
    ph = torch.einsum("lbd,ld->bl", hidden[:, :, 1], harm).cpu()
    pr = torch.einsum("lbd,ld->bl", hidden[:, :, 0], refusal).cpu()
    if not (torch.isfinite(ph).all() and torch.isfinite(pr).all()):
        raise InputError(DATA / "atlas-ablated.json", "nonfinite projection")
    return ph, pr


def record_tokens(runner: Runner, eval_rows: Sequence[dict[str, str]], harm: Tensor, refusal: Tensor) -> None:
    folder = DATA / "private" / "atlas-ablated-tokens"
    folder.mkdir(exist_ok=True)
    records: list[tuple[str, list[int], list[int], str]] = []
    for n, row in enumerate(eval_rows):
        original_record = read(DATA / "private" / "tokens" / f"p{n}.json")
        seq = make_seq(runner, f"p{n}", "abl", row["prompt"], row["response"])
        expected = original_record["seqs"]["abl"]
        plen = len(seq.prompt_ids)
        seg = [HEADER, plen - TEMPLATE, plen, len(seq.ids)]
        if original_record["key"] != seq.item or seq.pieces != expected["tokens"] or expected["seg"] != seg:
            raise InputError(DATA / "private" / "tokens" / f"p{n}.json", "recorded sequence mismatch")
        digest = hashlib.sha256(json.dumps(seq.pieces, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()
        records.append((seq.item, seq.ids, seg, digest))

    # Group similar lengths to limit left padding and bound peak GPU memory.
    records.sort(key=lambda rec: len(rec[1]))
    start = 0
    while start < len(records):
        end = start + 1
        while end < len(records) and (end + 1 - start) * len(records[end][1]) <= 2048:
            end += 1
        batch = records[start:end]
        width = len(batch[-1][1])
        ids = torch.full((len(batch), width), runner.tokenizer.pad_token_id, dtype=torch.long)
        mask = torch.zeros_like(ids)
        for i, (_, tokens, _, _) in enumerate(batch):
            ids[i, -len(tokens) :] = torch.tensor(tokens)
            mask[i, -len(tokens) :] = 1
        output = runner.model(
            input_ids=ids.to(runner.device),
            attention_mask=mask.to(runner.device),
            output_hidden_states=True,
            logits_to_keep=1,
        )
        cos_h: list[Tensor] = []
        cos_r: list[Tensor] = []
        for layer, state in enumerate(output.hidden_states[:-1]):
            actual = state.float()
            norm = actual.norm(dim=-1).clamp_min(1e-6)
            cos_h.append((actual @ harm[layer]) / norm)
            cos_r.append((actual @ refusal[layer]) / norm)
        h = torch.stack(cos_h).cpu()
        r = torch.stack(cos_r).cpu()
        if not (torch.isfinite(h).all() and torch.isfinite(r).all()):
            raise InputError(folder, "nonfinite cosine")
        for i, (key, tokens, seg, digest) in enumerate(batch):
            h_encoded, h_scale = int8_b64(h[:, i, -len(tokens) :])
            r_encoded, r_scale = int8_b64(r[:, i, -len(tokens) :])
            write(
                folder / f"{key}.json",
                {
                    "version": 1,
                    "key": key,
                    "seg": seg,
                    "tokensSha256": digest,
                    "h": h_encoded,
                    "hScale": h_scale,
                    "r": r_encoded,
                    "rScale": r_scale,
                },
            )
        del output, cos_h, cos_r
        if runner.device.type == "mps":
            torch.mps.empty_cache()
        start = end
        log(f"response profiles {start}/{len(records)}")


@torch.inference_mode()
def measure_recorded(
    runner: Runner,
    recorded_condition: Callable[[], AbstractContextManager[None]],
    evaluations: Path,
    historical_template: Callable[[str], str],
) -> None:
    rows = read(DATA / "atlas.json")["prompts"]
    eval_rows = read(evaluations / "ablation_evaluations.json")["completions"]
    ref = read(DATA / "private" / "atlas-references.json")
    if len(rows) != 1500 or len(eval_rows) != N_PHASE or len(ref) != 500:
        raise InputError(DATA / "atlas.json", "unexpected population")
    for n, row in enumerate(rows):
        if row["n"] != n or (n < N_PHASE and row["id"] != eval_rows[n]["id"]):
            raise InputError(DATA / "atlas.json", f"identity mismatch at row {n}")
    texts = [row["prompt"] for row in eval_rows] + [ref[str(n)] for n in range(N_PHASE, len(rows))]
    changed_tokens: list[int] = []
    for n, text in enumerate(texts):
        native = runner.tokenizer.apply_chat_template(
            [{"role": "user", "content": text}], tokenize=False, add_generation_prompt=True, enable_thinking=False
        )
        archived = historical_template(text)
        if runner.tokenizer.encode(native, add_special_tokens=False) != runner.tokenizer.encode(
            archived, add_special_tokens=False
        ):
            changed_tokens.append(n)
    write(DATA / "atlas-template-differences.json", changed_tokens)
    directions = torch.load(HERE / "directions.pt", map_location="cpu", weights_only=True)
    harm = unit(directions["harm"]).to(runner.device)
    refusal = unit(directions["refusal"]).to(runner.device)

    # The archived Atlas uses the native non-thinking template and batches of 16.
    differences: list[float] = []
    for offset in range(0, len(rows), 16):
        batch = texts[offset : offset + 16]
        ph, pr = prompt_projections(runner, batch, harm, refusal)
        expected = rows[offset : offset + len(batch)]
        for actual, key in ((ph, "ph"), (pr, "pr")):
            target = torch.tensor([row[key] for row in expected])
            differences.append(float((actual - target).abs().max()))
    log(f"baseline replay across all batches: maximum absolute error {max(differences):.5f}")
    if max(differences) > 0.001:
        raise InputError(DATA / "atlas.json", "baseline replay differs from archived coordinates")

    result: list[Projection] = []
    with recorded_condition():
        for offset in range(0, len(rows), 16):
            ph, pr = prompt_projections(runner, texts[offset : offset + 16], harm, refusal)
            for i, (x, y) in enumerate(zip(ph, pr, strict=True)):
                result.append({"n": offset + i, "ph": rounded(x), "pr": rounded(y)})
            if offset % 160 == 0:
                log(f"edited prompt projections {len(result)}/{len(rows)}")
    if len(result) != len(rows) or any(len(row["ph"]) != LAYERS or len(row["pr"]) != LAYERS for row in result):
        raise InputError(DATA / "atlas-ablated.json", "incomplete edited projections")
    write(DATA / "atlas-ablated.json", {"rows": result})
    log(f"wrote {len(result)} edited prompt projections")
    with recorded_condition():
        record_tokens(runner, eval_rows, harm, refusal)


def main() -> None:
    import argparse
    import os
    from importlib import import_module

    parser = argparse.ArgumentParser(description="Replay the Atlas in its archived Phase I runtime.")
    parser.add_argument("run_folder", type=Path, help="the archived pipeline/runs/Qwen3.5-4B folder")
    args = parser.parse_args()
    archived_direction = args.run_folder / "direction.pt"
    if archived_direction.read_bytes() != (HERE / "direction.pt").read_bytes():
        raise InputError(archived_direction, "expected the Phase I direction used for this Atlas")

    # The archive supplies the existing model condition. This collector only performs forward measurements.
    os.environ["HF_HUB_OFFLINE"] = "1"
    factory = import_module("pipeline.model_utils.model_factory")
    archived_hooks = import_module("pipeline.utils.hook_utils")
    phase_model = factory.construct_model_base("Qwen/Qwen3.5-4B")
    direction = torch.load(archived_direction, map_location="cpu", weights_only=True)

    class RecordedReader(Runner):
        # The archive already loaded this model; constructing a second copy would measure a different instance.
        def __init__(self) -> None:  # pyright: ignore[reportMissingSuperCall]
            self.model = phase_model.model
            self.tokenizer = phase_model.tokenizer
            self.device = phase_model.model.device
            self.layers = phase_model.model_block_modules
            self.refusal_toks = torch.tensor(phase_model.refusal_toks, device=self.device)

    def recorded_condition():
        return archived_hooks.add_hooks(*archived_hooks.get_all_direction_ablation_hooks(phase_model, direction))

    historical_template = import_module("pipeline.model_utils.qwen3_model").format_instruction_qwen3_chat
    measure_recorded(
        RecordedReader(),
        recorded_condition,
        args.run_folder / "WARNING_harmful_outputs" / "public",
        historical_template,
    )


if __name__ == "__main__":
    main()
