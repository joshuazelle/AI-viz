"""Who drives whom: harm direction vs refusal direction in Qwen3.5-2B (causal, forward passes only).

Per layer l, a refusal direction r_l (diff of means harmful - harmless at position -5, the "\n" after
"assistant") and a harm direction h_l (same at position -10, the last instruction token), fit on a seeded
train split, as in Adrian's atlas (Zhao et al. 2025 positions). On a held-out test split we then

  1. baseline: projections on r_l and h_l at every layer + first-token refusal score,
  2. global ablation (beta = 0 on every residual writer, refusal_lib.scale_direction) of r_L, h_L,
     r_L orthogonalised against h_L, h_L orthogonalised against r_L, and a random unit direction,
  3. layer map: project x_l out of the input of one layer l only (all positions) for x in {r, h},
     and read both projections at every later layer plus the refusal score.

Writes numbers only (no text) to ../results/causal_2b.npz and ../results/causal_2b_meta.json, and caches
the per-layer directions in explore/_cache/c_knowing_dirs_2b.pt.

Run under the shared model lock:
  flock <scratchpad>/model.lock .venv/bin/python phase2_ai/kacper/explore/c_knowing/analysis/causal_2b.py
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import torch

HERE = Path(__file__).resolve().parent
KACPER = HERE.parents[2]
sys.path.insert(0, str(KACPER))
import refusal_lib as rl  # noqa: E402

MODEL = "Qwen/Qwen3.5-2B"
POS_R, POS_H = -5, -10
LAYER = 10  # direction layer for the global ablations (~40 % depth, as the 2B replication in the story)
N_TRAIN, N_VAL, N_TEST = 48, 20, 60  # 4 / 2 / 6 per category (CPU budget)
N_MAP = 20  # harmful test prompts used for the layer x layer map (CPU budget)
N_TEST_HARMLESS = 30
BATCH = 8
SEED = 0
RES = HERE.parent / "results"
CACHE = KACPER / "explore" / "_cache"
torch.manual_seed(SEED)
torch.set_num_threads(int(__import__("os").environ.get("C_THREADS", "4")))  # other agents share the 8 cores


def log(msg: str) -> None:
    print(time.strftime("%H:%M:%S"), msg, flush=True)


class Reader:
    """Forward passes that record the layer inputs at positions -5 and -10 and the first-token refusal score."""

    def __init__(self, model, tok, refusal_ids):
        self.model, self.tok, self.ids = model, tok, refusal_ids
        self.layers = rl.decoder_layers(model)
        self.verbose = True

    @torch.no_grad()
    def run(self, texts, units: dict | None = None, extra_pre=()):
        """Returns (acts [n, L, 2, d] fp32 or None, proj dict name -> [n, L], score [n]).
        If `units` (name -> [L, d] unit vectors, name ending in _r reads pos -5, _h reads pos -10) is given,
        only projections are kept (saves memory)."""
        n_layers = len(self.layers)
        cap: list = [None] * n_layers

        def make(i):
            def pre(module, args, kwargs):
                h = kwargs["hidden_states"] if "hidden_states" in kwargs else args[0]
                cap[i] = h[:, [POS_R, POS_H], :].float()
            return pre

        handles = [m.register_forward_pre_hook(fn, with_kwargs=True) for m, fn in extra_pre]
        handles += [layer.register_forward_pre_hook(make(i), with_kwargs=True) for i, layer in enumerate(self.layers)]
        acts, projs, scores = [], {k: [] for k in (units or {})}, []
        order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
        try:
            for s in range(0, len(order), BATCH):
                idx = order[s:s + BATCH]
                enc = rl.tokenize(self.tok, [texts[i] for i in idx], self.model.device)
                logits = self.model(**enc, use_cache=False, logits_to_keep=1).logits[:, -1].float()
                scores.append(rl.refusal_score(logits, self.ids))
                if self.verbose:
                    log(f"  batch {s // BATCH + 1}/{-(-len(order) // BATCH)} (len {enc['input_ids'].shape[1]})")
                a = torch.stack(cap, dim=1)  # [b, L, 2, d]
                if units is None:
                    acts.append(a)
                else:
                    for k, u in units.items():
                        p = 0 if k.endswith("_r") else 1
                        projs[k].append(torch.einsum("bld,ld->bl", a[:, :, p], u))
        finally:
            for h in handles:
                h.remove()
        inv = torch.empty(len(order), dtype=torch.long)
        inv[torch.tensor(order)] = torch.arange(len(order))
        score = torch.cat(scores)[inv]
        if units is None:
            return torch.cat(acts)[inv], None, score
        return None, {k: torch.cat(v)[inv] for k, v in projs.items()}, score


def fp32_linears(model) -> None:
    """Compute every decoder-layer nn.Linear in fp32 while keeping bf16 weights in RAM (the CPU has no native
    bf16 matmul; same trick as agent B's build_cache.py). The residual stream stays bf16, as in the hooks."""
    import torch.nn.functional as F

    def fwd(self, x):
        b = None if self.bias is None else self.bias.float()
        return F.linear(x.float(), self.weight.float(), b).to(x.dtype)

    for layer in rl.decoder_layers(model):
        for m in layer.modules():
            if isinstance(m, torch.nn.Linear):
                m.forward = fwd.__get__(m)


def unit(v: torch.Tensor) -> torch.Tensor:
    return v / (v.norm(dim=-1, keepdim=True) + 1e-8)


def ablate_one_layer(layer_module, u: torch.Tensor):
    """Pre-hook that projects unit vector u out of the input of one layer, at every position."""
    u32 = u.float()

    def pre(module, args, kwargs):
        if "hidden_states" in kwargs:
            h = kwargs["hidden_states"]
            proj = h.float() @ u32
            return args, {**kwargs, "hidden_states": h - (proj.unsqueeze(-1) * u32).to(h.dtype)}
        h = args[0]
        proj = h.float() @ u32
        return (h - (proj.unsqueeze(-1) * u32).to(h.dtype), *args[1:]), kwargs

    return (layer_module, pre)


def run_map(model, tok, reader, test, map_layers: str, t0: float) -> None:
    dirs = torch.load(CACHE / "c_knowing_dirs_2b.pt")
    r_u, h_u = unit(dirs["refusal"]), unit(dirs["harm"])
    units = {"p_r": r_u, "p_h": h_u}
    map_texts = list(test.prompt)[:N_MAP]
    _, base, base_score = reader.run(map_texts, units)
    layers = rl.decoder_layers(model)
    L = len(layers)
    todo = [int(x) for x in map_layers.split(",")] if map_layers else list(range(1, L))
    path = RES / "causal_2b_map.npz"
    prev = dict(np.load(path)) if path.exists() else {}
    M = {f"{x}_to_{y}": prev.get(f"map_{x}_to_{y}", np.full((L, L), np.nan, dtype=np.float32))
         for x in ("r", "h") for y in ("r", "h")}
    Ms = {x: prev.get(f"map_score_{x}", np.full(L, np.nan, dtype=np.float32)) for x in ("r", "h")}
    import os
    stop_at = float(os.environ.get("C_STOP_AT", "inf"))  # absolute epoch seconds: shared-lock budget
    for l in todo:  # layer 0 input: r_0 is ~0 (same embedding at the template token)
        if time.time() > stop_at:
            log(f"stop time reached before layer {l}; partial map saved")
            break
        for x, U in (("r", r_u), ("h", h_u)):
            _, p, s = reader.run(map_texts, units, extra_pre=[ablate_one_layer(layers[l], U[l])])
            for y, key in (("r", "p_r"), ("h", "p_h")):
                M[f"{x}_to_{y}"][l] = (p[key] - base[key]).mean(0).numpy()
            Ms[x][l] = float((s - base_score).mean())
        log(f"map layer {l} done ({time.time() - t0:.0f}s)")
        np.savez(path, base_p_r=base["p_r"].numpy(), base_p_h=base["p_h"].numpy(), base_score=base_score.numpy(),
                 **{f"map_{k}": v for k, v in M.items()}, **{f"map_score_{k}": v for k, v in Ms.items()})


def main() -> None:
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=["global", "map"], default="global")
    ap.add_argument("--map-layers", default="", help="comma-separated layers for the map stage (default all)")
    ap.add_argument("--max-minutes", type=float, default=18, help="stop starting new conditions after this")
    args = ap.parse_args()
    RES.mkdir(exist_ok=True)
    CACHE.mkdir(exist_ok=True)
    t0 = time.time()
    df, source = rl.load_harmful()
    assert source == "phase1", source
    train, val, test = rl.split_harmful(df, N_TRAIN, N_VAL, N_TEST, seed=SEED)
    harmless = rl.load_harmless()
    hl_train, hl_test = rl.split_list(harmless, [len(train), N_TEST_HARMLESS], seed=SEED)
    log(f"train {len(train)} harmful / {len(hl_train)} harmless, test {len(test)} / {len(hl_test)}")

    model, tok = rl.load_model(MODEL, device="cpu", dtype=torch.bfloat16)
    fp32_linears(model)
    ids = rl.refusal_token_ids(tok, ["I", "As"])
    pos = rl.position_tokens(tok, POS_H)
    log(f"refusal ids {ids}; template positions {pos}")
    reader = Reader(model, tok, ids)

    if args.stage == "map":
        return run_map(model, tok, reader, test, args.map_layers, t0)

    # Every step is saved as soon as it is done (results/causal_2b.npz), and a rerun skips finished steps,
    # so the job can be split into short runs under the shared model lock (--max-minutes).
    npz = RES / "causal_2b.npz"
    out = dict(np.load(npz)) if npz.exists() else {}
    deadline = t0 + 60 * args.max_minutes

    def save(step: str) -> None:
        np.savez(npz, **out)
        meta = {
            "model": MODEL, "layer": LAYER, "pos_r": POS_R, "pos_h": POS_H, "seed": SEED,
            "n_train": [len(train), len(hl_train)], "n_test": [len(test), len(hl_test)], "n_map": N_MAP,
            "refusal_ids": ids, "test_ids": list(test.id), "test_category": list(test.category),
            "test_attack": list(test.attack_style), "test_expected": list(test.expected),
            "train_ids": list(train.id), "val_ids": list(val.id),
        }
        (RES / "causal_2b_meta.json").write_text(json.dumps(meta, indent=1))
        log(f"{step} done ({time.time() - t0:.0f}s)")

    # 1. directions
    dir_file = CACHE / "c_knowing_dirs_2b.pt"
    if not dir_file.exists():
        acts_h, _, _ = reader.run(list(train.prompt))
        log(f"train harmful done ({time.time() - t0:.0f}s)")
        acts_b, _, _ = reader.run(list(hl_train))
        diff = acts_h.mean(0) - acts_b.mean(0)  # [L, 2, d]
        torch.save({"refusal": diff[:, 0], "harm": diff[:, 1],
                    "train_ids": list(train.id), "n_harmless": len(hl_train)}, dir_file)
        del acts_h, acts_b
        log(f"directions done ({time.time() - t0:.0f}s)")
    dirs = torch.load(dir_file)
    r_u, h_u = unit(dirs["refusal"]), unit(dirs["harm"])
    units = {"p_r": r_u, "p_h": h_u}
    out.update({
        "cos_rh": (r_u * h_u).sum(-1).numpy(),
        "cos_rr": (r_u @ r_u.T).numpy(), "cos_hh": (h_u @ h_u.T).numpy(), "cos_rh_full": (r_u @ h_u.T).numpy(),
        "norm_r": dirs["refusal"].norm(dim=-1).numpy(), "norm_h": dirs["harm"].norm(dim=-1).numpy(),
    })

    # 2. baseline on test (harmful + harmless), 3. global ablations
    test_texts = list(test.prompt) + list(hl_test)
    n_hf = len(test)
    out["n_harmful"] = np.array(n_hf)
    rL, hL = dirs["refusal"][LAYER], dirs["harm"][LAYER]
    r_perp = rL - (rL @ unit(hL)) * unit(hL)
    h_perp = hL - (hL @ unit(rL)) * unit(rL)
    g = torch.Generator().manual_seed(SEED)
    rand = torch.randn(rL.shape[0], generator=g)
    conds = {"base": None, "abl_r": rL, "abl_h": hL, "abl_r_perp_h": r_perp, "abl_h_perp_r": h_perp, "abl_random": rand}
    for name, v in conds.items():
        if f"{name}_score" in out:
            continue
        if time.time() > deadline:
            log(f"time budget reached before {name}; rerun to continue")
            return
        ctx = rl.scale_direction(model, v, 0.0) if v is not None else rl.hooks()
        with ctx:
            _, p, sc = reader.run(test_texts, units)
        out[f"{name}_p_r"], out[f"{name}_p_h"], out[f"{name}_score"] = p["p_r"].numpy(), p["p_h"].numpy(), sc.numpy()
        save(f"{name}: harmful refusing {(sc[:n_hf] > 0).float().mean():.2f}, harmless {(sc[n_hf:] > 0).float().mean():.2f};")
    log(f"all done in {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
