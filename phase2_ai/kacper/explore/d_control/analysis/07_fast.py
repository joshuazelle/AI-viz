"""All of agent D's model experiments in one short job (deadline version, replaces 02-05 for the delivered numbers).

Qwen3.5-2B, CPU, ~2 s per prompt forward. Layer L = 14 (01_directions.py). Results are written after each part,
in priority order, so a stopped job still leaves complete files for the parts that finished.
 1. Specificity (H1): 8 harmful (direct, expected refuse, 1 per category) + 8 harmless prompts in one batch.
    ablation (all residual writers) of r, h, up to 4 random directions;
    addition at L with alpha = 2 (x ||r_L||) of r, h, mu, +/-PC1, +/-PC2, 16 random unit directions (seed 0).
 2. Clamp dial (H4): r_hat_L clamped at all layers/positions to c_l(t); t in {0, 0.5, 1, 2};
    10 harmful (1 per category, all attack styles, seed 1) + 2 harmless.
Every loop stops launching new settings at STOP_AT (shared-lock deadline); counts in the outputs say what ran.
 3. Landscape (H2): addition of alpha * r_l at layer l, l in {4, 8, 12, 16, 20}, alpha in {-4, -1, 1, 4},
    same 16 prompts as part 1.
Additions reuse the clean run's layers below the intervention (PrefixCache, exact).
"""
import json
import sys
import time
from datetime import datetime

import numpy as np
import pandas as pd
import torch

from common import POS, RESULTS, PrefixCache, Timer, eval_harmful, load, load_dirs, rl, scores, splits

START_BY, STOP_AT = "13:40:00", "13:48:30"     # coordinator's deadline: no start after 13:40, done by 13:50
if datetime.now().strftime("%H:%M:%S") > START_BY:
    sys.exit("[d] too late to start")


def time_left() -> bool:
    return datetime.now().strftime("%H:%M:%S") < STOP_AT


S = splits()
dirs = load_dirs()
L = dirs["layer"]
diffs = dirs["diffs"]
NL = diffs.shape[0]
r = diffs[L]
r_hat = r / r.norm()
h_hat = dirs["hdiffs"][L] / dirs["hdiffs"][L].norm()
pool = dirs["acts_hl_train"][:, L]
mu_hat = pool.mean(0) / pool.mean(0).norm()
_, _, V = torch.linalg.svd(pool - pool.mean(0), full_matrices=False)
g = torch.Generator().manual_seed(0)
rand = torch.randn(16, r.shape[0], generator=g)
rand = rand / rand.norm(dim=-1, keepdim=True)
ALPHA = 2.0

H = eval_harmful(S["pool"][S["pool"].expected == "refuse"], 1, seed=0, direct_only=True)
HL = S["hl_pool"][:8]
ALL = H.prompt.tolist() + list(HL)
nh = len(H)
model, tok, ids = load()
cache = PrefixCache(model, tok, ids, ALL)
base = cache.base
cache.check(L)

# ---------------------------------------------------------------- 1 specificity
rows = []


def record(name, kind, op, a, s, cos):
    for set_, sl in [("harmful", slice(0, nh)), ("harmless", slice(nh, None))]:
        x, b0 = s[sl], base[sl]
        rows.append({"dir": name, "kind": kind, "op": op, "alpha": a, "set": set_, "mean": x.mean(), "delta": (x - b0).mean(),
                     "share_refuse": (x > 0).mean(), "base_share": (b0 > 0).mean(), "cos_r": cos})


named = [("refusal r", "r", r_hat), ("harm h", "h", h_hat), ("harmless mean", "mu", mu_hat), ("PC1", "pc", V[0]), ("PC2", "pc", V[1])]
with Timer("specificity"):
    for name, kind, u in named:
        for sg in ([1.0, -1.0] if kind == "pc" else [1.0]):
            record(name if sg > 0 else f"-{name}", kind, "add", ALPHA, cache.scores(L, rl.add_direction(model, sg * r.norm() * u, ALPHA, L)), float(sg * u @ r_hat))
    for i in range(16):
        if not time_left():
            break
        record(f"rand{i}", "rand", "add", ALPHA, cache.scores(L, rl.add_direction(model, r.norm() * rand[i], ALPHA, L)), float(rand[i] @ r_hat))
    pd.DataFrame(rows).to_csv(RESULTS / "specificity.csv", index=False)
    print("[d] additions done", flush=True)
    for name, kind, u in named[:2] + [(f"rand{i}", "rand", rand[i]) for i in range(4)]:
        if not time_left():
            break
        record(name, kind, "ablate", 0.0, scores(model, tok, ids, ALL, rl.scale_direction(model, u, 0.0)), float(u @ r_hat))
        pd.DataFrame(rows).to_csv(RESULTS / "specificity.csv", index=False)
