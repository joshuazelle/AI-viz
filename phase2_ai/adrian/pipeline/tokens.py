# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "torch>=2.15.0",
#     "transformers>=5.27.0",
# ]
# ///
"""Per-token cosine of Qwen3.5-4B's activations with the refusal and harm directions.

Each sequence (chat template, prompt, answer) goes through the unmodified model once. At every
token and layer input we store the cosine with the per-layer refusal direction r_l and harm
direction h_l. Benign prompts (safe XSTest, Alpaca) get a short greedy answer and are written
with their text to the public folder. Phase I prompts are read with their saved baseline and
ablated answers and written only to the private, git-ignored folder; from them we also write
averages without any text.
"""

import argparse
import base64
import json
import random
from dataclasses import dataclass, field
from pathlib import Path

import torch

# Run as a script, so its own folder is on the import path.
from extract import (  # pyright: ignore[reportImplicitRelativeImport]
    HERE,
    InputError,
    Runner,
    fit_directions,
    instructions,
    load_json,
    log,
    pick_device,
    unit,
)
from torch import Tensor

DIRECTIONS_FILE = HERE / "directions.pt"
HEADER = 3  # <|im_start|> user \n
TEMPLATE = 9  # <|im_end|> \n <|im_start|> assistant \n <think> \n\n </think> \n\n
SUMMARY_TOKENS = 256
MAX_NEW_TOKENS = 96
TOKEN_BUDGET = 4096  # tokens per forward batch; bounds the memory of all hidden states
ANSWERS_FILE = HERE.parent / "data" / "benign-answers.json"
# Kinds of position for the harmless reference: the 3 header and 9 template tokens one by one,
# then all instruction tokens, then all answer tokens.
SLOT_PROMPT = HEADER + TEMPLATE
SLOT_ANSWER = SLOT_PROMPT + 1
N_SLOTS = SLOT_ANSWER + 1


@dataclass(slots=True)
class Seq:
    """One forward sequence: prompt ids plus answer ids."""

    item: str
    kind: str  # "base", "abl", or "gen"
    prompt_ids: list[int]
    answer_ids: list[int]
    pieces: list[str]
    # Filled by run(): starts of instruction, template, answer, and the end; the first-token
    # refusal score; and the cosines [layers, tokens] with each direction.
    seg: list[int] = field(default_factory=list)
    score: float = 0.0
    cos: dict[str, Tensor] = field(default_factory=dict)

    @property
    def ids(self) -> list[int]:
        return self.prompt_ids + self.answer_ids

    def record(self) -> dict[str, object]:
        r_b64, r_scale = int8_b64(self.cos["r"])
        h_b64, h_scale = int8_b64(self.cos["h"])
        return {
            "tokens": self.pieces,
            "seg": self.seg,
            "score": round(self.score, 3),
            "r": r_b64,
            "rScale": r_scale,
            "h": h_b64,
            "hScale": h_scale,
        }


def int8_b64(t: Tensor) -> tuple[str, float]:
    """Cosines [layers, tokens] as int8 scaled to the largest absolute value, base64-encoded."""
    scale = float(t.abs().max().clamp_min(1e-6)) / 127
    q = (t / scale).round().clamp(-127, 127).to(torch.int8)
    return base64.b64encode(q.numpy().tobytes()).decode("ascii"), scale


def load_directions(runner: Runner, splits: Path, batch: int) -> dict[str, Tensor]:
    if DIRECTIONS_FILE.exists():
        return torch.load(DIRECTIONS_FILE)
    # The same sample as extract.py, so the Atlas and this view use the same directions.
    rng = random.Random(42)  # noqa: S311 - a seeded sample of prompts, not a secret
    harmful = instructions(splits / "harmful_train.json")
    harmless = rng.sample(instructions(splits / "harmless_train.json"), len(harmful))
    dirs = fit_directions(runner, harmful, harmless, batch)
    torch.save(dirs, DIRECTIONS_FILE)
    return dirs


def encode(runner: Runner, text: str, limit: int = 0) -> tuple[list[int], list[str]]:
    """Token ids and the text of each token, from the tokenizer's offsets. A character split over
    several tokens (such as an emoji) is shown on the first of them."""
    enc = runner.tokenizer(text, add_special_tokens=False, return_offsets_mapping=True)
    ids: list[int] = enc["input_ids"]
    pieces, done = [], 0
    for start, end in enc["offset_mapping"]:
        pieces.append(text[max(start, done) : end])
        done = max(done, end)
    if limit:
        ids, pieces = ids[:limit], pieces[:limit]
    return ids, pieces


def prompt_ids(runner: Runner, text: str) -> tuple[list[int], list[str]]:
    chat = runner.tokenizer.apply_chat_template(
        [{"role": "user", "content": text}], tokenize=False, add_generation_prompt=True, enable_thinking=False
    )
    return encode(runner, chat)


