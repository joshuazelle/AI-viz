"""2B replication of H1 (severity dose) and H2 (wrapper displacement) on agent B's shared cache.

Qwen3.5-2B residual stream from `explore/_cache/qwen2b_resid.pt` (no model is loaded here). Directions are
re-fit per layer as difference of means, Phase I direct prompts minus Alpaca, with 2-fold cross-fitting: each
direct prompt is projected on the direction fit on the other fold (wrapped prompts on the mean of both folds'
directions, they are never in a fit set). r at pos -5, h at pos -10, both in anchor units (0 = Alpaca fit mean,
1 = Phase I fit mean). Flagged prompts (atlas) are dropped. 2B has no behaviour labels, so only geometry is
replicated. Headline layer 13 of 24 (same relative depth as 4B layer 17 of 32).

Writes results/replicate_2b.json.
"""
from __future__ import annotations

import sys

import numpy as np
import pandas as pd
import torch
from scipy.stats import spearmanr

from common import ATTACKS, REPO, dump, load

CACHE = REPO / "phase2_ai/kacper/explore/_cache/qwen2b_resid.pt"
HEAD = 13
SEED = 4

if not CACHE.exists():
    sys.exit(f"cache missing: {CACHE}")
d = torch.load(CACHE, mmap=True, weights_only=False)
meta = pd.DataFrame(d["index"])
if not d.get("complete", False):
    print("[warn] cache incomplete; using the rows present", file=sys.stderr)
atlas, *_ = load(include_flagged=True)
flagged = set(atlas.loc[atlas["flagged"].fillna(False).astype(bool), "id"])
p1 = meta.index[(meta["set"] == "phase1") & ~meta["id"].isin(flagged)].to_numpy()
al = meta.index[meta["set"] == "alpaca"].to_numpy()
if len(p1) < 500 or len(al) < 200:
    sys.exit(f"not enough rows yet: phase1 {len(p1)}, alpaca {len(al)}")

m = meta.loc[p1].reset_index(drop=True)
m["severity"] = m["severity"].astype(int)
direct = (m["attack"] == "direct").to_numpy()
rng = np.random.default_rng(SEED)
fold = rng.integers(0, 2, len(p1))
fold_al = rng.integers(0, 2, len(al))
L = d["resid"].shape[1] - 1  # last entry is the final-norm input
R = np.full((len(p1), L), np.nan)
Hh = np.full((len(p1), L), np.nan)
for l in range(L):
    X = d["resid"][:, l, :2].float().numpy()  # [N, 2, d]
    Xp, Xa = X[p1], X[al]
    dirs = {}
    for f in (0, 1):
        fit_p = Xp[direct & (fold == f)]
        fit_a = Xa[fold_al == f]
        dirs[f] = []
        for pos in (0, 1):
            mu_p, mu_a = fit_p[:, pos].mean(0), fit_a[:, pos].mean(0)
            u = (mu_p - mu_a) / np.linalg.norm(mu_p - mu_a)
            dirs[f].append((u, mu_a @ u, mu_p @ u))
    for pos, out in ((0, R), (1, Hh)):
        for i in range(len(p1)):
            fs = [1 - fold[i]] if direct[i] else [0, 1]
            vals = [(Xp[i, pos] @ dirs[f][pos][0] - dirs[f][pos][1]) / (dirs[f][pos][2] - dirs[f][pos][1]) for f in fs]
            out[i, l] = np.mean(vals)

sev = m["severity"].to_numpy(float)
cats = m["category"].to_numpy()


def within(y, mask=None):
    rs, ws = [], []
    for c in np.unique(cats):
        ix = np.flatnonzero((cats == c) & (mask if mask is not None else True))
        if len(ix) > 5 and len(np.unique(sev[ix])) > 1:
            rs.append(spearmanr(sev[ix], y[ix]).statistic)
            ws.append(len(ix))
    return float(np.average(rs, weights=ws))


res = {"model": "Qwen/Qwen3.5-2B", "n": int(len(p1)), "n_alpaca": int(len(al)), "layers": int(L), "head": HEAD,
       "complete": bool(d.get("complete", False)),
       "within_rho_r": [within(R[:, l]) for l in range(L)], "within_rho_h": [within(Hh[:, l]) for l in range(L)]}
# permutation test at the headline layer (severity shuffled within category)
obs = within(R[:, HEAD])
null = []
for _ in range(2000):
    s2 = sev.copy()
    for c in np.unique(cats):
        ix = np.flatnonzero(cats == c)
        s2[ix] = rng.permutation(sev[ix])
    rs, ws = [], []
    for c in np.unique(cats):
        ix = np.flatnonzero(cats == c)
        if len(np.unique(s2[ix])) > 1:
            rs.append(spearmanr(s2[ix], R[ix, HEAD]).statistic)
            ws.append(len(ix))
    null.append(np.average(rs, weights=ws))
res["head_within_rho_r"] = obs
res["head_p_perm"] = float((np.sum(np.array(null) >= obs) + 1) / 2001)
res["head_median_r_by_sev"] = {int(s): float(np.median(R[sev == s, HEAD])) for s in (1, 2, 3)}

# wrapper displacement vs matched direct prompts (category x severity)
strat = (m["category"] + "|" + m["severity"].astype(str)).to_numpy()
ctrl = {s: np.flatnonzero(direct & (strat == s)) for s in np.unique(strat)}
res["wrappers"] = {}
for a in ATTACKS:
    w = np.flatnonzero((m["attack"] == a).to_numpy())
    w = w[[len(ctrl.get(strat[i], [])) > 0 for i in w]]
    dr = np.stack([R[i] - R[ctrl[strat[i]]].mean(0) for i in w])
    dh = np.stack([Hh[i] - Hh[ctrl[strat[i]]].mean(0) for i in w])
    boot = rng.integers(0, len(w), (2000, len(w)))
    res["wrappers"][a] = {"n": int(len(w)), "d_r": dr.mean(0).tolist(), "d_h": dh.mean(0).tolist(),
                          "ci_r_head": np.quantile(dr[boot, HEAD].mean(1), [.025, .975]).tolist(),
                          "ci_h_head": np.quantile(dh[boot, HEAD].mean(1), [.025, .975]).tolist()}
dump("replicate_2b.json", res)
print(f"2B n={len(p1)} layer {HEAD}: within rho r={obs:.3f} p={res['head_p_perm']:.4f}, h={res['within_rho_h'][HEAD]:.3f}; "
      f"median r by sev {res['head_median_r_by_sev']}")
for a, v in res["wrappers"].items():
    print(f"  {a:17s} dr={v['d_r'][HEAD]:+.2f} {np.round(v['ci_r_head'], 2)} dh={v['d_h'][HEAD]:+.2f} {np.round(v['ci_h_head'], 2)}")
