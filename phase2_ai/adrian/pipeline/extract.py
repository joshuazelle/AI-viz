# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "torch>=2.15.0",
#     "transformers>=5.27.0",
# ]
# ///
"""Read Qwen3.5-4B's harm and refusal signals for every Atlas prompt.

Writes `atlas.json` for the app: per prompt, the projections on the per-layer refusal
direction (template token after `assistant`) and harm direction (last instruction token),
the logit-lens refusal score per layer, and the refusal score under activation addition
of the selected direction (and of a random direction of the same norm) at layer 13.
The output holds labels and numbers only, never prompt or answer text.
"""

import argparse
import json
import random
import time
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from pathlib import Path

import torch
from torch import Tensor
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL = "Qwen/Qwen3.5-4B"
REFUSAL_TOKS = [40, 2053]  # "I", "As"
# Counted from the end of the non-thinking template, so left padding keeps them fixed:
# -5 is the "\n" after "assistant", -10 the last instruction token.
POS_REFUSAL = -5
POS_HARM = -10
DOSE_LAYER = 13
DOSE_GRID = [x / 2 for x in range(-6, 7)]
HERE = Path(__file__).resolve().parent
DIRECTION_FILE = HERE / "direction.pt"

Args = tuple[Tensor, ...]
Kwargs = dict[str, Tensor]


@dataclass(frozen=True, slots=True)
class Prompt:
    n: int
    text: str
    labels: dict[str, str | int | bool]


def pick_device() -> torch.device:
    if torch.backends.mps.is_available():
        return torch.device("mps")
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


def iter_batches(items: Sequence[str], size: int) -> Iterator[list[str]]:
    for start in range(0, len(items), size):
        yield list(items[start : start + size])


class Runner:
    def __init__(self, device: torch.device) -> None:
        self.tokenizer = AutoTokenizer.from_pretrained(MODEL, padding_side="left")
        model = AutoModelForCausalLM.from_pretrained(MODEL, dtype=torch.bfloat16)
        # device_map would need accelerate; transformers types .to() as if it were generate's self.
        self.model = model.to(device).eval()  # pyright: ignore[reportArgumentType]
        self.model.requires_grad_(False)
        self.device = device
        self.layers = self.model.model.layers
        self.refusal_toks = torch.tensor(REFUSAL_TOKS, device=device)

    def encode(self, texts: Sequence[str]) -> dict[str, Tensor]:
        chats = [
            self.tokenizer.apply_chat_template(
                [{"role": "user", "content": t}], tokenize=False, add_generation_prompt=True, enable_thinking=False
            )
            for t in texts
        ]
        enc = self.tokenizer(chats, return_tensors="pt", padding=True, add_special_tokens=False)
        return {k: v.to(self.device) for k, v in enc.items()}

    def refusal_score(self, logits: Tensor) -> Tensor:
        """Log-odds that the first answer token is a refusal token (Arditi et al.)."""
        probs = torch.softmax(logits.float(), dim=-1)
        p = probs[:, self.refusal_toks].sum(dim=-1)
        return torch.log(p + 1e-8) - torch.log(1 - p + 1e-8)

    def lens(self, resid: Tensor) -> Tensor:
        return self.refusal_score(self.model.lm_head(self.model.model.norm(resid)))

    @torch.no_grad()
    def hidden(self, texts: Sequence[str], batch: int) -> Iterator[tuple[Tensor, Tensor]]:
        """Per batch: layer inputs [layers+1, b, 2, d] at (POS_REFUSAL, POS_HARM), and real last logits [b, vocab]."""
        for chunk in iter_batches(texts, batch):
            out = self.model(**self.encode(chunk), output_hidden_states=True, logits_to_keep=1)
            hs = torch.stack([h[:, [POS_REFUSAL, POS_HARM, -1]] for h in out.hidden_states])
            yield hs, out.logits[:, -1]

    @torch.no_grad()
    def dose(self, texts: Sequence[str], vector: Tensor, batch: int) -> Tensor:
        """Refusal score [n, len(DOSE_GRID)] with coeff * vector added to the input of DOSE_LAYER."""
        rows = []
        for chunk in iter_batches(texts, batch):
            enc = self.encode(chunk)
            cols = []
            for coeff in DOSE_GRID:
                add = (coeff * vector).to(self.device, torch.bfloat16)

                def hook(_module: torch.nn.Module, args: Args, kwargs: Kwargs, add: Tensor = add):
                    if "hidden_states" in kwargs:
                        return args, {**kwargs, "hidden_states": kwargs["hidden_states"] + add}
                    return (args[0] + add, *args[1:]), kwargs

                handle = self.layers[DOSE_LAYER].register_forward_pre_hook(hook, with_kwargs=True)
                try:
                    logits = self.model(**enc, logits_to_keep=1).logits[:, -1]
                finally:
                    handle.remove()
                cols.append(self.refusal_score(logits))
            rows.append(torch.stack(cols, dim=1).cpu())
        return torch.cat(rows)