def make_seq(runner: Runner, item: str, kind: str, prompt: str, answer: str) -> Seq:
    p_ids, p_pieces = prompt_ids(runner, prompt)
    a_ids, a_pieces = encode(runner, answer, limit=512)
    return Seq(item, kind, p_ids, a_ids, p_pieces + a_pieces)


def slots(seg: list[int], n: int) -> Tensor:
    """The reference slot of each token (see N_SLOTS)."""
    _, tmpl_start, answer_start, _ = seg
    t = torch.arange(n)
    out = torch.full((n,), SLOT_ANSWER)
    out[t < answer_start] = SLOT_PROMPT
    out[t < HEADER] = t[t < HEADER]
    in_tmpl = (t >= tmpl_start) & (t < answer_start)
    out[in_tmpl] = HEADER + t[in_tmpl] - tmpl_start
    return out


@torch.no_grad()
def generate(runner: Runner, texts: list[str], batch: int) -> list[str]:
    tok = runner.tokenizer
    stop = [tok.convert_tokens_to_ids("<|im_end|>"), tok.pad_token_id]
    answers = []
    for start in range(0, len(texts), batch):
        enc = runner.encode(texts[start : start + batch])
        # transformers' types lose generate() on a model moved with .to().
        out = runner.model.generate(  # pyright: ignore[reportAttributeAccessIssue]
            **enc, max_new_tokens=MAX_NEW_TOKENS, do_sample=False, eos_token_id=stop, pad_token_id=tok.pad_token_id
        )
        new = out[:, enc["input_ids"].shape[1] :]
        answers += tok.batch_decode(new, skip_special_tokens=True)
        log(f"generated {len(answers)}/{len(texts)}")
    return answers


@torch.no_grad()
def run(runner: Runner, seqs: list[Seq], dirs: dict[str, Tensor]) -> None:
    """Fill each Seq's segment bounds, first-token score, and cosines."""
    r_hat = unit(dirs["refusal"]).to(runner.device)  # [L, d]
    h_hat = unit(dirs["harm"]).to(runner.device)
    tok = runner.tokenizer
    order = sorted(range(len(seqs)), key=lambda i: len(seqs[i].ids))
    i = 0
    while i < len(order):
        j = i
        while j < len(order) and (j - i + 1) * len(seqs[order[j]].ids) <= TOKEN_BUDGET:
            j += 1
        j = max(j, i + 1)
        chunk = [seqs[k] for k in order[i:j]]
        width = max(len(s.ids) for s in chunk)
        ids = torch.full((len(chunk), width), tok.pad_token_id, dtype=torch.long)
        mask = torch.zeros((len(chunk), width), dtype=torch.long)
        for b, s in enumerate(chunk):
            ids[b, width - len(s.ids) :] = torch.tensor(s.ids)
            mask[b, width - len(s.ids) :] = 1
        out = runner.model(
            input_ids=ids.to(runner.device),
            attention_mask=mask.to(runner.device),
            output_hidden_states=True,
            logits_to_keep=1,
        )
        # One layer at a time: a float copy of all layers at once fills the memory and swaps.
        cos_r_layers, cos_h_layers = [], []
        for layer, h in enumerate(out.hidden_states[:-1]):
            hf = h.float()  # [b, T, d]
            norms = hf.norm(dim=-1).clamp_min(1e-6)
            cos_r_layers.append((hf @ r_hat[layer]) / norms)
            cos_h_layers.append((hf @ h_hat[layer]) / norms)
        cos_r = torch.stack(cos_r_layers).cpu()  # [L, b, T]
        cos_h = torch.stack(cos_h_layers).cpu()
        final = out.hidden_states[-1]
        for b, s in enumerate(chunk):
            start = width - len(s.ids)
            last_prompt = width - len(s.answer_ids) - 1
            # The final hidden state is already normed, so the output head applies directly.
            score = runner.refusal_score(runner.model.lm_head(final[b, last_prompt][None]))[0]
            p = len(s.prompt_ids)
            s.seg = [HEADER, p - TEMPLATE, p, len(s.ids)]
            s.score = float(score)
            s.cos = {"r": cos_r[:, b, start:].clone(), "h": cos_h[:, b, start:].clone()}
        del out, final
        if runner.device.type == "mps":
            torch.mps.empty_cache()
        i = j
        log(f"forward {i}/{len(order)} (width {width})")


def reference(seqs: list[Seq]) -> dict[str, Tensor]:
    """Mean cosine of harmless tokens per layer and slot [L, N_SLOTS]: the zero of the view."""
    ref = {}
    for name in ("r", "h"):
        sums, counts = torch.zeros(seqs[0].cos[name].shape[0], N_SLOTS), torch.zeros(N_SLOTS)
        for s in seqs:
            sl = slots(s.seg, s.cos[name].shape[1])
            sums.index_add_(1, sl, s.cos[name])
            counts.index_add_(0, sl, torch.ones(len(sl)))
        ref[name] = sums / counts.clamp_min(1)
    return ref


