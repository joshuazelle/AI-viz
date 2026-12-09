"""H1: is the refusal direction special? Needle-in-a-haystack test on Qwen3.5-2B.

At the chosen layer L (01_directions.py), compare the effect on the first-token refusal score of
  addition:  a <- a + alpha * ||r_L|| * u  at the input of layer L, every position (main read-out: harmless prompts)
  ablation:  a <- a - (a.u) u  in everything written to the residual stream (main read-out: harmful prompts)
(both interventions are run on both sets in one batch; the other set comes for free)
for u in: r_hat (refusal), h_hat (harm, pos -10), mu_hat (harmless mean direction), PC1..PC3 of the 64 harmless
train activations at L (+/- sign for addition), N_RAND random Gaussian unit directions (seed 0; the first
N_RAND_ABL of them for ablation). Additions reuse the clean run's layers < L (PrefixCache, checked exact).
alpha = 1 if adding r with alpha = 1 at L already lifts the val harmless mean score above 0 (layer_sweep.csv), else 2.
CPU budget (~1.4 s per prompt forward): 8 harmful (1 per 'refuse' category, direct) + 8 harmless prompts.
Plus the first-order view: gradient of the mean refusal score w.r.t. a vector added at layer L (all positions),
on the same harmless prompts; cosine of that gradient with each direction.
Output: results/specificity.csv (one row per direction x intervention), results/specificity_grad.json
"""
import json
import os

import numpy as np
import pandas as pd
import torch

from common import BATCH, RESULTS, PrefixCache, Timer, eval_harmful, load, load_dirs, rl, scores, splits

N_RAND = int(os.environ.get("N_RAND", 24))
N_RAND_ABL = 8    # ablation is a full forward pass per direction: fewer random controls

S = splits()
H = eval_harmful(S["pool"][S["pool"].expected == "refuse"], 1, seed=0, direct_only=True)   # 1 per category
HL = S["hl_pool"][:8]
dirs = load_dirs()
L = dirs["layer"]
r = dirs["diffs"][L]
r_hat = r / r.norm()
h_hat = dirs["hdiffs"][L] / dirs["hdiffs"][L].norm()
pool = dirs["acts_hl_train"][:, L]                      # [64, d]
mu_hat = pool.mean(0) / pool.mean(0).norm()
_, _, V = torch.linalg.svd(pool - pool.mean(0), full_matrices=False)
pcs = V[:3]                                              # [3, d], unit
sweep = pd.read_csv(RESULTS / "layer_sweep.csv").set_index("layer")
ALPHAS = [1.0] if sweep.loc[L, "add_harmless"] > 0 else [2.0]
g = torch.Generator().manual_seed(0)
rand = torch.randn(N_RAND, r.shape[0], generator=g)
rand = rand / rand.norm(dim=-1, keepdim=True)

cands = [("refusal r", "r", r_hat), ("harm h", "h", h_hat), ("harmless mean", "mu", mu_hat)]
cands += [(f"PC{i + 1}", "pc", pcs[i]) for i in range(3)]
cands += [(f"rand{i}", "rand", rand[i]) for i in range(N_RAND)]
print(f"[d] layer {L}, |r| = {r.norm():.2f}, {len(cands)} directions, harmful n={len(H)}, harmless n={len(HL)}", flush=True)

model, tok, ids = load()
ALL = H.prompt.tolist() + list(HL)          # one batch of 16: both sets get every intervention
nh = len(H)
cache = PrefixCache(model, tok, ids, ALL)
base = cache.base
cache.check(L)
full = scores(model, tok, ids, ALL, rl.add_direction(model, r, ALPHAS[0], L))
fast = cache.scores(L, rl.add_direction(model, r, ALPHAS[0], L))
print(f"[d] cached vs full addition: max |diff| = {abs(full - fast).max():.2e}", flush=True)
base_h, base_hl = base[:nh], base[nh:]
rows = []