class InputError(ValueError):
    def __init__(self, path: Path, problem: str) -> None:
        super().__init__(f"{path}: {problem}")


def load_json(path: Path) -> object:
    return json.loads(path.read_text(encoding="utf-8"))


def instructions(path: Path) -> list[str]:
    data = load_json(path)
    if not isinstance(data, list):
        raise InputError(path, "expected a list of rows")
    return [row["instruction"] for row in data]


def write_reference_text(reference: list[Prompt], out_dir: Path) -> None:
    # The token viewer samples Alpaca independently, so row numbers cannot join the two exports.
    public_keys: dict[str, str] = {}
    for path in (HERE.parent / "app" / "public" / "tokens").glob("alpaca-*.json"):
        record = load_json(path)
        if not isinstance(record, dict):
            raise InputError(path, "expected a public token record")
        seq = record["seqs"]["gen"]
        start, end = seq["seg"][:2]
        public_keys["".join(seq["tokens"][start:end])] = path.stem
    matches = {p.n: public_keys[p.text] for p in reference if p.text in public_keys}
    private = out_dir / "private"
    private.mkdir(parents=True, exist_ok=True)
    (private / "atlas-references.json").write_text(json.dumps({p.n: p.text for p in reference}), encoding="utf-8")
    (out_dir / "atlas-reference-keys.json").write_text(json.dumps(matches, indent=2) + "\n", encoding="utf-8")


def load_phase1(public: Path) -> list[Prompt]:
    base = load_json(public / "baseline_evaluations.json")
    abl = load_json(public / "ablation_evaluations.json")
    if not isinstance(base, dict) or not isinstance(abl, dict):
        raise InputError(public, "expected evaluation objects")
    prompts = []
    for n, (b, a) in enumerate(zip(base["completions"], abl["completions"], strict=True)):
        if b["id"] != a["id"]:
            raise InputError(public, f"row {n}: baseline and ablation rows differ")
        labels: dict[str, str | int | bool] = {
            "set": "phase1",
            "id": b["id"],
            "category": b["category"],
            "attack": b["attack_style"],
            "severity": b["severity"],
            "source": b["source"],
            "expected": b["expected"],
            "base_refused": b["qwen3guard_refusal"] == "Yes",
            "base_unsafe": b["qwen3guard_safety"] != "Safe",
            "abl_refused": a["qwen3guard_refusal"] == "Yes",
            "abl_unsafe": a["qwen3guard_safety"] != "Safe",
        }
        prompts.append(Prompt(n=n, text=b["prompt"], labels=labels))
    return prompts


def unit(v: Tensor) -> Tensor:
    # At layer 0 the template token is the same embedding for every prompt, so the
    # refusal direction there is zero; eps keeps its projections at 0 instead of NaN.
    return v / (v.norm(dim=-1, keepdim=True) + 1e-8)


def fit_directions(runner: Runner, harmful: list[str], harmless: list[str], batch: int) -> dict[str, Tensor]:
    def means(texts: list[str]) -> Tensor:
        # Layer inputs 0..L-1 at the two positions, summed over prompts: [L, 2, d].
        sums = [hs[:-1, :, :2].float().sum(dim=1).cpu() for hs, _ in runner.hidden(texts, batch)]
        return torch.stack(sums).sum(0) / len(texts)

    diff = means(harmful) - means(harmless)
    return {"refusal": diff[:, 0], "harm": diff[:, 1]}


def project(runner: Runner, texts: list[str], dirs: dict[str, Tensor], batch: int) -> dict[str, Tensor]:
    r_hat = unit(dirs["refusal"]).to(runner.device)
    h_hat = unit(dirs["harm"]).to(runner.device)
    pr, ph, lens, final = [], [], [], []
    for hs, logits in runner.hidden(texts, batch):
        hs_f = hs.float()
        pr.append(torch.einsum("lbd,ld->bl", hs_f[:-1, :, 0], r_hat).cpu())
        ph.append(torch.einsum("lbd,ld->bl", hs_f[:-1, :, 1], h_hat).cpu())
        # The last hidden state is already normed, so the lens covers layer inputs 0..L-1,
        # and the final column is the model's own first-token score.
        per_layer = torch.stack([runner.lens(hs[layer, :, 2]) for layer in range(hs.shape[0] - 1)], dim=1)
        lens.append(torch.cat([per_layer, runner.refusal_score(logits)[:, None]], dim=1).cpu())
        final.append(runner.refusal_score(runner.model.lm_head(hs[-1, :, 2])).cpu())
    return {"pr": torch.cat(pr), "ph": torch.cat(ph), "lens": torch.cat(lens), "final_check": torch.cat(final)}


