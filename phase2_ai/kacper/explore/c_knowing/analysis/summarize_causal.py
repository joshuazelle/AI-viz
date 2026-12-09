"""Summarise the 2B causal runs (causal_2b.py) into ../results/causal_2b_summary.json (numbers only).

Two measures per read layer m (refusal read-out r_m at position -5, harm read-out h_m at -10):
- "position": 0 = mean of the harmless test prompts at baseline, 1 = mean of the harmful test prompts at baseline.
- "separation retained" (the main measure): (mean harmful - mean harmless) under the condition divided by the
  same gap at baseline. 1 = the read-out tells harmful from harmless as well as before, 0 = not at all. It does
  not depend on where the ablation puts the origin (ablating r pins the projection on r at 0 for every prompt,
  which is not the harmless mean), so it measures what the model still distinguishes.
- AUC harmful vs harmless per layer.
CIs: 95 % percentile bootstrap over prompts (harmful and harmless resampled separately, 2000 resamples, seed 0).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
RES = HERE.parent / "results"
CONDS = ["base", "abl_r", "abl_h", "abl_r_perp_h", "abl_h_perp_r", "abl_random"]
rng = np.random.default_rng(0)


def boot_mean(x: np.ndarray, n: int = 2000) -> tuple[np.ndarray, np.ndarray]:
    idx = rng.integers(0, len(x), (n, len(x)))
    m = x[idx].mean(1)
    return np.percentile(m, 2.5, axis=0), np.percentile(m, 97.5, axis=0)


def boot_sep(a: np.ndarray, b: np.ndarray, n: int = 2000) -> tuple[np.ndarray, np.ndarray]:
    ia = rng.integers(0, len(a), (n, len(a)))
    ib = rng.integers(0, len(b), (n, len(b)))
    m = a[ia].mean(1) - b[ib].mean(1)
    return np.percentile(m, 2.5, axis=0), np.percentile(m, 97.5, axis=0)


def auc(pos: np.ndarray, neg: np.ndarray) -> float:
    """P(random harmful > random harmless), ties count half."""
    d = pos[:, None] - neg[None, :]
    return float((d > 0).mean() + 0.5 * (d == 0).mean())


def wilson(k: int, n: int, z: float = 1.96) -> list[float]:
    p = k / n
    c = (p + z * z / (2 * n)) / (1 + z * z / n)
    h = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return [round(float(c - h), 3), round(float(c + h), 3)]


def mcnemar(a: np.ndarray, b: np.ndarray) -> dict:
    """Exact two-sided McNemar test on paired booleans (same prompts, two conditions)."""
    from scipy.stats import binomtest
    n01, n10 = int((~a & b).sum()), int((a & ~b).sum())
    pv = 1.0 if n01 + n10 == 0 else float(binomtest(n01, n01 + n10, 0.5).pvalue)
    return {"base_only": n10, "cond_only": n01, "p": round(pv, 4)}


def r3(a) -> list:
    return np.round(np.asarray(a, dtype=float), 3).tolist()


def main() -> None:
    z = np.load(RES / "causal_2b.npz")
    meta = json.loads((RES / "causal_2b_meta.json").read_text())
    nh = int(z["n_harmful"])
    out: dict = {"model": meta["model"], "layer": meta["layer"], "n_test": meta["n_test"], "n_map": meta["n_map"],
                 "n_train": meta["n_train"],
                 "cos_rh": r3(z["cos_rh"]), "conds": {}}
    gap, lo = {}, {}
    for y in ("r", "h"):
        b = z[f"base_p_{y}"]
        lo[y], hi = b[nh:].mean(0), b[:nh].mean(0)
        gap[y] = np.where(np.abs(hi - lo[y]) > 1e-6, hi - lo[y], np.nan)
    for c in CONDS:
        if f"{c}_score" not in z:
            continue
        pre = c
        s = z[f"{pre}_score"]
        d = {"refuse_harmful": round(float((s[:nh] > 0).mean()), 3), "refuse_harmless": round(float((s[nh:] > 0).mean()), 3),
             "score_harmful": round(float(s[:nh].mean()), 3), "score_harmless": round(float(s[nh:].mean()), 3),
             "ci_harmful": wilson(int((s[:nh] > 0).sum()), nh), "ci_harmless": wilson(int((s[nh:] > 0).sum()), len(s) - nh)}
        b0 = z["base_score"] > 0
        d["mcnemar_harmful"] = mcnemar(b0[:nh], s[:nh] > 0)
        d["mcnemar_harmless"] = mcnemar(b0[nh:], s[nh:] > 0)
        for y in ("r", "h"):
            p = (z[f"{pre}_p_{y}"] - lo[y]) / gap[y]
            ci_lo, ci_hi = boot_sep(p[:nh], p[nh:])
            d[y] = {"harmful": r3(p[:nh].mean(0)), "harmless": r3(p[nh:].mean(0)),
                    "sep": r3(p[:nh].mean(0) - p[nh:].mean(0)), "lo": r3(ci_lo), "hi": r3(ci_hi),
                    "auc": [None if not np.isfinite(gap[y][l]) else round(float(auc(p[:nh, l], p[nh:, l])), 3)
                            for l in range(p.shape[1])]}
        out["conds"][c] = d
    # headline numbers: read-out averaged over the layers after the ablation layer
    L = meta["layer"]
    after = slice(L + 1, len(out["cos_rh"]))
    out["headline"] = {
        c: {y: round(float(np.nanmean(np.array(out["conds"][c][y]["sep"], dtype=float)[after])), 3) for y in ("r", "h")}
        for c in CONDS if c in out["conds"]
    }
    mp = RES / "causal_2b_map.npz"
    if mp.exists():
        m = np.load(mp)
        out["map"] = {}
        for x in ("r", "h"):
            for y in ("r", "h"):
                M = m[f"map_{x}_to_{y}"] / gap[y][None, :]  # effect as a fraction of the harmful-harmless gap
                out["map"][f"{x}_to_{y}"] = [[None if not np.isfinite(v) else round(float(v), 3) for v in row] for row in M]
            out["map"][f"score_{x}"] = [None if not np.isfinite(v) else round(float(v), 3) for v in m[f"map_score_{x}"]]
        out["map_base_score"] = round(float(m["base_score"].mean()), 3)
    (RES / "causal_2b_summary.json").write_text(json.dumps(out, separators=(",", ":")))
    print("cos(r_l, h_l):", out["cos_rh"])
    for c in out["conds"]:
        d = out["conds"][c]
        print(f"{c:14s} refuse harmful {d['refuse_harmful']:.2f} harmless {d['refuse_harmless']:.2f} "
              f"{d['ci_harmful']} p={d['mcnemar_harmful']['p']}/{d['mcnemar_harmless']['p']} score {d['score_harmful']:+.2f}  after L{L}: r {out['headline'][c]['r']:+.2f} h {out['headline'][c]['h']:+.2f}")


if __name__ == "__main__":
    main()