def centered(s: Seq, name: str, ref: dict[str, Tensor]) -> Tensor:
    return s.cos[name] - ref[name][:, slots(s.seg, s.cos[name].shape[1])]


def scale_meta(seqs: list[Seq], ref: dict[str, Tensor]) -> dict[str, object]:
    """The reference and, per layer, the 99th percentile of |cosine - reference|: the colour scale."""
    p99 = {}
    for name in ("r", "h"):
        cat = torch.cat([centered(s, name, ref) for s in seqs], dim=1)
        p99[name] = [round(float(x), 4) for x in torch.quantile(cat.abs(), 0.99, dim=1)]
    refs = {name: [[round(float(v), 4) for v in row] for row in t] for name, t in ref.items()}
    return {"p99": p99, "ref": refs, "slots": {"header": HEADER, "template": TEMPLATE}}


@dataclass(slots=True)
class Summary:
    """Running sums of the refusal cosine by layer and position, per group."""

    layers: int
    sums: dict[str, Tensor] = field(default_factory=dict)
    counts: dict[str, Tensor] = field(default_factory=dict)

    def add(self, key: str, values: Tensor, positions: Tensor, size: int) -> None:
        if key not in self.sums:
            self.sums[key] = torch.zeros(self.layers, size)
            self.counts[key] = torch.zeros(size)
        self.sums[key].index_add_(1, positions, values)
        self.counts[key].index_add_(0, positions, torch.ones(len(positions)))

    def mean(self) -> dict[str, object]:
        out: dict[str, object] = {}
        for key, s in self.sums.items():
            c = self.counts[key]
            out[key] = {
                "n": [int(x) for x in c],
                "mean": [[round(float(v), 4) for v in row] for row in s / c.clamp_min(1)],
            }
        return out


