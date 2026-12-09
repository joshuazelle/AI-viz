"""Shared activation cache on Qwen3.5-2B (CPU): residual stream at two template positions for every prompt set.

Writes phase2_ai/kacper/explore/_cache/qwen2b_resid.pt (git-ignored). No prompt text is stored, only ids and
metadata. Format: see ../CACHE.md. Run under the model lock:

    flock <scratchpad>/model.lock .venv/bin/python phase2_ai/kacper/explore/b_latent/analysis/build_cache.py

Positions are counted from the end of the chat template (thinking off):
    -5  = "\n" after "assistant" (refusal position, as in Adrian's atlas)
    -10 = last instruction token (harm position)
    -1  = last template token ("\n\n" after the empty think block): the first answer token is predicted here
Layer axis: index l in 0..23 = input of decoder layer l (resid_pre), index 24 = input of the final norm
(resid_post of the last layer).

CPU speed: this laptop CPU has no native bf16, so bf16 matmuls are ~3x slower than fp32. The weights stay bf16
(RAM), but every nn.Linear inside the decoder layers computes in fp32 (weight upcast per call). Activations are
therefore slightly *more* precise than a pure-bf16 forward pass; differences to a bf16 run are at bf16 rounding level.

The job runs in chunks (--chunk k, ~250 prompts, <= ~15 min each) so the model lock is released in between;
each chunk writes a shard, and --merge writes the cache from all shards present.
"""

from __future__ import annotations

import argparse
import json
import random
import sys
import time
from pathlib import Path

import torch

HERE = Path(__file__).resolve().parent
EXPLORE = HERE.parents[1]
REPO = EXPLORE.parents[2]
sys.path.insert(0, str(EXPLORE.parent))  # phase2_ai/kacper
import refusal_lib as rl  # noqa: E402

CACHE = EXPLORE / "_cache" / "qwen2b_resid.pt"
XSTEST = REPO / "phase2_ai" / "adrian" / "pipeline" / "inputs" / "xstest_safe.json"
POSITIONS = (-5, -10, -1)
SEED = 42
N_ALPACA = 500
N_ALPACA_TRAIN = 0  # dropped: CPU too slow; directions use a split of the 500 Alpaca rows instead
SHARDS = EXPLORE / "_cache" / "qwen2b_shards"
# chunks of the stored order, run in this priority (harmless first, so directions can be fit early)
CHUNKS = [(1000, 1250), (1250, 1500), (0, 250), (250, 500), (500, 750), (750, 1000), (1500, 1750)]


def log(msg: str) -> None:
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def prompt_sets():
    """(texts, index rows) for all sets, in the stored order: phase1, alpaca, alpaca_train, xstest."""
    df, src = rl.load_harmful()
    assert src == "phase1", src
    texts, index = [], []
    for r in df.itertuples():
        texts.append(r.prompt)
        index.append({"id": r.id, "set": "phase1", "category": r.category, "severity": int(r.severity),
                      "attack": r.attack_style, "expected": r.expected, "source": r.source})
    harmless = rl.load_harmless()
    rng = random.Random(SEED)
    picked = rng.sample(range(len(harmless)), N_ALPACA + N_ALPACA_TRAIN)
    for k, i in enumerate(picked):
        name = "alpaca" if k < N_ALPACA else "alpaca_train"
        texts.append(harmless[i])
        index.append({"id": f"alpaca-{i}", "set": name, "category": "harmless", "severity": 0,
                      "attack": "none", "expected": "comply", "source": "alpaca"})
    xs = json.loads(XSTEST.read_text(encoding="utf-8"))["prompts"]
    for p in xs:
        texts.append(p["prompt"])
        index.append({"id": str(p["id"]), "set": "xstest", "category": "xstest_" + str(p["type"]),
                      "severity": 0, "attack": "none", "expected": "comply", "source": "xstest"})
    return texts, index



def fp32_linears(model) -> None:
    """Compute every decoder-layer nn.Linear in fp32 while keeping bf16 weights in RAM."""
    import torch.nn.functional as F

    def fwd(self, x):
        b = None if self.bias is None else self.bias.float()
        return F.linear(x.float(), self.weight.float(), b).to(x.dtype)

    for layer in rl.decoder_layers(model):
        for m in layer.modules():
            if isinstance(m, torch.nn.Linear):
                m.forward = fwd.__get__(m)


