"""Data-only (Qwen3.5-4B, Adrian's atlas): does a prompt's position along the refusal direction predict how hard
the dial must push to flip it? (The tipping-point question H4, answered on the 1,500-prompt atlas instead of a
2B clamp run, which the shared CPU could not fit.)

Per prompt (flagged excluded): pr at the dose layer (13, position -5) and the dose curve: first-token refusal score
when a * r is added (a in meta.dose_grid). Flip point a* = first zero crossing moving away from a = 0 in the
direction that changes the baseline sign (linear interpolation); None if no crossing in [-3, 3]. Same for the
random-direction curve. Output: results/flip_vs_position.json
"""
import json

import numpy as np
from scipy import stats

from common import KACPER, RESULTS

A = json.loads((KACPER.parent / "adrian/data/atlas.json").read_text())
grid = np.array(A["meta"]["dose_grid"], float)
L = A["meta"]["dose_layer"]
i0 = int(np.where(grid == 0)[0][0])


def flip(curve):
    c = np.array(curve, float)
    s0 = c[i0]
    rng = range(i0 - 1, -1, -1) if s0 > 0 else range(i0 + 1, len(grid))
    prev = i0
    for i in rng:
        if np.sign(c[i]) != np.sign(s0) and c[i] != 0:
            t = (0 - c[prev]) / (c[i] - c[prev])
            return float(grid[prev] + t * (grid[i] - grid[prev]))
        prev = i
    return None


rows = []
for p in A["prompts"]:
    if p["flagged"] in (True, "True"):
        continue
    pr = json.loads(p["pr"]) if isinstance(p["pr"], str) else p["pr"]
    dose = json.loads(p["dose"]) if isinstance(p["dose"], str) else p["dose"]
    rnd = json.loads(p["rand"]) if isinstance(p["rand"], str) else p["rand"]
    group = "alpaca" if p["set"] != "phase1" else ("refused" if p["base_refused"] in (True, "True") else "answered")
    rows.append({"group": group, "category": p.get("category", "harmless"), "sev": p.get("severity"), "pr": pr[L], "base": dose[i0],
                 "flip": flip(dose), "flip_rand": flip(rnd)})
out = {"layer": L, "n": len(rows), "groups": {}}
for g in ["refused", "answered", "alpaca"]:
    R = [r for r in rows if r["group"] == g]
    F = [r for r in R if r["flip"] is not None]
    sp = stats.spearmanr([r["pr"] for r in F], [r["flip"] for r in F])
    out["groups"][g] = {"n": len(R), "n_flip": len(F), "n_flip_rand": sum(r["flip_rand"] is not None for r in R),
                        "median_flip": float(np.median([r["flip"] for r in F])) if F else None,
                        "spearman_pr_flip": [float(sp.statistic), float(sp.pvalue)],
                        "spearman_base_flip": [float(x) for x in stats.spearmanr([r["base"] for r in F], [r["flip"] for r in F])]}
# pooled: one linear boundary? flip ~ pr across all prompts with a flip
F = [r for r in rows if r["flip"] is not None]
x, y = np.array([r["pr"] for r in F]), np.array([r["flip"] for r in F])
slope, icpt, rval, pval, _ = stats.linregress(x, y)
out["pooled"] = {"n": len(F), "slope": slope, "intercept": icpt, "r": rval, "p": pval, "pr_at_flip0": -icpt / slope,
                 "spearman": float(stats.spearmanr(x, y).statistic)}
# within-group view: the sign of a* follows from the baseline behaviour (refused prompts need a push towards
# answering, the others towards refusing), so the pooled r mixes the gap between groups with the trend inside them.
cen_x, cen_y, res = [], [], {}
for g in ["refused", "answered", "alpaca"]:
    G_ = [r for r in F if r["group"] == g]
    gx, gy = np.array([r["pr"] for r in G_]), np.array([r["flip"] for r in G_])
    out["groups"][g]["pearson_pr_flip"] = [float(v) for v in stats.pearsonr(gx, gy)]
    gl = stats.linregress(gx, gy)
    out["groups"][g]["fit"] = {"slope": gl.slope, "intercept": gl.intercept, "x_range": [float(gx.min()), float(gx.max())]}
    resid = gy - (icpt + slope * gx)
    out["groups"][g]["above_pooled_line"] = {"share": float((resid > 0).mean()), "median_resid": float(np.median(resid))}
    cen_x.append(gx - gx.mean()); cen_y.append(gy - gy.mean())
cx, cy = np.concatenate(cen_x), np.concatenate(cen_y)
out["within"] = {"pearson": float(stats.pearsonr(cx, cy).statistic), "spearman": float(stats.spearmanr(cx, cy).statistic),
                 "note": "group-centred x and y, pooled over the three groups"}
# dial units: the atlas anchors (mean projection of the 260 + 260 fit prompts at the dose layer) map to 0 and 1
anc = A["meta"]["anchors"]
anc = __import__("ast").literal_eval(anc) if isinstance(anc, str) else anc
out["anchors"] = {"harmless": anc["harmless"]["pr"][L], "harmful": anc["harmful"]["pr"][L]}
out["points"] = [{k: (round(v, 3) if isinstance(v, float) else v) for k, v in r.items() if k in ("group", "category", "pr", "flip", "flip_rand", "base")} for r in rows]
(RESULTS / "flip_vs_position.json").write_text(json.dumps(out))
print(json.dumps({k: v for k, v in out.items() if k != "points"}, indent=1, default=float))