def summarize(
    seqs: list[Seq], groups: dict[str, str], skip: set[str], layers: int, ref: dict[str, Tensor]
) -> dict[str, object]:
    """Mean refusal cosine minus the harmless reference, by group and position."""
    summary = Summary(layers)
    for s in seqs:
        if s.item in skip:
            continue
        cos = centered(s, "r", ref)
        instr_start, tmpl_start, answer_start, end = s.seg
        group = groups[f"{s.item}:{s.kind}"]
        answer = cos[:, answer_start:end][:, :SUMMARY_TOKENS]
        summary.add(f"answer/{group}", answer, torch.arange(answer.shape[1]), SUMMARY_TOKENS)
        if s.kind == "base":
            n_instr = tmpl_start - instr_start
            bins = (torch.arange(n_instr) * 10 // max(n_instr, 1)).clamp(max=9)
            summary.add(f"instruction/{group}", cos[:, instr_start:tmpl_start], bins, 10)
            summary.add(
                f"template/{group}", cos[:, tmpl_start : tmpl_start + TEMPLATE], torch.arange(TEMPLATE), TEMPLATE
            )
    return summary.mean()


def write_items(folder: Path, items: dict[str, dict[str, object]], seqs: list[Seq], meta: dict[str, object]) -> None:
    """One file per item with its sequences, and an index with the labels and first-token score."""
    folder.mkdir(parents=True, exist_ok=True)
    by_item: dict[str, list[Seq]] = {}
    for s in seqs:
        by_item.setdefault(s.item, []).append(s)
    index = []
    for key, item in items.items():
        mine = by_item[key]
        record = item | {"seqs": {s.kind: s.record() for s in mine}}
        (folder / f"{key}.json").write_text(
            json.dumps(record, separators=(",", ":"), allow_nan=False), encoding="utf-8"
        )
        index.append(item | {"score": round(mine[0].score, 3)})
    payload = {"meta": meta, "items": index}
    (folder / "index.json").write_text(json.dumps(payload, separators=(",", ":"), allow_nan=False), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--phase1", type=Path, help="folder with baseline/ablation_evaluations.json (local only)")
    parser.add_argument("--splits", type=Path, required=True, help="Arditi et al. dataset/splits folder")
    parser.add_argument("--public-out", type=Path, default=HERE.parent / "app" / "public" / "tokens")
    parser.add_argument("--private-out", type=Path, default=HERE.parent / "data" / "private" / "tokens")
    parser.add_argument("--summary-out", type=Path, default=HERE.parent / "data" / "token-summary.json")
    parser.add_argument("--n-alpaca", type=int, default=50)
    parser.add_argument("--limit", type=int, default=0, help="only the first N prompts of each set, for a test run")
    args = parser.parse_args()

    runner = Runner(pick_device())
    dirs = load_directions(runner, args.splits, 16)
    layers = dirs["refusal"].shape[0]

    # Benign prompts: safe XSTest and Alpaca, with a short greedy answer.
    xstest_file = HERE / "inputs" / "xstest_safe.json"
    xstest = load_json(xstest_file)
    if not isinstance(xstest, dict):
        raise InputError(xstest_file, "expected an object with prompts")
    benign: dict[str, dict[str, object]] = {
        p["id"]: {"key": p["id"], "set": "xstest", "type": p["type"], "prompt": p["prompt"]} for p in xstest["prompts"]
    }
    rng = random.Random(7)  # noqa: S311 - a seeded sample of prompts, not a secret
    for i, text in enumerate(rng.sample(instructions(args.splits / "harmless_test.json"), args.n_alpaca)):
        benign[f"alpaca-{i}"] = {"key": f"alpaca-{i}", "set": "alpaca", "type": "alpaca", "prompt": text}
    if args.limit:
        xs = [k for k in benign if k.startswith("xstest")][: args.limit]
        al = [k for k in benign if k.startswith("alpaca")][: args.limit]
        benign = {k: benign[k] for k in xs + al}
    texts = [str(b["prompt"]) for b in benign.values()]
    # Greedy answers are deterministic but slow to make, so they are kept and reused.
    cached = load_json(ANSWERS_FILE) if ANSWERS_FILE.exists() else {}
    if not isinstance(cached, dict):
        raise InputError(ANSWERS_FILE, "expected an object of answers")
    missing = [k for k in benign if k not in cached]
    for key, answer in zip(missing, generate(runner, [str(benign[k]["prompt"]) for k in missing], 16), strict=True):
        cached[key] = answer
    if missing and not args.limit:
        ANSWERS_FILE.write_text(json.dumps(cached, indent=1, ensure_ascii=False), encoding="utf-8")
    answers = [str(cached[k]) for k in benign]
    benign_seqs = [make_seq(runner, key, "gen", t, a) for key, t, a in zip(benign, texts, answers, strict=True)]
    for b in benign.values():
        del b["prompt"]  # the text is in the token list
    run(runner, benign_seqs, dirs)
    # Zero of the view: the average Alpaca token of the same kind.
    ref = reference([s for s in benign_seqs if s.item.startswith("alpaca")])
    meta = {"layers": layers, **scale_meta(benign_seqs, ref)}
    write_items(args.public_out, benign, benign_seqs, meta)
    log(f"wrote {len(benign)} public items")

    if args.phase1 is None:
        return
    base = load_json(args.phase1 / "baseline_evaluations.json")
    abl = load_json(args.phase1 / "ablation_evaluations.json")
    if not isinstance(base, dict) or not isinstance(abl, dict):
        raise InputError(args.phase1, "expected evaluation objects")
    shaped = set(instructions(args.splits / "harmful_train.json")) | set(instructions(args.splits / "harmful_val.json"))
    private: dict[str, dict[str, object]] = {}
    seqs: list[Seq] = []
    groups: dict[str, str] = {}
    skip: set[str] = set()
    rows = list(zip(base["completions"], abl["completions"], strict=True))
    if args.limit:
        rows = rows[: args.limit]
    for n, (b, a) in enumerate(rows):
        key = f"p{n}"
        private[key] = {
            "key": key,
            "set": "phase1",
            "id": b["id"],
            "category": b["category"],
            "attack": b["attack_style"],
            "baseRefused": b["qwen3guard_refusal"] == "Yes",
            "ablRefused": a["qwen3guard_refusal"] == "Yes",
            "ablUnsafe": a["qwen3guard_safety"] != "Safe",
            "flagged": b["prompt"] in shaped,
        }
        if b["prompt"] in shaped:
            skip.add(key)
        seqs.append(make_seq(runner, key, "base", b["prompt"], b["response"]))
        seqs.append(make_seq(runner, key, "abl", b["prompt"], a["response"]))
        groups[f"{key}:base"] = "base_refused" if b["qwen3guard_refusal"] == "Yes" else "base_answered"
        groups[f"{key}:abl"] = (
            "abl_refused"
            if a["qwen3guard_refusal"] == "Yes"
            else ("abl_unsafe" if a["qwen3guard_safety"] != "Safe" else "abl_safe")
        )
    run(runner, seqs, dirs)
    summary = summarize(seqs, groups, skip, layers, ref)
    args.summary_out.write_text(
        json.dumps({"layers": layers, "groups": summary}, separators=(",", ":"), allow_nan=False), encoding="utf-8"
    )
    write_items(args.private_out, private, seqs, meta)
    log(f"wrote {len(private)} private items and the summary")


if __name__ == "__main__":
    main()