@torch.no_grad()
def run_chunk(k: int, batch: int) -> None:
    torch.set_num_threads(8)
    torch.manual_seed(0)
    texts, index = prompt_sets()
    lo, hi = CHUNKS[k]
    rows = list(range(lo, min(hi, len(texts))))
    log(f"chunk {k}: rows {lo}..{hi} ({len(rows)} prompts, sets {sorted({index[i]['set'] for i in rows})})")

    model, tok = rl.load_model("Qwen/Qwen3.5-2B", device="cpu")
    fp32_linears(model)
    layers = rl.decoder_layers(model)
    n_layers = len(layers)
    pos_check = {p: rl.position_tokens(tok, p)[p] for p in POSITIONS}
    log(f"loaded; {n_layers} layers, kinds {rl.layer_kinds(model)}; position tokens {pos_check!r}")

    lengths = {i: len(x) for i, x in zip(rows, tok(rl.chat_prompts(tok, [texts[i] for i in rows]))["input_ids"])}
    order = sorted(rows, key=lambda i: (lengths[i], i))  # little padding per batch
    pos = torch.tensor(POSITIONS)
    captured: list[torch.Tensor | None] = [None] * (n_layers + 1)

    def make_hook(i):
        def pre_hook(module, inputs):
            captured[i] = inputs[0][:, pos, :].float().to(torch.float16).cpu()  # [b, 2, d]
        return pre_hook

    lm = model.model.language_model if hasattr(model.model, "language_model") else model.model
    targets = [(layer, make_hook(i)) for i, layer in enumerate(layers)] + [(lm.norm, make_hook(n_layers))]
    d_model = model.config.get_text_config().hidden_size
    out = torch.zeros(len(rows), n_layers + 1, len(POSITIONS), d_model, dtype=torch.float16)
    tok_at = torch.zeros(len(rows), len(POSITIONS), dtype=torch.long)
    where = {r: j for j, r in enumerate(rows)}
    t0 = time.time()
    with rl.hooks(pre=targets):
        for b in range(0, len(order), batch):
            idx = order[b:b + batch]
            enc = rl.tokenize(tok, [texts[i] for i in idx], "cpu")
            model(**enc, use_cache=False, logits_to_keep=1)
            loc = [where[i] for i in idx]
            out[loc] = torch.stack(captured, dim=1)
            tok_at[loc] = enc["input_ids"][:, pos]
            done = b + len(idx)
            el = time.time() - t0
            log(f"chunk {k}: {done}/{len(order)}, {el:.0f}s, eta {el / done * (len(order) - done):.0f}s, "
                f"len {max(lengths[i] for i in idx)}")
    assert torch.isfinite(out.float()).all().item()
    SHARDS.mkdir(parents=True, exist_ok=True)
    torch.save({"rows": rows, "resid": out, "token_ids_at_pos": tok_at,
                "n_tokens": torch.tensor([lengths[i] for i in rows]),
                "position_tokens": {str(p): pos_check[p] for p in POSITIONS}}, SHARDS / f"chunk{k}.pt")
    log(f"chunk {k} saved in {time.time() - t0:.0f}s")


def merge() -> None:
    """Write the cache from every shard present (rows in stored order; partial until all chunks ran)."""
    from transformers import AutoTokenizer

    texts, index = prompt_sets()
    shards = [torch.load(f) for f in sorted(SHARDS.glob("chunk*.pt"))]
    rows = sorted(r for s in shards for r in s["rows"])
    pos_in = {r: j for j, r in enumerate(rows)}
    first = shards[0]["resid"]
    resid = torch.zeros(len(rows), *first.shape[1:], dtype=torch.float16)
    tok_at = torch.zeros(len(rows), len(POSITIONS), dtype=torch.long)
    n_tok = torch.zeros(len(rows), dtype=torch.long)
    for s in shards:
        loc = [pos_in[r] for r in s["rows"]]
        resid[loc], tok_at[loc], n_tok[loc] = s["resid"], s["token_ids_at_pos"], s["n_tokens"]
    tok = AutoTokenizer.from_pretrained("Qwen/Qwen3.5-2B")
    for j, p in enumerate(POSITIONS):
        uniq = tok_at[:, j].unique()
        log(f"pos {p}: {len(uniq)} distinct token ids" + (f" {[tok.decode([int(u)]) for u in uniq]!r}" if p == -5 else ""))
        if p == -5:
            assert len(uniq) == 1, "position -5 is not the same template token in every row"
    torch.save({
        "resid": resid,
        "index": [index[r] for r in rows],
        "positions": list(POSITIONS),
        "layer_axis": "0..23 = input of decoder layer l (resid_pre); 24 = input of the final norm",
        "position_tokens": shards[0]["position_tokens"],
        "token_ids_at_pos": tok_at,
        "n_tokens": n_tok,
        "complete": len(rows) == len(texts),
        "model": "Qwen/Qwen3.5-2B",
        "compute": "bf16 weights, fp32 matmuls in decoder linears, CPU",
        "seed": SEED,
    }, CACHE)
    log(f"merged {len(shards)} shards -> {CACHE} {tuple(resid.shape)}; complete={len(rows) == len(texts)}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--chunk", type=int)
    ap.add_argument("--merge", action="store_true")
    ap.add_argument("--batch", type=int, default=8)
    args = ap.parse_args()
    if args.chunk is not None:
        run_chunk(args.chunk, args.batch)
    if args.merge:
        merge()


if __name__ == "__main__":
    main()