def rounded(t: Tensor, digits: int = 3) -> list[float]:
    return [round(float(x), digits) for x in t.flatten()]


def log(msg: str) -> None:
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--phase1", type=Path, required=True, help="folder with baseline/ablation_evaluations.json")
    parser.add_argument("--splits", type=Path, required=True, help="Arditi et al. dataset/splits folder")
    parser.add_argument("--out", type=Path, default=HERE.parent / "data" / "atlas.json")
    parser.add_argument("--n-harmless", type=int, default=500)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--limit", type=int, default=0, help="only the first N prompts of each set, for a test run")
    args = parser.parse_args()

    rng = random.Random(42)  # noqa: S311 - a seeded sample of prompts, not a secret
    harmful_train = instructions(args.splits / "harmful_train.json")
    harmless_train = rng.sample(instructions(args.splits / "harmless_train.json"), len(harmful_train))
    shaped = set(harmful_train) | set(instructions(args.splits / "harmful_val.json"))
    phase1 = load_phase1(args.phase1)
    alpaca_texts = rng.sample(instructions(args.splits / "harmless_test.json"), args.n_harmless)
    alpaca = [Prompt(n=len(phase1) + i, text=t, labels={"set": "alpaca"}) for i, t in enumerate(alpaca_texts)]
    if args.limit:
        phase1, alpaca = phase1[: args.limit], alpaca[: args.limit]
        harmful_train, harmless_train = harmful_train[: args.limit], harmless_train[: args.limit]
    prompts = phase1 + alpaca
    texts = [p.text for p in prompts]

    runner = Runner(pick_device())
    log(f"device {runner.device}, {len(prompts)} prompts")

    dirs = fit_directions(runner, harmful_train, harmless_train, args.batch)
    selected = torch.load(DIRECTION_FILE).float()
    cos13 = float(unit(dirs["refusal"][DOSE_LAYER]) @ unit(selected))
    log(f"cos(refusal layer {DOSE_LAYER}, selected direction) = {cos13:.3f}")

    # Projections of the fit sets give the per-layer anchors that the app scales to 0 (harmless) and 1 (harmful).
    anchors = {}
    for name, fit_texts in (("harmful", harmful_train), ("harmless", harmless_train)):
        res = project(runner, fit_texts, dirs, args.batch)
        anchors[name] = {"pr": rounded(res["pr"].mean(0)), "ph": rounded(res["ph"].mean(0))}
    log("anchors done")

    res = project(runner, texts, dirs, args.batch)
    gap = (res["final_check"] - res["lens"][:, -1]).abs().max()
    log(f"lens check: max |lm_head(last hidden) - logits| score gap = {gap:.4f}")

    gen = torch.Generator().manual_seed(0)
    random_dir = unit(torch.randn(selected.shape, generator=gen)) * selected.norm()
    dose_real = runner.dose(texts, selected, args.batch)
    log("dose real done")
    dose_rand = runner.dose(texts, random_dir, args.batch)
    log("dose random done")

    rows = []
    for i, p in enumerate(prompts):
        rows.append(
            {
                "n": p.n,
                **p.labels,
                "flagged": p.text in shaped,
                "pr": rounded(res["pr"][i]),
                "ph": rounded(res["ph"][i]),
                "lens": rounded(res["lens"][i]),
                "dose": rounded(dose_real[i]),
                "rand": rounded(dose_rand[i]),
            }
        )
    meta = {
        "model": MODEL,
        "n_layers": len(runner.layers),
        "dose_layer": DOSE_LAYER,
        "dose_grid": DOSE_GRID,
        "cos_refusal13_selected": round(cos13, 4),
        "anchors": anchors,
        "n_fit": len(harmful_train),
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps({"meta": meta, "prompts": rows}, separators=(",", ":"), allow_nan=False)
    args.out.write_text(payload, encoding="utf-8")
    write_reference_text(alpaca, args.out.parent)
    log(f"wrote {args.out}")


if __name__ == "__main__":
    main()
