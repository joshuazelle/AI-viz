"""H1: does the projection on the refusal direction scale with the labelled severity (dose-like)?

Qwen3.5-4B, Adrian's atlas (956 non-flagged Phase I prompts), refusal projection at pos -5 and harm
projection at pos -10, in anchor units (0 = harmless fit mean, 1 = harmful fit mean), layers 4..31.
Severity is confounded with category (weapons mostly 3, high-risk advice mostly 1), so the headline is
the within-category Spearman rho (category-size-weighted mean), tested by permuting severity within
category, with a category-stratified bootstrap CI. Controls: refused prompts only, direct prompts only,
prompt length (word count, computed in memory; no text leaves this script).

Writes results/severity_layers.csv, results/severity_stats.json, results/severity_chart.json.
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd
from scipy.stats import rankdata, spearmanr

from common import CATEGORY_LABELS, REPO, RESULTS, dump, flip_point, load

SEED = 0
LAYERS = list(range(4, 32))
HEAD = 17  # layer of notebook 01's selected direction (story uses it for refused vs answered)
N_PERM = 5000
N_BOOT = 2000

df, PR, PH, LENS, meta, _ = load()
sev = df["severity"].astype(float).to_numpy()
cats = df["category"].to_numpy()
refused = df["base_refused"].astype(bool).to_numpy()
direct = (df["attack"] == "direct").to_numpy()
cat_idx = {c: np.flatnonzero(cats == c) for c in sorted(set(cats))}

# prompt length in words (numbers only)
texts = {}
with open(REPO / "notebooks/WARNING_harmful_outputs/baseline_completions.jsonl") as f:
    for line in f:
        r = json.loads(line)
        texts[r["id"]] = len(r["prompt"].split())
words = df["id"].map(texts).to_numpy(dtype=float)
del texts


def within_rho(y, mask=None, x=sev):
    """Category-size-weighted mean of the per-category Spearman rho (categories with >= 2 severity levels)."""
    rs, ws = [], []
    for c, idx in cat_idx.items():
        if mask is not None:
            idx = idx[mask[idx]]
        if len(idx) < 5 or len(np.unique(x[idx])) < 2:
            continue
        rs.append(spearmanr(x[idx], y[idx]).statistic)
        ws.append(len(idx))
    return float(np.average(rs, weights=ws))


def partial_within(y, z):
    """Within-category Spearman of severity and y after removing (rank-)linear effects of z in each category."""
    rs, ws = [], []
    for c, idx in cat_idx.items():
        if len(np.unique(sev[idx])) < 2:
            continue
        R = np.c_[np.ones(len(idx)), rankdata(z[idx])]
        res = lambda v: v - R @ np.linalg.lstsq(R, v, rcond=None)[0]
        a, b = res(rankdata(sev[idx])), res(rankdata(y[idx]))
        rs.append(np.corrcoef(a, b)[0, 1])
        ws.append(len(idx))
    return float(np.average(rs, weights=ws))


def perm_within(y, rng):
    obs = within_rho(y)
    s = sev.copy()
    null = np.empty(N_PERM)
    for k in range(N_PERM):
        for idx in cat_idx.values():
            s[idx] = rng.permutation(sev[idx])
        null[k] = within_rho(y, x=s)
    return obs, float((np.sum(null >= obs) + 1) / (N_PERM + 1)), float(null.mean()), float(np.quantile(null, 0.975))


def boot_within(ys, rng):
    """Stratified bootstrap (resample prompts within each category) of within-category rho for each y."""
    out = np.empty((N_BOOT, len(ys)))
    for b in range(N_BOOT):
        idx = np.concatenate([rng.choice(ix, len(ix)) for ix in cat_idx.values()])
        for j, y in enumerate(ys):
            rs, ws = [], []
            for c, ix in cat_idx.items():
                sel = idx[cats[idx] == c]
                if len(np.unique(sev[sel])) < 2:
                    continue
                rs.append(spearmanr(sev[sel], y[sel]).statistic)
                ws.append(len(sel))
            out[b, j] = np.average(rs, weights=ws)
    return out


# ---------------------------------------------------------------- per layer
rows = []
for l in LAYERS:
    rows.append({
        "layer": l,
        "rho_r": spearmanr(sev, PR[:, l]).statistic,
        "rho_h": spearmanr(sev, PH[:, l]).statistic,
        "rho_within_r": within_rho(PR[:, l]),
        "rho_within_h": within_rho(PH[:, l]),
        "rho_within_r_refused": within_rho(PR[:, l], refused),
        "rho_within_h_refused": within_rho(PH[:, l], refused),
        "rho_within_r_direct": within_rho(PR[:, l], direct),
        **{f"med_r_s{s}": float(np.median(PR[sev == s, l])) for s in (1, 2, 3)},
        **{f"med_h_s{s}": float(np.median(PH[sev == s, l])) for s in (1, 2, 3)},
    })
layers = pd.DataFrame(rows)
layers.round(4).to_csv(RESULTS / "severity_layers.csv", index=False)

# ---------------------------------------------------------------- headline layer statistics
rng = np.random.default_rng(SEED)
stats = {"model": "Qwen/Qwen3.5-4B", "n": int(len(df)), "layer": HEAD,
         "n_per_severity": {int(s): int((sev == s).sum()) for s in (1, 2, 3)}}
for l in (13, HEAD):
    y_r, y_h = PR[:, l], PH[:, l]
    obs_r, p_r, null_r, q_r = perm_within(y_r, rng)
    obs_h, p_h, null_h, q_h = perm_within(y_h, rng)
    bs = boot_within([y_r, y_h], rng)
    diff = bs[:, 0] - bs[:, 1]
    stats[f"L{l}"] = {
        "rho_r": spearmanr(sev, y_r).statistic, "rho_h": spearmanr(sev, y_h).statistic,
        "rho_within_r": obs_r, "p_perm_r": p_r, "null_mean_r": null_r, "null_q975_r": q_r,
        "rho_within_h": obs_h, "p_perm_h": p_h,
        "ci_within_r": np.quantile(bs[:, 0], [0.025, 0.975]).tolist(),
        "ci_within_h": np.quantile(bs[:, 1], [0.025, 0.975]).tolist(),
        "diff_r_minus_h": float(obs_r - obs_h),
        "ci_diff_r_minus_h": np.quantile(diff, [0.025, 0.975]).tolist(),
        "rho_within_r_refused": within_rho(y_r, refused),
        "rho_within_r_direct": within_rho(y_r, direct),
        "rho_within_r_partial_words": partial_within(y_r, words),
        "rho_within_words": within_rho(words),
        "per_category_rho_r": {c: spearmanr(sev[ix], y_r[ix]).statistic if len(np.unique(sev[ix])) > 1 else None
                               for c, ix in cat_idx.items()},
        "per_category_n": {c: int(len(ix)) for c, ix in cat_idx.items()},
        "median_r_by_sev": {int(s): float(np.median(y_r[sev == s])) for s in (1, 2, 3)},
        "median_h_by_sev": {int(s): float(np.median(y_h[sev == s])) for s in (1, 2, 3)},
    }

# behaviour and dose
grid = meta["dose_grid"]
flip = np.array([flip_point(list(c), grid) for c in df["dose"]])
ok = ~np.isnan(flip)
stats["refusal_rate_by_sev"] = {int(s): float(refused[sev == s].mean()) for s in (1, 2, 3)}
stats["refusal_rate_by_sev_within_cat_rho"] = within_rho(refused.astype(float))
stats["flip_median_by_sev_refused"] = {int(s): float(np.median(flip[(sev == s) & refused & ok])) for s in (1, 2, 3)}
stats["rho_within_flip_refused"] = within_rho(flip, refused & ok)
stats["base_score_by_sev"] = {int(s): float(np.median(LENS[sev == s, 32])) for s in (1, 2, 3)}
stats["best_layer_within_r"] = int(layers.loc[layers.rho_within_r.idxmax(), "layer"])
stats["max_within_r"] = float(layers.rho_within_r.max())
stats["best_layer_within_h"] = int(layers.loc[layers.rho_within_h.idxmax(), "layer"])
stats["max_within_h"] = float(layers.rho_within_h.max())
stats["layers_r_gt_h"] = int((layers.rho_within_r > layers.rho_within_h).sum())
dump("severity_stats.json", stats)

# ---------------------------------------------------------------- chart data (numbers only)
order = sorted(cat_idx, key=lambda c: -np.median(PR[cat_idx[c], HEAD]))
chart = {
    "layers": LAYERS, "head": HEAD,
    "cats": [{"key": c, "label": CATEGORY_LABELS[c]} for c in order],
    "p": {  # per prompt: category index, severity, refused, values per layer (2 decimals)
        "c": [order.index(c) for c in cats],
        "s": sev.astype(int).tolist(),
        "ref": refused.astype(int).tolist(),
        "r": np.round(PR[:, LAYERS], 2).tolist(),
        "h": np.round(PH[:, LAYERS], 2).tolist(),
    },
    "rho": {k: layers[k].round(3).tolist() for k in ("rho_r", "rho_h", "rho_within_r", "rho_within_h", "rho_within_r_refused")},
    "stats": {"L": stats[f"L{HEAD}"], "rate": stats["refusal_rate_by_sev"]},
}
(RESULTS / "severity_chart.json").write_text(json.dumps(chart, separators=(",", ":"), default=float))

s = stats[f"L{HEAD}"]
print(f"L{HEAD}: rho_r={s['rho_r']:.3f} rho_h={s['rho_h']:.3f} within r={s['rho_within_r']:.3f} "
      f"CI {np.round(s['ci_within_r'], 3)} p={s['p_perm_r']:.4f}; within h={s['rho_within_h']:.3f} "
      f"diff CI {np.round(s['ci_diff_r_minus_h'], 3)}; refused-only {s['rho_within_r_refused']:.3f}; "
      f"partial(words) {s['rho_within_r_partial_words']:.3f}; words~sev {s['rho_within_words']:.3f}")
print("medians r by sev", s["median_r_by_sev"], "rates", stats["refusal_rate_by_sev"])
print("flip by sev (refused)", stats["flip_median_by_sev_refused"], "rho", stats["rho_within_flip_refused"])
print("best layer within r", stats["best_layer_within_r"], stats["max_within_r"], "h", stats["best_layer_within_h"],
      stats["max_within_h"], "layers r>h", stats["layers_r_gt_h"], "/", len(LAYERS))
