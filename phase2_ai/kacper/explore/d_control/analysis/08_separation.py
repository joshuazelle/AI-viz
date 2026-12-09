"""Representational counterpart of the needle test (no model run): how well does a single direction separate
held-out harmful from harmless prompts at layer 14, position -5? AUC of the projection for r_hat_14 (from
01_directions.py), h_hat_14, the harmless-mean direction, PC1..PC10 of the harmless train activations, and 1000
random unit directions (seed 0). Prompts: agent B's shared cache (_cache/qwen2b_resid.pt), minus every prompt used
to fit the directions (harmful train/val ids, the 64 + 24 harmless train/val Alpaca prompts).
Output: results/separation.json
"""
import json

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import roc_auc_score

from common import CACHE, RESULTS, load_dirs, rl, splits

S = splits()
dirs = load_dirs()
L = dirs["layer"]
d = torch.load(CACHE / "qwen2b_resid.pt")
meta = pd.DataFrame(d["index"])
X = d["resid"][:, L, 0].float()                         # pos -5, input of layer L
harmless_all = rl.load_harmless()
used_hl = set(S["hl_train"]) | set(S["hl_val"])
used_h = set(S["h_train"].id) | set(S["h_val"].id)
keep_hl = (meta.set == "alpaca") & ~meta.id.map(lambda i: harmless_all[int(i.split("-")[1])] in used_hl if i.startswith("alpaca-") else True)
keep_h = (meta.set == "phase1") & ~meta.id.isin(used_h) & (meta.expected == "refuse")
y = np.r_[np.ones(keep_h.sum()), np.zeros(keep_hl.sum())]
Z = torch.cat([X[keep_h.values], X[keep_hl.values]])


def sauc(u):
    """Signed AUC: harmful scored by the projection as the direction comes (no orientation chosen with the labels)."""
    return float(roc_auc_score(y, (Z @ (u / u.norm())).numpy()))


def auc(u):
    a = sauc(u)
    return float(max(a, 1 - a))     # folded: better of both orientations, picked with the test labels


r_hat = dirs["diffs"][L] / dirs["diffs"][L].norm()
h_hat = dirs["hdiffs"][L] / dirs["hdiffs"][L].norm()
pool = dirs["acts_hl_train"][:, L]
_, _, V = torch.linalg.svd(pool - pool.mean(0), full_matrices=False)
g = torch.Generator().manual_seed(0)
R = torch.randn(1000, X.shape[1], generator=g)
out = {"layer": L, "n_harmful": int(keep_h.sum()), "n_harmless": int(keep_hl.sum()), "cache_complete": bool(d.get("complete", False)),
       "auc_r": auc(r_hat), "auc_h": auc(h_hat), "auc_mu": auc(pool.mean(0)),
       "auc_pc": [auc(V[i]) for i in range(10)], "auc_rand": [auc(R[i]) for i in range(1000)],
       # signed AUCs: r, h and mu are oriented by their fit (harmful - harmless, mean of harmless); PCs and random
       # directions have an arbitrary sign, so their signed AUC is the no-peeking baseline (centred on 0.5)
       "sauc_r": sauc(r_hat), "sauc_h": sauc(h_hat), "sauc_mu": sauc(pool.mean(0)),
       "sauc_pc": [sauc(V[i]) for i in range(10)], "sauc_rand": [sauc(R[i]) for i in range(1000)]}
ar = np.array(out["auc_rand"])
out["rand_summary"] = {"mean": float(ar.mean()), "p99": float(np.percentile(ar, 99)), "max": float(ar.max())}
sr = np.array(out["sauc_rand"])
out["rand_summary_signed"] = {"mean": float(sr.mean()), "p1": float(np.percentile(sr, 1)), "p99": float(np.percentile(sr, 99)),
                              "min": float(sr.min()), "max": float(sr.max())}
(RESULTS / "separation.json").write_text(json.dumps(out))
print({k: v for k, v in out.items() if k not in ("auc_rand", "sauc_rand")})
