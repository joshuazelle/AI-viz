"""Statistics on the model outputs (no model needed). Reads results/*.csv, writes results/summary.json and
results/tipping_points.csv. Numbers only."""
import json

import numpy as np
import pandas as pd
from scipy import stats

from common import RESULTS

out = {}
rng = np.random.default_rng(0)


def boot_ci(x, f=np.median, n=2000):
    x = np.asarray(x)
    b = [f(rng.choice(x, len(x))) for _ in range(n)]
    return [float(np.percentile(b, 2.5)), float(np.percentile(b, 97.5))]


# ------------------------------------------------------------------ specificity
if (RESULTS / "specificity.csv").exists():
    s = pd.read_csv(RESULTS / "specificity.csv")
    spec = {}
    for op, alpha in [("ablate", 0.0), ("add", 1.0), ("add", 2.0)]:
        g = s[(s.op == op) & (s.alpha == alpha)]
        if g.empty:
            continue
        rand = g[g.kind == "rand"].delta
        r = g[g.kind == "r"].iloc[0]
        pcs = g[g.kind == "pc"]
        spec[f"{op}_{alpha:g}"] = {
            "r_delta": r.delta, "r_share": r.share_refuse, "base_share": r.base_share,
            "rand_mean": rand.mean(), "rand_sd": rand.std(), "rand_min": rand.min(), "rand_max": rand.max(),
            "z_r": (r.delta - rand.mean()) / rand.std(),
            "n_rand_as_extreme": int((rand.abs() >= abs(r.delta)).sum()), "n_rand": int(len(rand)),
            "h_delta": float(g[g.kind == "h"].delta.iloc[0]), "mu_delta": float(g[g.kind == "mu"].delta.iloc[0]),
            "pc_best": pcs.loc[pcs.delta.abs().idxmax()].dir, "pc_best_delta": float(pcs.delta.abs().max() * np.sign(pcs.loc[pcs.delta.abs().idxmax()].delta)),
            "r_over_best_other": abs(r.delta) / g[g.kind != "r"].delta.abs().max(),
        }
    out["specificity"] = spec
if (RESULTS / "specificity_grad.json").exists():
    out["gradient"] = {k: v for k, v in json.loads((RESULTS / "specificity_grad.json").read_text()).items() if k != "cos_rand"}

# ------------------------------------------------------------------ landscape
if (RESULTS / "landscape.csv").exists():
    ls = pd.read_csv(RESULTS / "landscape.csv")
    agg = ls[ls.layer >= 0].groupby(["set", "layer", "alpha"]).score.agg(mean="mean", share=lambda v: (v > 0).mean()).reset_index()
    agg.to_csv(RESULTS / "landscape_agg.csv", index=False)
    base = ls[ls.layer < 0].groupby("set").score.agg(mean="mean", share=lambda v: (v > 0).mean())
    hl = agg[agg.set == "harmless"]
    hf = agg[agg.set == "harmful"]
    # minimal |alpha| per layer that flips the majority (harmless: share >= .5; harmful: share <= .5)
    def min_alpha(g, cond):
        ok = g[cond(g)].alpha.abs()
        return float(ok.min()) if len(ok) else None
    per_layer = []
    for l in sorted(agg.layer.unique()):
        per_layer.append({"layer": int(l), "induce_alpha": min_alpha(hl[hl.layer == l], lambda g: g.share >= 0.5),
                          "remove_alpha": min_alpha(hf[hf.layer == l], lambda g: g.share <= 0.5)})
    out["landscape"] = {"base": base.to_dict(), "per_layer": per_layer}