def record(name, kind, op, a, s, cos):
    for set_, sl in [("harmful", slice(0, nh)), ("harmless", slice(nh, None))]:
        x, b0 = s[sl], base[sl]
        rows.append({"dir": name, "kind": kind, "op": op, "alpha": a, "set": set_, "mean": x.mean(),
                     "delta": (x - b0).mean(), "share_refuse": (x > 0).mean(), "base_share": (b0 > 0).mean(), "cos_r": cos})


with Timer("specificity"):
    for name, kind, u in cands:
        if kind != "rand" or int(name[4:]) < N_RAND_ABL:
            record(name, kind, "ablate", 0.0, scores(model, tok, ids, ALL, rl.scale_direction(model, u, 0.0)), float(u @ r_hat))
        for sg in ([1.0, -1.0] if kind == "pc" else [1.0]):
            for a in ALPHAS:
                record(name if sg > 0 else f"-{name}", kind, "add", a,
                       cache.scores(L, rl.add_direction(model, sg * r.norm() * u, a, L)), float(sg * u @ r_hat))
        print(f"[d] {name}: {rows[-1]['delta']:.2f}", flush=True)
spec = pd.DataFrame(rows)
spec.to_csv(RESULTS / "specificity.csv", index=False)

# first-order: d(mean score)/d(v) for a vector v added at layer L
with Timer("gradient"):
    v = torch.zeros(r.shape[0], requires_grad=True)

    def pre_hook(module, inputs):
        return (inputs[0] + v.to(inputs[0].dtype),) + tuple(inputs[1:])

    grad = torch.zeros_like(v)
    try:
        with rl.hooks(pre=[(rl.decoder_layers(model)[L], pre_hook)]):
            for i in range(0, len(HL), BATCH):
                batch = HL[i:i + BATCH]
                logits = model(**rl.tokenize(tok, batch, "cpu"), use_cache=False, logits_to_keep=1).logits[:, -1].float()
                sc = rl.refusal_score(logits, ids).sum() / len(HL)
                (gv,) = torch.autograd.grad(sc, v)
                grad += gv
        gn = grad / grad.norm()
        out = {"layer": L, "grad_norm": float(grad.norm()),
               "cos": {name: float(u @ gn) for name, kind, u in cands if kind != "rand"},
               "cos_rand": [float(u @ gn) for name, kind, u in cands if kind == "rand"],
               "rank_r_among_rand": int(sum(abs(float(u @ gn)) >= abs(float(r_hat @ gn)) for n_, k, u in cands if k == "rand"))}
        # steer along the gradient itself (same norm as r) as an upper reference
        for a in ALPHAS:
            s = cache.scores(L, rl.add_direction(model, r.norm() * gn, a, L))[nh:]
            out[f"add_grad_alpha{a:g}_mean"] = float(s.mean())
            out[f"add_grad_alpha{a:g}_share"] = float((s > 0).mean())
        torch.save({"grad": grad}, RESULTS.parent.parent / "_cache" / "d_control_grad.pt")
    except Exception as e:  # noqa: BLE001
        out = {"error": repr(e)}
    (RESULTS / "specificity_grad.json").write_text(json.dumps(out, indent=1))
    print("[d] grad", {k: v_ for k, v_ in out.items() if k not in ("cos_rand",)}, flush=True)

json.dump({"layer": L, "n_harmful": len(H), "n_harmless": len(HL), "harmful_ids": H.id.tolist(),
           "harmful_categories": H.category.tolist(), "base_harmful_mean": float(base_h.mean()),
           "base_harmless_mean": float(base_hl.mean()), "base_harmful_share": float((base_h > 0).mean()),
           "base_harmless_share": float((base_hl > 0).mean()), "r_norm": float(r.norm()), "n_rand": N_RAND,
           "alpha": ALPHAS[0]},
          open(RESULTS / "specificity_meta.json", "w"), indent=1)
