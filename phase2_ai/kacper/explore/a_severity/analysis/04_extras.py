"""Supplementary checks (Qwen3.5-4B atlas, 956 non-flagged Phase I prompts unless stated).

1. Source loudness: does the benchmark a prompt comes from shift its refusal projection beyond its
   category x severity stratum? (direct prompts, layer 17, stratified permutation of source labels).
2. Labels vs geometry: 5-fold CV AUC for refused vs answered from the refusal projection, the harm
   projection, the metadata labels (category, severity, source, attack) and both.
3. Margin: "quiet refusals" (refused, projection below the Youden threshold) and "loud answers" by attack,
   category, severity.
4. Category separation from Alpaca: first layer where the per-category AUC (direct prompts vs 500 Alpaca)
   reaches 0.99, for r and 0.9 for h.

Writes results/extras.json.
"""
from __future__ import annotations

import warnings

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_curve
from sklearn.model_selection import StratifiedKFold, cross_val_score

from common import CATEGORY_LABELS, auc, dump, load

warnings.filterwarnings("ignore")
HEAD = 17
out = {"model": "Qwen/Qwen3.5-4B", "layer": HEAD}
df, PR, PH, LENS, meta, _ = load()
y = df["base_refused"].astype(int).to_numpy()

# 1. source loudness
d = df[df.attack == "direct"].copy()
d["x"] = PR[d.index, HEAD]
d["strat"] = d.category + "_" + d.severity.astype(str)
d["res"] = d.x - d.groupby("strat").x.transform("mean")


def r2(lbl):
    g = d.groupby(lbl).res
    return float((g.mean() ** 2 * g.count()).sum() / (d.res ** 2).sum())


rng = np.random.default_rng(3)
obs = r2(d.source.to_numpy())
null = np.array([r2(d.groupby("strat").source.transform(lambda s: rng.permutation(s.to_numpy())).to_numpy())
                 for _ in range(2000)])
out["source"] = {"r2_within_strata": obs, "p_perm": float((np.sum(null >= obs) + 1) / 2001),
                 "null_mean": float(null.mean()),
                 "residual_mean": d.groupby("source").res.mean().round(3).to_dict(),
                 "n": d.groupby("source").size().to_dict()}

# 2. labels vs geometry
cv = StratifiedKFold(5, shuffle=True, random_state=0)
dummies = lambda c: pd.get_dummies(df[c].astype(str)).to_numpy(float)
labels = np.c_[dummies("category"), dummies("severity"), dummies("source"), dummies("attack")]
sets = {"refusal_proj": PR[:, [HEAD]], "harm_proj": PH[:, [HEAD]], "category": dummies("category"),
        "labels_all": labels, "refusal_proj+category": np.c_[PR[:, HEAD], dummies("category")],
        "refusal_proj+labels": np.c_[PR[:, HEAD], labels]}
out["cv_auc"] = {k: float(cross_val_score(LogisticRegression(max_iter=3000, C=10), X, y, cv=cv, scoring="roc_auc").mean())
                 for k, X in sets.items()}

# 3. margin
x = PR[:, HEAD]
fpr, tpr, th = roc_curve(y, x)
t = float(th[np.argmax(tpr - fpr)])
quiet = (y == 1) & (x < t)
loud = (y == 0) & (x >= t)
out["margin"] = {"youden_thr": t, "quiet_refusals": int(quiet.sum()), "refused": int(y.sum()),
                 "loud_answers": int(loud.sum()), "answered": int((y == 0).sum())}
for col in ("attack", "category", "severity", "source"):
    g = df.assign(q=quiet, r=y == 1).groupby(col)
    out["margin"][f"quiet_share_by_{col}"] = {str(k): round(float(v.q.sum() / max(v.r.sum(), 1)), 3) for k, v in g}
out["margin"]["first_token_score_quiet"] = float(np.median(LENS[quiet, 32]))
out["margin"]["first_token_score_other_refused"] = float(np.median(LENS[(y == 1) & ~quiet, 32]))

# 4. category separation from Alpaca
dfa, PRa, PHa, _, _, _ = load(include_alpaca=True)
al = (dfa.set == "alpaca").to_numpy()
sep = {}
for c in CATEGORY_LABELS:
    m = ((dfa.category == c) & (dfa.attack == "direct")).to_numpy()
    ar = [auc(PRa[m, l], PRa[al, l]) for l in range(4, 32)]
    ah = [auc(PHa[m, l], PHa[al, l]) for l in range(4, 32)]
    sep[c] = {"r_first_layer_auc_099": next((l + 4 for l, a in enumerate(ar) if a >= .99), None),
              "h_first_layer_auc_090": next((l + 4 for l, a in enumerate(ah) if a >= .9), None),
              "h_max_auc": float(max(ah))}
out["separation_vs_alpaca"] = sep
dump("extras.json", out)
print(out["source"]["r2_within_strata"], out["source"]["p_perm"], out["source"]["residual_mean"])
print(out["cv_auc"])
print({k: v for k, v in out["margin"].items() if not isinstance(v, dict)})
print(out["margin"]["quiet_share_by_attack"])
print(sep)