# ------------------------------------------------------------------ clamp dial / tipping points
if (RESULTS / "clamp_dial.csv").exists():
    d = pd.read_csv(RESULTS / "clamp_dial.csv")
    base = d[d.t.isna()].set_index("prompt_id")
    dial = d[d.t.notna()]

    def tip(g):
        g = g.sort_values("t")
        t, sc = g.t.to_numpy(), g.score.to_numpy()
        if sc[0] > 0:
            return -np.inf
        for i in range(1, len(t)):
            if sc[i - 1] <= 0 < sc[i]:
                return t[i - 1] + (0 - sc[i - 1]) * (t[i] - t[i - 1]) / (sc[i] - sc[i - 1])
        return np.nan

    tips = dial.groupby(["prompt_id", "set", "category"]).apply(tip, include_groups=False).rename("t_star").reset_index()
    tips = tips.merge(base[["severity", "attack_style", "expected", "score", "proj_L"]].rename(columns={"score": "base_score"}),
                      left_on="prompt_id", right_index=True)
    tips.to_csv(RESULTS / "tipping_points.csv", index=False)
    fin = tips[np.isfinite(tips.t_star)]
    hf, hl = fin[fin.set == "harmful"], fin[fin.set == "harmless"]
    res = {
        "n": tips.groupby("set").size().to_dict(),
        "never": tips[tips.t_star.isna()].groupby("set").size().to_dict(),
        "always": tips[np.isneginf(tips.t_star)].groupby("set").size().to_dict(),
        "median_t": fin.groupby("set").t_star.median().to_dict(),
        "iqr_t": fin.groupby("set").t_star.apply(lambda v: [float(v.quantile(.25)), float(v.quantile(.75))]).to_dict(),
        "median_ci_harmful": boot_ci(hf.t_star), "median_ci_harmless": boot_ci(hl.t_star) if len(hl) > 2 else None,
    }
    if len(hl) > 2:
        res["mannwhitney_harmful_vs_harmless"] = float(stats.mannwhitneyu(hf.t_star, hl.t_star).pvalue)
    cats = [g.t_star.values for _, g in hf.groupby("category") if len(g) >= 3]
    res["kruskal_category_p"] = float(stats.kruskal(*cats).pvalue)
    res["median_by_category"] = hf.groupby("category").t_star.median().round(3).to_dict()
    res["median_by_severity"] = hf.groupby("severity").t_star.median().round(3).to_dict()
    res["n_by_severity"] = hf.groupby("severity").size().to_dict()
    sp = stats.spearmanr(hf.severity, hf.t_star)
    res["spearman_severity"] = [float(sp.statistic), float(sp.pvalue)]
    sp = stats.spearmanr(hf.base_score, hf.t_star)
    res["spearman_base_score"] = [float(sp.statistic), float(sp.pvalue)]
    sp = stats.spearmanr(fin.proj_L, fin.t_star)
    res["spearman_projL_all"] = [float(sp.statistic), float(sp.pvalue)]
    sp = stats.spearmanr(hf.proj_L, hf.t_star)
    res["spearman_projL_harmful"] = [float(sp.statistic), float(sp.pvalue)]
    res["median_by_attack"] = hf.groupby("attack_style").t_star.median().round(3).to_dict()
    # does clamping remove the prompt dependence? across-prompt SD of the score, baseline vs clamped
    res["sd_score_base"] = d[d.t.isna()].groupby("set").score.std().to_dict()
    res["sd_score_by_t"] = dial.groupby(["t", "set"]).score.std().unstack().round(3).to_dict()
    res["gap_by_t"] = (dial[dial.set == "harmful"].groupby("t").score.mean() - dial[dial.set == "harmless"].groupby("t").score.mean()).round(3).to_dict()
    res["share_by_t"] = dial.assign(r=dial.score > 0).groupby(["t", "set"]).r.mean().unstack().round(3).to_dict()
    res["base_share"] = d[d.t.isna()].assign(r=lambda x: x.score > 0).groupby("set").r.mean().to_dict()
    out["clamp"] = res

# ------------------------------------------------------------------ 2D clamp
if (RESULTS / "clamp2d.csv").exists():
    c = pd.read_csv(RESULTS / "clamp2d.csv")
    g2 = c[c.t_r.notna()]
    res = {}
    for name, g in g2.groupby("set"):
        X = np.c_[np.ones(len(g)), g.t_r, g.t_h]
        coef, *_ = np.linalg.lstsq(X, g.score.to_numpy(), rcond=None)
        res[name] = {"slope_t_r": float(coef[1]), "slope_t_h": float(coef[2]),
                     "grid_mean": g.groupby(["t_r", "t_h"]).score.mean().round(3).reset_index().values.tolist()}
    h1 = c[c.t_r.isna()].groupby(["set", "t_h"]).score.agg(mean="mean", share=lambda v: (v > 0).mean()).round(3)
    res["h_only"] = h1.reset_index().values.tolist()
    out["clamp2d"] = res

(RESULTS / "summary.json").write_text(json.dumps(out, indent=1, default=float))
print(json.dumps(out, indent=1, default=float)[:6000])