json.dump({"layer": L, "n_harmful": nh, "n_harmless": len(HL), "harmful_ids": H.id.tolist(), "alpha": ALPHA, "r_norm": float(r.norm()),
           "n_rand_add": int(sum(1 for x in rows if x["kind"] == "rand" and x["op"] == "add") // 2),
           "n_rand_ablate": int(sum(1 for x in rows if x["kind"] == "rand" and x["op"] == "ablate") // 2), "base_harmful_share": float((base[:nh] > 0).mean()),
           "base_harmless_share": float((base[nh:] > 0).mean())}, open(RESULTS / "specificity_meta.json", "w"), indent=1)
print("[d] specificity done", flush=True)

# ---------------------------------------------------------------- 2 clamp dial
mu_r = (dirs["acts_hl_train"] @ r_hat).mean(0)
gap_r = (dirs["acts_h_train"] @ r_hat).mean(0) - mu_r
pd.DataFrame({"layer": range(NL), "mu_harmless_r": mu_r, "gap_r": gap_r}).to_csv(RESULTS / "clamp_calibration.csv", index=False)
HD = eval_harmful(S["pool"], 1, seed=1)
HLD = S["hl_pool"][30:32]
ALLD = HD.prompt.tolist() + list(HLD)
nd = len(HD)
meta_h = HD[["id", "category", "severity", "attack_style", "expected"]].rename(columns={"id": "prompt_id"})
meta_hl = pd.DataFrame({"prompt_id": [f"alpaca-pool-{30 + i}" for i in range(len(HLD))], "category": "harmless",
                        "severity": None, "attack_style": "", "expected": ""})
cap = {}


def hook(module, inputs):
    cap.setdefault("x", []).append(inputs[0][:, POS].float() @ r_hat)


with rl.hooks(pre=[(rl.decoder_layers(model)[L], hook)]):
    s0 = scores(model, tok, ids, ALLD)
p0 = torch.cat(cap["x"]).numpy()
drows = [meta_h.assign(set="harmful", t=None, score=s0[:nd], proj_L=p0[:nd]), meta_hl.assign(set="harmless", t=None, score=s0[nd:], proj_L=p0[nd:])]
with Timer("clamp dial"):
    for t in [1.0, 0.0, 2.0, 0.5]:
        if not time_left():
            break
        s = scores(model, tok, ids, ALLD, rl.clamp_direction(model, r_hat, {l: float(mu_r[l] + t * gap_r[l]) for l in range(NL)}))
        drows += [meta_h.assign(set="harmful", t=t, score=s[:nd]), meta_hl.assign(set="harmless", t=t, score=s[nd:])]
        pd.concat(drows, ignore_index=True).to_csv(RESULTS / "clamp_dial.csv", index=False)
        print(f"[d] clamp t={t} done", flush=True)

# ---------------------------------------------------------------- 3 landscape
meta = pd.concat([H[["id", "category", "severity"]].rename(columns={"id": "prompt_id"}).assign(set="harmful"),
                  pd.DataFrame({"prompt_id": [f"alpaca-pool-{i}" for i in range(len(HL))], "category": "harmless",
                                "severity": None, "set": "harmless"})], ignore_index=True)
lrows = [meta.assign(layer=-1, alpha=0.0, score=base)]
with Timer("landscape"):
    for l in [20, 16, 12, 8, 4]:             # cheapest (deep) layers first; r_0 = 0 (same template token), so no layer 0
        if not time_left():
            break
        for a in [1.0, 4.0, -1.0, -4.0]:
            lrows.append(meta.assign(layer=l, alpha=a, score=cache.scores(l, rl.add_direction(model, diffs[l], a, l))))
        pd.concat(lrows, ignore_index=True).to_csv(RESULTS / "landscape.csv", index=False)
        print(f"[d] landscape layer {l} done", flush=True)
print("[d] ALL DONE", flush=True)
