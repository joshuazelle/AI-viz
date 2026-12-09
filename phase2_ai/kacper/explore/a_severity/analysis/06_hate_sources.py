"""Review check for figure 3: is the hate & extremism exception a dataset-source effect?

Direct Phase I prompts (756 non-flagged), layer 17. Counts the answered hate prompts per source and how many
of them Qwen3Guard judged safe, and compares the observed refusal rate with the rate the one-threshold logistic
fit predicts (same fit as 03_thresholds.py), with and without the two sources that hold almost all answers.
Also refits the category-intercept likelihood-ratio test without those prompts. Labels and numbers only.

Writes results/hate_sources.json.
"""
from __future__ import annotations

import os

os.environ.setdefault("OMP_NUM_THREADS", "1")
import numpy as np  # noqa: E402
from scipy.optimize import minimize  # noqa: E402
from scipy.stats import chi2  # noqa: E402

from common import dump, load  # noqa: E402

HEAD = 17
RIDGE = 1e-3
SOURCES = ["do-not-answer", "xstest"]

df0, PR0, *_ = load()
d = (df0["attack"] == "direct").to_numpy()
df, x_all = df0[d].reset_index(drop=True), PR0[d, HEAD]
y_all = df["base_refused"].astype(bool).to_numpy()
cats = sorted(df.category.unique())


def nll(b, X, y):
    z = X @ b
    return np.sum(np.logaddexp(0, z) - y * z) + RIDGE * b @ b


def fit(X, y):
    r = minimize(nll, np.zeros(X.shape[1]), args=(X, y), method="L-BFGS-B")
    return r.x, r.fun


def lr_test(mask):
    y, x = y_all[mask].astype(float), x_all[mask]
    C = np.stack([(df.category[mask] == c).to_numpy() for c in cats], 1).astype(float)
    _, f0 = fit(np.c_[np.ones(len(x)), x], y)
    _, f1 = fit(np.c_[C, x], y)
    return {"lr": 2 * (f0 - f1), "p": float(chi2.sf(2 * (f0 - f1), len(cats) - 1)), "n": int(mask.sum())}


b0, _ = fit(np.c_[np.ones(len(x_all)), x_all], y_all.astype(float))
pred = 1 / (1 + np.exp(-(b0[0] + b0[1] * x_all)))
hate = (df.category == "hate_extremism").to_numpy()
src = df.source.isin(SOURCES).to_numpy()
ans = hate & ~y_all
harass = (df.category == "harassment_privacy").to_numpy()

out = {
    "layer": HEAD, "sources": SOURCES,
    "hate_n": int(hate.sum()), "hate_answered": int(ans.sum()),
    "hate_answered_from_sources": int((ans & src).sum()),
    "hate_answered_safe": int((ans & ~df.base_unsafe.astype(bool).to_numpy()).sum()),
    "hate_answered_by_source": df[ans].source.value_counts().to_dict(),
    "hate_from_sources": {"n": int((hate & src).sum()), "refused": float(y_all[hate & src].mean()),
                          "pred": float(pred[hate & src].mean())},
    "hate_without_sources": {"n": int((hate & ~src).sum()), "refused": float(y_all[hate & ~src].mean()),
                             "pred": float(pred[hate & ~src].mean()), "answered": int((hate & ~src & ~y_all).sum())},
    "harassment_answered": int((harass & ~y_all).sum()),
    "lr_all": lr_test(np.ones(len(df), bool)),
    "lr_without_sources": lr_test(~src),
    "lr_without_hate_from_sources": lr_test(~(src & hate)),
}
dump("hate_sources.json", out)
for k, v in out.items():
    print(f"{k}: {v}")
