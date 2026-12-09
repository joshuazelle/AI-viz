"""H3/H4: do categories share one tipping point on the refusal dial?

Qwen3.5-4B atlas, direct Phase I prompts (756 non-flagged; wrapped prompts excluded because some wrappers
refuse without the signal, see 02_wrappers). Outcome = Qwen3Guard "refused" (base model).
Model: logistic regression refused ~ category intercepts + one common slope on the refusal projection
(anchor units). The tipping point of category c is the projection where P(refused) = 0.5.
Test: likelihood ratio, category intercepts vs one global intercept (df = 9), per layer.
CIs: bootstrap within category (1000 reps). Robustness: all 956 prompts; harm direction; free slopes.

Writes results/threshold_layers.csv, results/threshold_stats.json, results/threshold_chart.json.
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.stats import chi2

import os

os.environ.setdefault("OMP_NUM_THREADS", "1")
from common import CATEGORY_LABELS, RESULTS, dump, load  # noqa: E402

SEED = 2
LAYERS = list(range(4, 32))
HEAD = 17
N_BOOT = 1000

df0, PR0, PH0, LENS0, meta, _ = load()


RIDGE = 1e-3  # weak ridge keeps fits finite when a category has (almost) no answered prompts


def nll(beta, X, y):
    z = X @ beta
    return np.sum(np.logaddexp(0, z) - y * z) + RIDGE * beta @ beta


def grad(beta, X, y):
    p = 1 / (1 + np.exp(-(X @ beta)))
    return X.T @ (p - y) + 2 * RIDGE * beta


def fit(X, y, x0=None):
    r = minimize(nll, np.zeros(X.shape[1]) if x0 is None else x0, args=(X, y), jac=grad, method="L-BFGS-B",
                 options={"maxiter": 500})
    return r.x, r.fun


def analyse(df, M, cats, boot: bool, rng):
    y = df["base_refused"].astype(float).to_numpy()
    C = np.stack([(df["category"] == c).to_numpy() for c in cats], 1).astype(float)
    cidx = [np.flatnonzero(C[:, k]) for k in range(len(cats))]
    out = []
    for l in LAYERS:
        x = M[:, l]
        b0, f0 = fit(np.c_[np.ones(len(y)), x], y)
        b1, f1 = fit(np.c_[C, x], y)
        b2, f2 = fit(np.c_[C, C * x[:, None]], y)
        thr = -b1[:-1] / b1[-1]
        row = {"layer": l, "global_thr": -b0[0] / b0[1], "slope": b1[-1], "lr": 2 * (f0 - f1),
               "p_lr": chi2.sf(2 * (f0 - f1), len(cats) - 1), "lr_slopes": 2 * (f1 - f2),
               "p_slopes": chi2.sf(2 * (f1 - f2), len(cats) - 1),
               **{f"thr_{c}": t for c, t in zip(cats, thr)}}
        if boot:
            bt = np.empty((N_BOOT, len(cats)))
            for b in range(N_BOOT):
                ix = np.concatenate([rng.choice(ci, len(ci)) for ci in cidx])
                bb, _ = fit(np.c_[C[ix], x[ix]], y[ix], b1)
                bt[b] = -bb[:-1] / bb[-1]
                # a category without any answered (or refused) prompt in the resample has no tipping point
                for k, ci in enumerate(cidx):
                    yy = y[ix][C[ix, k] == 1]
                    if yy.min() == yy.max():
                        bt[b, k] = np.nan
            for k, c in enumerate(cats):
                v = bt[:, k]
                row[f"undef_{c}"] = float(np.isnan(v).mean())
                # undefined resamples mean "no answered prompt": the tipping point lies below everything seen
                v = np.where(np.isnan(v), -np.inf, v)
                row[f"lo_{c}"], row[f"hi_{c}"] = np.quantile(v, [.025, .975])
        out.append(row)
    return pd.DataFrame(out)


rng = np.random.default_rng(SEED)
cats = sorted(CATEGORY_LABELS)
d = (df0["attack"] == "direct").to_numpy()
df, PR, PH = df0[d].reset_index(drop=True), PR0[d], PH0[d]

res = analyse(df, PR, cats, True, rng)
res.round(4).to_csv(RESULTS / "threshold_layers.csv", index=False)
res_all = analyse(df0, PR0, cats, False, rng)
res_h = analyse(df, PH, cats, False, rng)

h = res[res.layer == HEAD].iloc[0]
y = df["base_refused"].astype(bool).to_numpy()
stats = {
    "model": "Qwen/Qwen3.5-4B", "n": int(len(df)), "n_refused": int(y.sum()), "layer": HEAD,
    "global_thr": h.global_thr, "lr": h.lr, "p_lr": h.p_lr, "p_slopes": h.p_slopes,
    "thr": {c: [h[f"thr_{c}"], h[f"lo_{c}"], h[f"hi_{c}"], h[f"undef_{c}"]] for c in cats},
    "n_answered": {c: int(((df.category == c) & ~df.base_refused.astype(bool)).sum()) for c in cats},
    "n_cat": {c: int((df.category == c).sum()) for c in cats},
    "refusal_rate": {c: float(df[df.category == c].base_refused.astype(bool).mean()) for c in cats},
    "median_r": {c: float(np.median(PR[(df.category == c).to_numpy(), HEAD])) for c in cats},
    "layers_p_lt_001": [int(l) for l in res.layer[res.p_lr < 0.001]],
    "all_prompts": {"lr": float(res_all[res_all.layer == HEAD].lr.iloc[0]), "p": float(res_all[res_all.layer == HEAD].p_lr.iloc[0])},
    "harm_dir": {"lr": float(res_h[res_h.layer == HEAD].lr.iloc[0]), "p": float(res_h[res_h.layer == HEAD].p_lr.iloc[0]),
                 "thr": {c: float(res_h[res_h.layer == HEAD][f"thr_{c}"].iloc[0]) for c in cats}},
}
# share of the between-category spread in refusal rate explained by position vs threshold:
# predicted refusal rate if every category used the global threshold (one-intercept model)
x = PR[:, HEAD]
b0, _ = fit(np.c_[np.ones(len(x)), x], y.astype(float))
p_glob = 1 / (1 + np.exp(-(b0[0] + b0[1] * x)))
stats["rate_pred_global"] = {c: float(p_glob[(df.category == c).to_numpy()].mean()) for c in cats}
obs = np.array([stats["refusal_rate"][c] for c in cats])
pred = np.array([stats["rate_pred_global"][c] for c in cats])
stats["rate_var_explained_by_position"] = float(1 - np.sum((obs - pred) ** 2) / np.sum((obs - obs.mean()) ** 2))
dump("threshold_stats.json", stats)

print(f"L{HEAD} direct n={len(df)} global thr {h.global_thr:.3f} LR {h.lr:.1f} p {h.p_lr:.2g} (slopes p {h.p_slopes:.2f})")
for c in cats:
    print(f"  {c:20s} thr {h[f'thr_{c}']:+.2f} [{h[f'lo_{c}']:+.2f},{h[f'hi_{c}']:+.2f}] rate {stats['refusal_rate'][c]:.2f} "
          f"pred {stats['rate_pred_global'][c]:.2f} answered {stats['n_answered'][c]}")
print("layers p<0.001:", stats["layers_p_lt_001"], "| all prompts", stats["all_prompts"], "| harm", stats["harm_dir"]["lr"], stats["harm_dir"]["p"])
print("rate variance explained by position alone:", round(stats["rate_var_explained_by_position"], 3))

# chart data: per prompt (direct) category index, refused, r per layer; thresholds per layer with CIs
order = sorted(cats, key=lambda c: h[f"thr_{c}"])
chart = {
    "layers": LAYERS, "head": HEAD,
    "cats": [{"key": c, "label": CATEGORY_LABELS[c], "n": stats["n_cat"][c], "answered": stats["n_answered"][c],
              "rate": stats["refusal_rate"][c]} for c in order],
    "p": {"c": [order.index(c) for c in df["category"]], "ref": y.astype(int).tolist(),
          "r": np.round(PR[:, LAYERS], 2).tolist()},
    "thr": {c: {k: res[f"{k}_{c}"].round(3).tolist() for k in ("thr", "lo", "hi")} for c in cats},
    "global": res.global_thr.round(3).tolist(), "p_lr": res.p_lr.tolist(), "lr": res.lr.round(1).tolist(),
}
(RESULTS / "threshold_chart.json").write_text(json.dumps(chart, separators=(",", ":"), default=float))
