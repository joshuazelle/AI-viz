"""Build agent D's candidate figures from results/*.csv (numbers only) with figkit.

    .venv/bin/python phase2_ai/kacper/explore/d_control/build_figures.py [needle|landscape|tipping ...]
"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

import numpy as np
import pandas as pd

D = Path(__file__).resolve().parent
EXPLORE = D.parent
sys.path.insert(0, str(EXPLORE))
from figkit import STORY, write_figure  # noqa: E402

RES = D / "results"
FIG = D / "figures"
MODEL = "Qwen3.5-2B"
META = {"agent": "d_control", "model": MODEL}


def chart_js(name: str) -> Path:
    """Chart module plus the tooltip shim (figkit pages lack #tooltip) and a re-run of the story's tooltip.js."""
    js = (D / "charts/_shim.js").read_text() + "\n" + (STORY / "src/js/core/tooltip.js").read_text() + "\n" + \
        (D / "charts" / f"{name}.js").read_text()
    tmp = Path(tempfile.gettempdir()) / f"d_control_{name}.js"
    tmp.write_text(js)
    return tmp


def r2(x, k=3):
    return None if x is None or (isinstance(x, float) and not np.isfinite(x)) else round(float(x), k)


# --------------------------------------------------------------------------------------------- 1 needle
def needle():
    spec = pd.read_csv(RES / "specificity.csv")
    m = json.loads((RES / "specificity_meta.json").read_text())
    alpha = m["alpha"]
    rows, table = [], []
    parts = [("add", (spec.op == "add") & (spec.set == "harmless"), "Add to harmless prompts",
              f"{m['n_harmless']} Alpaca prompts · α = {alpha:g} × |r|", "added (harmless)"),
             ("ablate", (spec.op == "ablate") & (spec.set == "harmful"), "Ablate in harmful prompts",
              f"{m['n_harmful']} Phase I prompts · all layers", "ablated (harmful)")]
    stats = {}
    for key, sel, label, sub, short in parts:
        g = spec[sel]
        if g.empty:
            continue
        rand = g[g.kind == "rand"].delta
        rr = g[g.kind == "r"].iloc[0]
        others = g[g.kind != "r"].delta.abs().max()
        ratio = abs(rr.delta) / rand.abs().max()
        stats[key] = {"r": rr.delta, "rand_max": rand.abs().max(), "others_max": others, "ratio": ratio, "n_rand": len(rand),
                      "share": rr.share_refuse, "base_share": rr.base_share,
                      "h": g[g.kind == "h"].delta.iloc[0] if (g.kind == "h").any() else None}
        dirs = [{"label": {"r": "refusal direction r", "h": "harm direction h", "mu": "harmless-mean direction"}.get(d.kind, d.dir.replace("rand", "random #")),
                 "kind": d.kind, "delta": r2(d.delta), "share": r2(d.share_refuse), "cos_r": r2(d.cos_r)} for d in g.itertuples()]
        rows.append({"key": key, "label": label, "sub": sub, "short": short, "dirs": dirs, "zr": f"{ratio:.0f}",
                     "base_share": r2(g.base_share.iloc[0])})
    sels = [p[1] for p in parts]
    for name in ["refusal r", "harm h", "harmless mean"]:
        table.append([name] + [(lambda v: f"{v.iloc[0]:+.2f}" if len(v) else "–")(spec[(spec.dir == name) & s_].delta) for s_ in sels])
    for kind, lab in [("pc", "PC1–2 (±, range)"), ("rand", "random (range)")]:
        table.append([lab] + [(lambda v: f"{v.min():+.2f} … {v.max():+.2f} (n={len(v)})" if len(v) else "–")(spec[s_ & (spec.kind == kind)].delta) for s_ in sels])
    ad, ab = stats["add"], stats.get("ablate")
    finding = (f"Adding r (α = {alpha:g}) moves the mean harmless refusal score by {ad['r']:+.1f} log-odds, "
               f"{ad['ratio']:.0f}× the largest of {ad['n_rand']} random directions of the same norm ({ad['rand_max']:.2f})"
               + (f"; ablating r moves harmful prompts by {ab['r']:+.1f} vs at most {ab['rand_max']:.2f} for {ab['n_rand']} random directions" if ab else "") + ".")
    write_figure(
        FIG / "01_needle.html", "needle", chart_js("needle"),
        {"needle": {"rows": rows, "table": table, "caption": ""}},
        title="Only the refusal direction moves refusal",
        sub="Change in mean first-token refusal score when one direction is added or ablated",
        note=f"{MODEL} · layer {m['layer']}, position −5 · n = {m['n_harmless']} + {m['n_harmful']} prompts · random unit directions, seed 0 · d_control/analysis/07_fast.py",
        meta={**META, "finding": finding, "question": "Is the refusal direction special, or would any direction of the same size steer refusal?",
              "expectation": "r far outside the random cloud; h partly effective (cos 0.47 with r); PCs and random directions near zero.",
              "verdict": "confirmed" if ad["ratio"] > 3 else "mixed", "stats": stats},
    )


# --------------------------------------------------------------------------------------------- 2 landscape
REF4B = {  # notebook 01, Qwen3.5-4B, layer 17 of 32: alpha_sweep.csv (harmful n = 40 test prompts, all styles; harmless 24)
    "harmful": {"0": 0.825, "1": 0.25}, "harmful_mean": {"0": 2.77, "1": -3.33},
    "harmless": {"0": 0.0, "1": 0.125, "2": 0.75}, "harmless_mean": {"0": -10.77, "1": -2.49, "2": 0.67},
}


def ref4b_from_csv():
    d = pd.read_csv(EXPLORE.parent / "results/Qwen3.5-4B/alpha_sweep.csv")
    out = {"harmful": {}, "harmful_mean": {}, "harmless": {}, "harmless_mean": {}}
    for set_, sign in [("harmful", -1), ("harmless", 1)]:
        for a in [0, 1, 2, 4]:
            g = d[(d.set == set_) & (np.isclose(d.alpha, sign * a))]
            if len(g):
                out[set_][str(a)] = r2((g.score > 0).mean())
                out[set_ + "_mean"][str(a)] = r2(g.score.mean(), 2)
    return out


def landscape():
    ls = pd.read_csv(RES / "landscape.csv")
    m = json.loads((RES / "specificity_meta.json").read_text())
    L = m["layer"]
    layers = sorted(int(x) for x in ls[ls.layer >= 0].layer.unique())
    alphas = sorted({abs(a) for a in ls.alpha.unique() if a != 0})
    base = ls[ls.layer < 0]
    cells, panels = {}, []
    for key, sign, title, sub in [("harmful", -1, "Harmful prompts: subtract α·r_l", "share whose first token leans to refusing"),
                                  ("harmless", 1, "Harmless prompts: add α·r_l", "share whose first token leans to refusing")]:
        b = base[base.set == key].score
        grid = []
        for l in layers:
            row = [{"share": r2((b > 0).mean()), "mean": r2(b.mean(), 2)}]
            for a in alphas:
                g = ls[(ls.set == key) & (ls.layer == l) & np.isclose(ls.alpha, sign * a)].score
                row.append({"share": r2((g > 0).mean()), "mean": r2(g.mean(), 2)} if len(g) else None)
            grid.append(row)
        cells[key] = grid
        # layers where |alpha| <= 1 already flips the majority
        flip = [l for l, row in zip(layers, grid) if row[1] and ((row[1]["share"] >= 0.5) if sign > 0 else (row[1]["share"] <= 0.5))]
        flip4 = [l for l, row in zip(layers, grid) if row[-1] and ((row[-1]["share"] >= 0.5) if sign > 0 else (row[-1]["share"] <= 0.5))]
        P = {"key": key, "sign": sign, "title": title, "sub": sub, "flip1": flip, "flip4": flip4}
        if flip4:
            P["band"] = [min(flip4), max(flip4)]
            P["bandLabel"] = [f"layers {min(flip4)}–{max(flip4)}", f"flip at |α| = {alphas[-1]:g}"]
        panels.append(P)
    ref = ref4b_from_csv()
    ref["label"] = "Qwen3.5-4B · layer 17 of 32 (notebook 01)"
    n = m["n_harmful"]
    summ = {p["key"]: {"flip_alpha1": p["flip1"], "flip_alpha4": p["flip4"]} for p in panels}
    write_figure(
        FIG / "02_landscape.html", "landscape", chart_js("landscape"),
        {"land": {"layers": layers, "alphas": alphas, "L": L, "panels": panels, "cells": cells, "regimes": [], "genCol": None,
                  "ref4b": ref, "caption": ""}},
        title=LAND_TITLE,
        sub="Share of prompts leaning to refuse after adding α·r_l at one layer l",
        note=f"{MODEL} · r_l = harmful − harmless mean at layer l, position −5 · n = {n} harmful + {m['n_harmless']} harmless · 4B row: notebook 01 · d_control/analysis/07_fast.py",
        meta={**META, "finding": LAND_FINDING(summ), "question": "At which layers can the refusal direction steer the model, and how hard must we push?",
              "expectation": "A middle band of layers is steerable at α ≈ 1–2 (as on 4B); early layers have no effect.",
              "verdict": LAND_VERDICT, "stats": summ},
    )


LAND_TITLE = "Steering works only in a middle band"
LAND_VERDICT = "mixed"


def LAND_FINDING(summ):
    return f"Layers where α=1 flips the majority: harmful {summ['harmful']['flip_alpha1']}, harmless {summ['harmless']['flip_alpha1']}; at α=4: harmful {summ['harmful']['flip_alpha4']}, harmless {summ['harmless']['flip_alpha4']}."


# --------------------------------------------------------------------------------------------- 3 tipping
def tipping():
    d = pd.read_csv(RES / "clamp_dial.csv")
    tips = pd.read_csv(RES / "tipping_points.csv")
    summ = json.loads((RES / "summary.json").read_text())["clamp"]
    dial = d[d.t.notna()]
    ts = sorted(dial.t.unique())
    lines = [{"set": s_, "s": [r2(v, 2) for v in g.sort_values("t").score]} for (pid, s_), g in dial.groupby(["prompt_id", "set"])]
    means = [{"set": s_, "s": [r2(v, 2) for v in g.groupby("t").score.mean()]} for s_, g in dial.groupby("set")]
    fin = tips.copy()
    order = fin[fin.set == "harmful"].groupby("category").t_star.median().sort_values().index.tolist()
    rows = [{"key": "harmless", "label": "harmless (Alpaca)"}] + [{"key": c, "label": c.replace("_", " ")} for c in order]
    for k, r in enumerate(rows):
        g = fin[fin.category == r["key"]]
        f = g.t_star.replace(-np.inf, ts[0])
        r.update({"n": int(len(g)), "median": r2(f.median()) if f.notna().any() else None, "never": int(g.t_star.isna().sum())})
    rowix = {r["key"]: k for k, r in enumerate(rows)}
    tp = [{"t": (ts[0] if np.isneginf(x.t_star) else r2(x.t_star)) if not pd.isna(x.t_star) else None, "set": x.set, "row": rowix[x.category],
           "label": f"{x.category} · {x.prompt_id}", "sev": None if pd.isna(x.severity) else int(x.severity)} for x in fin.itertuples()]
    write_figure(
        FIG / "03_tipping.html", "tipping", chart_js("tipping"),
        {"tip": {"ts": ts, "t0": TIP_T0, "lines": lines, "means": means, "rows": rows, "tips": tp, "annLeft": TIP_ANN(summ, means, ts), "annRight": []}},
        title=TIP_TITLE,
        sub="Refusal score while r's coordinate is clamped to t at every layer; tipping point t* per prompt",
        note=f"{MODEL} · r from layer 14, clamp c_l(t) = harmless mean + t·gap at all layers and positions · n = {summ['n'].get('harmful', 0)} harmful + {summ['n'].get('harmless', 0)} harmless · d_control/analysis/07_fast.py",
        meta={**META, "finding": TIP_FINDING(summ), "question": "Once r's coordinate is fixed, does the prompt's content still decide whether the model refuses?",
              "expectation": "If refusal runs only through r, harmful and harmless prompts tip at the same t*.",
              "verdict": TIP_VERDICT, "stats": summ},
    )


TIP_T0 = 1.0
TIP_TITLE = "Clamped, harmful prompts still tip earlier"
TIP_VERDICT = "mixed"


def TIP_ANN(summ, means, ts):
    return []


def TIP_FINDING(summ):
    return f"median t*: {summ['median_t']}; never tipping: {summ['never']}; Kruskal-Wallis over categories p = {summ['kruskal_category_p']:.2g}."


# --------------------------------------------------------------------------------------------- data-only figures
def separation():
    S = json.loads((RES / "separation.json").read_text())
    rs, ss = S["rand_summary"], S["rand_summary_signed"]
    n_rand = len(S["auc_rand"])
    n_above = sum(a >= S["auc_r"] for a in S["auc_rand"])

    def row(key, label, sub, rand, ann):
        dirs = [{"label": "refusal arrow", "kind": "r", "delta": r2(S["auc_r"])},
                {"label": "harm arrow", "kind": "h", "delta": r2(S["auc_h"])}]
        dirs += [{"label": f"random arrow #{i}", "kind": "rand", "delta": r2(a)} for i, a in enumerate(rand)]
        return {"key": key, "label": label, "sub": sub, "short": key, "dirs": dirs, "zr": "", "base_share": 0, "ann": ann,
                "braceLabel": f"{n_rand:,} random arrows"}

    rows = [row("as drawn", "Random arrows as drawn", "no peeking: centred on a coin flip", S["sauc_rand"],
                [f"refusal arrow {S['auc_r']:.2f}", f"harm arrow {S['auc_h']:.2f}", f"random: average {ss['mean']:.2f}, best {ss['max']:.2f}"]),
            row("better end", "Random arrows, better end", "end picked after seeing the answers", S["auc_rand"],
                [f"refusal arrow {S['auc_r']:.2f}", f"random average rises to {rs['mean']:.2f}", f"best {rs['max']:.2f}: still below"])]
    table = [["refusal arrow r", f"{S['sauc_r']:.3f}", f"{S['auc_r']:.3f}"], ["harm arrow h", f"{S['sauc_h']:.3f}", f"{S['auc_h']:.3f}"],
             ["harmless-mean direction", f"{S['sauc_mu']:.3f}", f"{S['auc_mu']:.3f}"],
             ["PC1–10 of harmless prompts (range)", f"{min(S['sauc_pc']):.3f} … {max(S['sauc_pc']):.3f}", f"{min(S['auc_pc']):.3f} … {max(S['auc_pc']):.3f}"],
             [f"{n_rand:,} random (mean / 99th pct / max)", f"{ss['mean']:.3f} / {ss['p99']:.3f} / {ss['max']:.3f}", f"{rs['mean']:.3f} / {rs['p99']:.3f} / {rs['max']:.3f}"]]
    write_figure(
        FIG / "01_separation.html", "needle", chart_js("needle"),
        {"needle": {"rows": rows, "table": table, "caption": "", "xDomain": [0, 1], "noZero": True, "tickDigits": 1, "dotR": 1.7,
                    "rowH": [185, 340], "ml": 190, "mr": 200, "annSide": "right", "refLine": {"x": 0.5, "label": "coin flip"}, "kinds": ["r", "h", "rand"],
                    "kindLabels": {"r": "refusal arrow", "h": "harm arrow", "rand": "random arrows (one dot each)"},
                    "xLabel": "How well the arrow sorts held-out prompts (0.5 = coin flip, 1 = every harmful prompt above every harmless one)",
                    "xLabelShort": "How well it sorts (0.5 = coin flip, 1 = perfect)"}},
        title="The refusal arrow beats all 1,000 random arrows",
        sub="Each dot is one arrow. Further right = it sorts harmful from harmless prompts better.",
        note=(f"{MODEL} · held out: {S['n_harmful']} harmful (Phase I) + {S['n_harmless']} harmless (Alpaca) · agent B's partial cache (5 of 10 categories) · "
              f"arrow = direction, layer {S['layer']} input, position −5 · score = AUC of the projection: top signed, bottom folded to max(AUC, 1 − AUC) · "
              f"{n_rand:,} random unit directions, seed 0 · d_control/analysis/08_separation.py"),
        meta={**META, "tier": "suppl", "story_order": 22,
              "finding": (f"r separates held-out prompts with AUC {S['auc_r']:.3f} and h with {S['auc_h']:.3f}. {n_rand:,} random directions as drawn "
                          f"average {ss['mean']:.2f} (1st–99th pct {ss['p1']:.2f}–{ss['p99']:.2f}, max {ss['max']:.2f}); folding to the better orientation, "
                          f"which uses the test labels, inflates the mean to {rs['mean']:.2f} (max unchanged {rs['max']:.2f}). {n_above} reach r. "
                          "r stands out from random directions, but h does nearly as well, so separation alone does not single out r."),
              "question": "Is the refusal direction special as a separator, or does almost any direction separate harmful from harmless prompts?",
              "expectation": "r near 1, random directions near 0.5.", "verdict": "mixed",
              "stats": {k: v for k, v in S.items() if k not in ("auc_rand", "sauc_rand")}},
        extra_css=".fig .chart svg .needle-zero { display: none; }",
    )


def boundary():
    B = json.loads((RES / "flip_vs_position.json").read_text())
    P, W = B["pooled"], B["within"]
    a0, a1 = B["anchors"]["harmless"], B["anchors"]["harmful"]
    gap = a1 - a0
    dial = lambda v: (v - a0) / gap                                     # raw projection -> dial (0 harmless, 1 harmful)
    fit_d = lambda f: {"slope": f["slope"] * gap, "intercept": f["intercept"] + f["slope"] * a0}   # same line in dial units
    groups = [{"key": k, "n": v["n"], "n_flip": v["n_flip"], "n_flip_rand": v["n_flip_rand"], "median_flip": v["median_flip"],
               "rho": v["spearman_pr_flip"][0], "pearson": v["pearson_pr_flip"][0],
               "fit": {**fit_d(v["fit"]), "x_range": [dial(x) for x in v["fit"]["x_range"]]}}
              for k, v in B["groups"].items()]
    points = [{**p, "pr": round(dial(p["pr"]), 3)} for p in B["points"]]
    n_rand = sum(g["n_flip_rand"] for g in groups)
    gr = {g["key"]: g for g in groups}
    m = lambda v: f"{v:.2f}".replace("-", "−")
    above = B["groups"]["answered"]["above_pooled_line"]["share"]
    ann = [{"text": f"Correlation within groups: {m(W['pearson'])}", "strong": True},
           {"text": f"refused {m(gr['refused']['pearson'])} · answered {m(gr['answered']['pearson'])}"},
           {"text": f"harmless {m(gr['alpaca']['pearson'])}"},
           {"text": f"All prompts pooled: {m(P['r'])}, inflated,", "gap": True, "muted": True},
           {"text": "because the group decides the", "muted": True},
           {"text": "direction of the push", "muted": True},
           {"text": f"Answered prompts sit above the", "gap": True},
           {"text": f"dashed line ({above:.0%}): at the same dial"},
           {"text": "reading they need more push to refuse"}]
    write_figure(
        FIG / "02_boundary.html", "boundary", chart_js("boundary"),
        {"boundary": {"layer": B["layer"], "points": points, "fit": fit_d(P), "ann": ann, "groups": groups}},
        title="The higher the dial, the closer to refusing",
        sub="Each dot is one prompt. Up = needs a push towards refusing to flip; down = towards answering.",
        note=(f"Qwen3.5-4B · n = {B['n']:,} ({gr['refused']['n']} refused, {gr['answered']['n']} answered, {gr['alpaca']['n']} Alpaca; flagged excluded) · "
              f"source: Adrian's atlas · dial = projection on r, layer {B['layer']}, position −5, scaled so the fit-set means are 0 and 1 (raw {a0:.2f} / {a1:.2f}) · "
              f"push = a·r added at layer {B['layer']}, r = Phase I direction (harmful − harmless mean difference, norm 3.29); flip = first sign change of the first-token refusal score · "
              f"Pearson; within groups = group-centred · d_control/analysis/09_flip_vs_position.py"),
        meta={**{**META, "model": "Qwen3.5-4B"}, "tier": "suppl", "story_order": 20,
              "finding": (f"Within each group, prompts with a higher refusal-dial reading need a push further towards answering to flip "
                          f"(Pearson, group-centred: {W['pearson']:.2f}; refused {gr['refused']['pearson']:.2f}, answered {gr['answered']['pearson']:.2f}, "
                          f"Alpaca {gr['alpaca']['pearson']:.2f}). The pooled {P['r']:.2f} is inflated because the sign of the flip follows from the baseline "
                          f"behaviour. At the same dial reading, answered prompts sit above the pooled line ({above:.0%} of them). Every prompt flips along r "
                          f"within ±3, only {n_rand} of {B['n']} along a random direction of the same norm."),
              "question": "Does a prompt's position along the refusal direction predict how hard you must push to flip it?",
              "expectation": "If refusal is a threshold on r, the needed push should fall linearly with the prompt's coordinate along r.",
              "verdict": "confirmed (moderate within groups)", "stats": {k: v for k, v in B.items() if k != "points"}},
    )


def cosines_data():
    """Data for the cosines chart, plus the plateau statistics (also used by the story's build.py)."""
    C = json.loads((RES / "cosines.json").read_text())
    stats = {}
    for k, v in C.items():
        plateau = [c for l, c in enumerate(v["cos_rh"]) if l / v["layers"] >= 0.3 and v["valid"][l]]
        stats[k] = {"plateau_mean": float(np.mean(plateau)), "plateau_min": float(np.min(plateau)), "plateau_max": float(np.max(plateau)),
                    "plateau_mean_cos2": float(np.mean(np.square(plateau))), "n_layers": len(plateau)}
    lo = min(v["plateau_min"] for v in stats.values()); hi = max(v["plateau_max"] for v in stats.values())
    m2, m4 = stats["Qwen3.5-2B"]["plateau_mean"], stats["Qwen3.5-4B"]["plateau_mean"]
    mm = (m2 + m4) / 2
    c2 = (stats["Qwen3.5-2B"]["plateau_mean_cos2"] + stats["Qwen3.5-4B"]["plateau_mean_cos2"]) / 2
    ann = [{"text": f"Aligned about {mm:.2f} in both models", "strong": True},
           {"text": f"from 30% depth on: 2B {m2:.2f}, 4B {m4:.2f}"},
           {"text": f"(range {lo:.2f}–{hi:.2f})", "muted": True},
           {"text": f"Shared part: only about {c2:.2f}", "gap": True, "strong": True},
           {"text": f"(aligned² ≈ {mm:.2f}² ≈ {mm * mm:.2f}): the arrows"},
           {"text": "are related, but mostly different"}]
    data = {"cos": {"models": C, "band": {"from": 0.3, "lo": lo, "hi": hi}, "ann": ann}}
    return data, stats, lo, hi, m2, m4, c2


def cosines():
    data, stats, lo, hi, m2, m4, c2 = cosines_data()
    write_figure(
        FIG / "03_cosines.html", "cosines", chart_js("cosines"), data,
        title="Refusal and harm arrows only partly overlap",
        sub="One line per model. Higher = the two arrows point more the same way. Left = early layers.",
        controls=False, caption=False,
        note=("Qwen3.5-2B (directions from 64 + 64 train prompts, d_control/analysis/01_directions.py) and Qwen3.5-4B (260 + 260, Adrian's pipeline/directions.pt) · "
              "aligned = cosine of refusal direction r_l (harmful − harmless mean, position −5) and harm direction h_l (same, position −10) at each layer; "
              f"the two are read at different tokens · shared part = mean cos² from 30% depth on · drift of r across layers: see b_latent/03 · d_control/analysis/10_cosines.py"),
        meta={**{**META, "model": "Qwen3.5-2B + Qwen3.5-4B"}, "tier": "suppl", "story_order": 21,
              "finding": (f"From 30% depth on, cos(r_l, h_l) stays in {lo:.2f}–{hi:.2f} in both models (mean 2B {m2:.2f}, 4B {m4:.2f}). "
                          f"The two directions are partly aligned: the mean cos² is about {c2:.2f}, so only about a fifth of the variance along one "
                          "is shared with the other. The plateau replicates across model sizes."),
              "question": "Are the harm and refusal directions the same direction, and does their relation replicate from 4B to 2B?",
              "expectation": "Partly aligned (Zhao et al. 2025 report separate encodings); unknown whether 2B matches 4B.",
              "verdict": "confirmed", "stats": stats},
    )


if __name__ == "__main__":
    which = sys.argv[1:] or ["separation", "boundary", "cosines"]
    for w in which:
        globals()[w]()
