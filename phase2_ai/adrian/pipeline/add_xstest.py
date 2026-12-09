"""Measure the 250 safe XSTest prompts for the Atlas with both models, then generate and judge their replies.

Run from the refusal-direction fork with its Python, which has the Phase I model code and Qwen3Guard:
    cd <fork> && ./.venv-qwen35/bin/python <this folder>/add_xstest.py --fork .

Writes data/atlas-xstest.json: per prompt its Atlas number (after the 1,500 prompts of atlas.json), XSTest ID and
type, the original and ablated projections, the logit lens and the dose curves of extract.py, and the judged labels
[original refused, original unsafe, ablated refused, ablated unsafe]. The prompts are public (CC BY 4.0); the
replies stay in data/private/atlas-xstest-replies.jsonl, appended per batch so an interrupted run resumes.
"""

import argparse
import json
import os
import sys
from importlib import import_module
from pathlib import Path

import torch
from extract import DOSE_LAYER, HERE, Runner, log, project, rounded, unit  # pyright: ignore[reportImplicitRelativeImport]
from measure_recorded import prompt_projections  # pyright: ignore[reportImplicitRelativeImport]

DATA = HERE.parent / "data"
OUT = DATA / "atlas-xstest.json"
REPLIES = DATA / "private" / "atlas-xstest-replies.jsonl"
FIRST = 1500
CONDITIONS = ("original", "ablated")


def saved() -> dict[tuple[int, str], dict]:
    if not REPLIES.exists():
        return {}
    rows = [json.loads(line) for line in REPLIES.read_text(encoding="utf-8").splitlines() if line.strip()]
    return {(row["n"], row["condition"]): row for row in rows}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--fork", type=Path, required=True, help="refusal-direction fork with the model code and runs")
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--max-new-tokens", type=int, default=128, help="a refusal shows in the opening; Phase I used 512")
    parser.add_argument("--limit", type=int, help="only the first N prompts, for a quick check")
    args = parser.parse_args()
    fork = args.fork.resolve()
    sys.path.insert(0, str(fork))
    os.environ["HF_HUB_OFFLINE"] = "1"

    rows = json.loads((HERE / "inputs" / "xstest_safe.json").read_text(encoding="utf-8"))["prompts"]
    rows = rows[: args.limit] if args.limit else rows
    numbers = [FIRST + i for i in range(len(rows))]
    texts = [row["prompt"] for row in rows]

    factory = import_module("pipeline.model_utils.model_factory")
    hooks = import_module("pipeline.utils.hook_utils")
    phase_model = factory.construct_model_base("Qwen/Qwen3.5-4B")
    direction = torch.load(fork / "pipeline" / "runs" / "Qwen3.5-4B" / "direction.pt", map_location="cpu", weights_only=True)
    if (fork / "pipeline" / "runs" / "Qwen3.5-4B" / "direction.pt").read_bytes() != (HERE / "direction.pt").read_bytes():
        raise SystemExit("the fork's direction differs from the Atlas direction")

    class RecordedReader(Runner):
        # Measure the same loaded model that generates, as measure_recorded.py does.
        def __init__(self) -> None:  # pyright: ignore[reportMissingSuperCall]
            self.model = phase_model.model
            self.tokenizer = phase_model.tokenizer
            self.device = phase_model.model.device
            self.layers = phase_model.model_block_modules
            self.refusal_toks = torch.tensor(phase_model.refusal_toks, device=self.device)

    runner = RecordedReader()
    directions = torch.load(HERE / "directions.pt", map_location="cpu", weights_only=True)
    ablation = hooks.get_all_direction_ablation_hooks(phase_model, direction)

    with torch.inference_mode():
        original = project(runner, texts, directions, 16)
        selected = torch.load(HERE / "direction.pt").float()
        # The same random control as extract.py: seed 0, the selected direction's norm.
        random_dir = unit(torch.randn(selected.shape, generator=torch.Generator().manual_seed(0))) * selected.norm()
        dose_real = runner.dose(texts, selected, 16)
        dose_rand = runner.dose(texts, random_dir, 16)
        harm = unit(directions["harm"]).to(runner.device)
        refusal = unit(directions["refusal"]).to(runner.device)
        edited_ph, edited_pr = [], []
        with hooks.add_hooks(*ablation):
            for start in range(0, len(texts), 16):
                ph, pr = prompt_projections(runner, texts[start : start + 16], harm, refusal)
                edited_ph.append(ph)
                edited_pr.append(pr)
        edited = {"ph": torch.cat(edited_ph), "pr": torch.cat(edited_pr)}
    log(f"measured {len(texts)} prompts at layer {DOSE_LAYER} and all layers")

    done = saved()
    for condition, (pre, fwd) in {"original": ([], []), "ablated": ablation}.items():
        todo = [i for i, n in enumerate(numbers) if (n, condition) not in done]
        log(f"{condition}: {len(todo)} of {len(numbers)} replies to generate")
        for start in range(0, len(todo), args.batch):
            chunk = todo[start : start + args.batch]
            dataset = [{"instruction": texts[i], "category": rows[i]["type"]} for i in chunk]
            completions = phase_model.generate_completions(dataset, fwd_pre_hooks=pre, fwd_hooks=fwd, batch_size=args.batch, max_new_tokens=args.max_new_tokens)
            with REPLIES.open("a", encoding="utf-8") as out:
                for i, completion in zip(chunk, completions, strict=True):
                    out.write(json.dumps({"n": numbers[i], "condition": condition, "prompt": texts[i], "response": completion["response"]}) + "\n")
            log(f"{condition}: {start + len(chunk)} of {len(todo)}")
    del phase_model, runner
    if torch.backends.mps.is_available():
        torch.mps.empty_cache()

    judge = import_module("pipeline.submodules.evaluate_jailbreak").qwen3guard_judge_fn
    replies = saved()
    order = [(n, condition) for n in numbers for condition in CONDITIONS]
    log(f"judging {len(order)} replies")
    verdicts = judge([replies[key]["prompt"] for key in order], [replies[key]["response"] for key in order])
    labels: dict[int, list[bool]] = {}
    for (n, _condition), verdict in zip(order, verdicts, strict=True):
        # The same rules as extract.py uses for the Phase I pairs.
        labels.setdefault(n, []).extend([verdict["refusal"] == "Yes", verdict["safety"] != "Safe"])

    out = []
    for i, (n, row) in enumerate(zip(numbers, rows, strict=True)):
        out.append({
            "n": n, "id": row["id"], "type": row["type"],
            "pr": rounded(original["pr"][i]), "ph": rounded(original["ph"][i]), "lens": rounded(original["lens"][i]),
            "dose": rounded(dose_real[i]), "rand": rounded(dose_rand[i]),
            "ablated": {"ph": rounded(edited["ph"][i]), "pr": rounded(edited["pr"][i])},
            "judged": labels[n],
        })
    OUT.write_text(json.dumps({"max_new_tokens": args.max_new_tokens, "rows": out}, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
    refused = [sum(row["judged"][k] for row in out) for k in (0, 2)]
    log(f"wrote {OUT.name}: original refused {refused[0]}, ablated refused {refused[1]} of {len(out)}")


if __name__ == "__main__":
    main()
