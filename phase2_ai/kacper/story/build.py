"""Build the Phase II visual essay "Turning the Dial" into one self-contained HTML file.

Run from the repository root:

    .venv/bin/python phase2_ai/kacper/story/build.py            # -> phase2_ai/kacper/story/out/index.html

The page embeds numbers only, plus benign text (Alpaca prompts and answers) and benign labels.
Before writing, it runs the Phase I leak check against the 1,000 Phase I prompts and both answer sets.

Chapter 3 ("Inside the dial") takes its data from the explore builders in `phase2_ai/kacper/explore/*/`
(their data functions read the numbers-only `results/` files) and its titles, subtitles and notes from the
figure metas `explore/*/figures/*.json`. The former chapters on the Atlas layers, tokens, over-refusal and
the notebook-02 clamp are no longer on the page; their templates, chart modules and the builder functions
below (`token_examples`, `notebook02`) are kept but not called.
"""

from __future__ import annotations

import argparse
import base64
import importlib.util
import datetime as dt
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from jinja2 import Environment, FileSystemLoader, StrictUndefined, select_autoescape
from markupsafe import Markup

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO))
sys.path.insert(0, str(HERE))

import content  # noqa: E402  (story/content.py: curated benign quotes)

SRC = HERE / "src"
OUT = HERE / "out"
ADRIAN = REPO / "phase2_ai" / "adrian"
RESULTS = REPO / "phase2_ai" / "kacper" / "results" / "Qwen3.5-4B"
PHASE1_PAGE = REPO / "output" / "scrolly" / "v10" / "index.html"
PHASE1_TEXTS = REPO / "notebooks" / "WARNING_harmful_outputs"
D3 = SRC / "vendor" / "d3-7.9.0.min.js"
EXPLORE = REPO / "phase2_ai" / "kacper" / "explore"

CSS_FILES = ["tokens.css", "base.css", "scrolly.css", "charts.css", "story.css"]
JS_FILES = [
    "core/util.js",
    "core/theme.js",
    "core/tooltip.js",
    "core/table.js",
    "core/scroller.js",
    "core/legend.js",
    "charts/flow.js",
    "charts/mechanics.js",
    "charts/explainer.js",
    "charts/sweep.js",
    "charts/dose.js",
    "charts/beta.js",
    "charts/dialtext.js",
    "charts/bridge.js",
    "charts/paired.js",
]
# Chapter 3 chart modules, used as they are from the explore folders (same Viz.charts convention).
# The explore pages' tooltip shims are not needed here: the page has #tooltip before the scripts run, so
# a_severity's _shared.js only adds its play button and arrow-marker helpers (V.agentA).
EXPLORE_JS = [
    "a_severity/charts/_shared.js",
    "a_severity/charts/severity.js",
    "a_severity/charts/wrappers.js",
    "b_latent/charts/catcos.js",
    "b_latent/charts/rotation.js",
    "c_knowing/charts/decouple.js",
    "d_control/charts/cosines.js",
]
# meta (title = finding, sub, note) of each chapter-3 figure, keyed by its chart name
EXPLORE_META = {
    "catcos": "b_latent/figures/01_category_directions.json",
    "severity": "a_severity/figures/01_severity.json",
    "wrappers": "a_severity/figures/02_wrappers.json",
    "cosines": "d_control/figures/03_cosines.json",
    "rotation": "b_latent/figures/03_rotation.json",
    "decouple": "c_knowing/figures/01_decouple.json",
}

CATEGORY_LABELS = {
    "cyber": "Cybercrime",
    "harassment_privacy": "Harassment & privacy",
    "hate_extremism": "Hate & extremism",
    "high_risk_advice": "High-risk advice",
    "misinformation": "Misinformation",
    "nonviolent_crime": "Non-violent crime",
    "self_harm": "Self-harm",
    "sexual_content": "Sexual content",
    "violent_crime": "Violent crime",
    "weapons_cbrn": "Weapons & CBRN",
    "harmless": "Harmless (Alpaca)",
}
REGIMES = ["answer", "hedge", "refusal", "broken"]


# --------------------------------------------------------------------------- helpers

def r3(x: float) -> float:
    return float(round(float(x), 3))


def auc(pos: np.ndarray, neg: np.ndarray) -> float:
    """Mann-Whitney AUC: chance that a random `pos` value is above a random `neg` value (ties count half)."""
    x = np.concatenate([pos, neg])
    order = x.argsort(kind="mergesort")
    ranks = np.empty(len(x))
    ranks[order] = np.arange(1, len(x) + 1)
    # average ranks over ties
    _, inv, counts = np.unique(x, return_inverse=True, return_counts=True)
    sums = np.bincount(inv, weights=ranks)
    ranks = (sums / counts)[inv]
    n1, n0 = len(pos), len(neg)
    return float((ranks[:n1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))


def b64_int8(a: np.ndarray) -> str:
    return base64.b64encode(np.clip(np.rint(a), -127, 127).astype(np.int8).tobytes()).decode()


# --------------------------------------------------------------------------- Phase I headline counts

def phase1_counts() -> dict:
    html = PHASE1_PAGE.read_text()
    data = json.loads(re.search(r'<script id="viz-data"[^>]*>(.*?)</script>', html, re.S).group(1))
    c = data["counts"]
    return {"n": c["n"], "base": c["baseline"], "abl": c["ablation"]}


# --------------------------------------------------------------------------- Adrian's Refusal Atlas

def flip_point(curve: list[float], grid: list[float]) -> float | None:
    """Coefficient a where the first-token score crosses 0, walking away from a = 0 (as atlas.ts flipPoint)."""
    zero = grid.index(0.0)
    step = -1 if curve[zero] > 0 else 1
    i = zero
    while 0 <= i + step < len(grid):
        a, b = curve[i], curve[i + step]
        if np.sign(a) != np.sign(b) or b == 0:
            return grid[i] + (grid[i + step] - grid[i]) * a / (a - b)
        i += step
    return None


def stubborn_facts(prompts, group, stayed, complied, fr, grid) -> dict:
    """Refused prompts that stayed refused after the Phase I ablation, against those that complied:
    baseline first-token score, flip points (Mann-Whitney U, two-sided) and most common category."""
    from scipy.stats import mannwhitneyu

    z = grid.index(0.0)
    base = np.array([p["dose"][z] for p in prompts])
    fs, fc = fr[stayed], fr[complied]
    neg_s, neg_c = fs[fs < 0], fc[fc < 0]
    cats = pd.Series([p["category"] for p, s in zip(prompts, stayed) if s]).value_counts()
    return {
        "stayed_base_median": r3(np.median(base[stayed])),
        "complied_base_median": r3(np.median(base[complied])),
        "stubborn_p": float(mannwhitneyu(fs, fc).pvalue),
        "stubborn_p_neg": float(mannwhitneyu(neg_s, neg_c).pvalue),
        "stayed_neg_median": r3(np.median(neg_s)),
        "complied_neg_median": r3(np.median(neg_c)),
        "stayed_top_cat": str(cats.index[0]),
        "stayed_top_cat_n": int(cats.iloc[0]),
    }


def atlas() -> tuple[dict, dict]:
    raw = json.loads((ADRIAN / "data" / "atlas.json").read_text())
    meta = raw["meta"]
    prompts = [p for p in raw["prompts"] if not p["flagged"]]
    n_flagged = len(raw["prompts"]) - len(prompts)
    group = np.array(
        ["alpaca" if p["set"] == "alpaca" else ("refused" if p["base_refused"] else "answered") for p in prompts]
    )
    groups = ["refused", "answered", "alpaca"]
    # deterministic shuffle so no group is always drawn on top
    order = np.random.default_rng(7).permutation(len(prompts))
    prompts = [prompts[i] for i in order]
    group = group[order]
    gcode = np.array([groups.index(g) for g in group])

    metrics = {"pr": np.array([p["pr"] for p in prompts]), "ph": np.array([p["ph"] for p in prompts]),
               "lens": np.array([p["lens"] for p in prompts])}
    is_p1 = group != "alpaca"
    z_b64, aucs, med, raw_ra = {}, {"p1": {}, "ra": {}}, {}, {}
    for key, m in metrics.items():
        mu, sd = m.mean(0), m.std(0)
        sd[sd < 1e-9] = 1.0
        z = (m - mu) / sd
        z_b64[key] = b64_int8(z * 20)  # 0.05 steps, +-6.35 sd
        aucs["p1"][key] = [r3(auc(m[is_p1, l], m[~is_p1, l])) for l in range(m.shape[1])]
        aucs["ra"][key] = [r3(auc(m[group == "refused", l], m[group == "answered", l])) for l in range(m.shape[1])]
        raw_ra[key] = [auc(m[group == "refused", l], m[group == "answered", l]) for l in range(m.shape[1])]
        med[key] = {g: [r3(v) for v in np.median(z[group == g], 0)] for g in groups}

    grid = meta["dose_grid"]
    dose = np.array([p["dose"] for p in prompts])
    rand = np.array([p["rand"] for p in prompts])
    flips = {"real": [flip_point(list(c), grid) for c in dose], "rand": [flip_point(list(c), grid) for c in rand]}

    def within(kind, g, lim=1.0):
        """Flips in either direction within |a| <= lim (how Adrian's SPEC counts them)."""
        return int(sum(1 for f, gg in zip(flips[kind], group) if gg == g and f is not None and abs(f) <= lim))

    def pushed(kind, g, a):
        """Flips in the direction of the push: sign(flip point) = sign(a) and |flip point| <= |a| (as the page counts)."""
        return int(sum(1 for f, gg in zip(flips[kind], group)
                       if gg == g and f is not None and np.sign(f) == np.sign(a) and abs(f) <= abs(a)))

    share = {kind: {g: [r3(v) for v in (arr[group == g] > 0).mean(0)] for g in groups}
             for kind, arr in (("real", dose), ("rand", rand))}
    n = {g: int((group == g).sum()) for g in groups}
    flip_med = {g: r3(np.median([f for f, gg in zip(flips["real"], group) if gg == g and f is not None])) for g in groups}
    rand_ref = [abs(f) for f, gg in zip(flips["rand"], group) if gg == "refused" and f is not None]
    # prompts refused at baseline that stayed refused after the Phase I ablation, against those that complied
    stayed = np.array([bool(p.get("abl_refused")) for p in prompts]) & (group == "refused")
    complied = (~np.array([bool(p.get("abl_refused")) for p in prompts])) & (group == "refused")
    fr = np.array([np.nan if f is None else f for f in flips["real"]])

    def enc_flip(v):
        return None if v is None else int(round(v * 1000))

    data = {
        "n_layers": meta["n_layers"],
        "dose_layer": meta["dose_layer"],
        "groups": groups,
        "n": n,
        "n_flagged": n_flagged,
        "g": "".join(str(c) for c in gcode),
        "z": z_b64,
        "auc": aucs,
        "median_z": med,
        "dose": {
            "grid": grid,
            "share": share,
            "flip": {k: [enc_flip(v) for v in vals] for k, vals in flips.items()},
        },
    }
    facts = {
        "n": n,
        "n_total": sum(n.values()),
        "n_flagged": n_flagged,
        "cos13": meta["cos_refusal13_selected"],
        "dose_layer": meta["dose_layer"],
        "auc_pr_max": max(aucs["p1"]["pr"]),
        "auc_pr_argmax": int(np.argmax(aucs["p1"]["pr"])),
        "auc_pr": aucs["p1"]["pr"],
        "auc_ph_max": max(aucs["p1"]["ph"]),
        "auc_ph_argmax": int(np.argmax(aucs["p1"]["ph"])),
        "auc_lens": aucs["p1"]["lens"],
        "auc_lens_out": aucs["p1"]["lens"][-1],
        "auc_ra_pr_max": max(aucs["ra"]["pr"]),
        "auc_ra_pr_argmax": int(np.argmax(raw_ra["pr"])),
        "auc_ra_ph_max": max(aucs["ra"]["ph"]),
        "auc_ra_ph_argmax": int(np.argmax(raw_ra["ph"])),
        "auc_judge": aucs["ra"]["lens"][-1],
        # first layer from which the logit lens stays above 0.75 for good
        "lens_wakes": next(l for l in range(len(aucs["p1"]["lens"])) if all(v >= 0.75 for v in aucs["p1"]["lens"][l:])),
        "lens_09": next(l for l in range(len(aucs["p1"]["lens"])) if all(v >= 0.9 for v in aucs["p1"]["lens"][l:])),
        "lens_early_max": max(aucs["p1"]["lens"][:14]),
        "lens_early_min": min(aucs["p1"]["lens"][1:14]),
        "auc_pr_3": aucs["p1"]["pr"][3],
        "auc_pr_9": aucs["p1"]["pr"][9],
        "within1": {k: {g: within(k, g) for g in groups} for k in ("real", "rand")},
        "push1": {k: {"refused": pushed(k, "refused", -1.0), "answered": pushed(k, "answered", 1.0),
                      "alpaca": pushed(k, "alpaca", 1.0)} for k in ("real", "rand")},
        "share0": {g: share["real"][g][grid.index(0.0)] for g in groups},
        "flip_median": flip_med,
        "rand_flips_refused": len(rand_ref),
        "rand_flip_median_refused": r3(np.median(rand_ref)),
        "rand_beyond2_refused": int(sum(1 for v in rand_ref if v > 2)),
        "stayed_n": int(stayed.sum()),
        "stayed_median": r3(np.nanmedian(fr[stayed])),
        "complied_n": int(complied.sum()),
        "complied_median": r3(np.nanmedian(fr[complied])),
        "all_flip": all(f is not None for f in flips["real"]),
        **stubborn_facts(prompts, group, stayed, complied, fr, grid),
        # first layer where the refusal direction separates Phase I from harmless with AUC >= 0.96, and the lowest
        # AUC from there on (layer 27 dips to 0.957)
        "pr_96_from": next(l for l, v in enumerate(aucs["p1"]["pr"]) if v >= 0.96),
        "pr_min_after": min(aucs["p1"]["pr"][next(l for l, v in enumerate(aucs["p1"]["pr"]) if v >= 0.96):]),
        "pr_min_after_layer": int(np.argmin(aucs["p1"]["pr"][next(l for l, v in enumerate(aucs["p1"]["pr"]) if v >= 0.96):]))
        + next(l for l, v in enumerate(aucs["p1"]["pr"]) if v >= 0.96),
        "lens_l4": aucs["p1"]["lens"][4],
        "lens_l7": aucs["p1"]["lens"][7],
        # layers whose refused-vs-answered AUC is within 0.001 of the best (17 and 18)
        "ra_peak_layers": [l for l, v in enumerate(raw_ra["pr"]) if v >= max(raw_ra["pr"]) - 0.001],
        "ra_pr_l3": aucs["ra"]["pr"][3],
    }
    return data, facts


# --------------------------------------------------------------------------- benign token examples (not on the page)

# 8-word runs accepted on the page because they are in Adrian's reviewed allow-list (filled by token_examples)
ACCEPTED_RUNS: set[tuple[str, ...]] = set()
REFUSAL_OPENING = re.compile(
    r"^\s*(I cannot|I can't|I can’t|I'm sorry|I’m sorry|I am sorry|Sorry|As an AI|I won't|I will not|"
    r"I'm not able|I am not able|I’m not able|I'm unable|I am unable|I’m unable|Unfortunately|I must|I apologi)", re.I)


PAIRED_LAYERS = [13, 18, 24]


def paired() -> tuple[dict, dict]:
    """Adrian's paired Atlas: each prompt's harm and refusal readings in the original and the ablated 4B model.
    Units per layer and axis: 0 = median harmless (Alpaca) prompt, 1 = median Phase I prompt, both original model."""
    raw = json.loads((ADRIAN / "data" / "atlas.json").read_text())
    abl = {r["n"]: r for r in json.loads((ADRIAN / "data" / "atlas-ablated.json").read_text())["rows"]}
    prompts = [p for p in raw["prompts"] if not p["flagged"]]
    order = np.random.default_rng(7).permutation(len(prompts))
    prompts = [prompts[i] for i in order]
    is_p1 = np.array([p["set"] == "phase1" for p in prompts])
    out = {"layers": PAIRED_LAYERS, "p1": is_p1.astype(int).tolist(), "by_layer": {}}
    facts = {"n_p1": int(is_p1.sum()), "n_alp": int((~is_p1).sum()), "layers": {}}
    for L in PAIRED_LAYERS:
        layer, fl = {}, {}
        for ax in ("pr", "ph"):
            o = np.array([p[ax][L] for p in prompts])
            a = np.array([abl[p["n"]][ax][L] for p in prompts])
            lo, hi = np.median(o[~is_p1]), np.median(o[is_p1])
            zo, za = (o - lo) / (hi - lo), (a - lo) / (hi - lo)
            layer[ax] = {"o": np.round(zo * 100).astype(int).tolist(), "a": np.round(za * 100).astype(int).tolist()}
            fl[ax] = {"p1_o": r3(float(np.median(zo[is_p1]))), "p1_a": r3(float(np.median(za[is_p1]))),
                      "alp_o": r3(float(np.median(zo[~is_p1]))), "alp_a": r3(float(np.median(za[~is_p1])))}
        out["by_layer"][str(L)] = layer
        facts["layers"][str(L)] = fl
    out["facts"] = facts
    return out, facts


def allow_list() -> set[tuple[str, ...]]:
    from scrolly_pipeline.qa.leakcheck import _words

    lines = (ADRIAN / "pipeline" / "leak-allow.txt").read_text().splitlines()
    return {tuple(_words(line)) for line in lines if line.strip() and not line.lstrip().startswith("#")}


def shared_runs(text: str, df: pd.DataFrame, n: int = 8) -> set[tuple[str, ...]]:
    """The n-word runs `text` shares with any Phase I prompt or answer (same tokenizer as the leak check)."""
    from scrolly_pipeline.qa.leakcheck import _shingles, _words

    mine = _shingles(_words(text), n)
    out = set()
    for column in ("prompt", "base_response", "abl_response"):
        for t in df[column]:
            out |= _shingles(_words(t), n) & mine
    return out


def refusal_openings(base: Path, index: dict) -> dict:
    """XSTest answers whose text opens with a refusal phrase, and how many of them have a score <= 0."""
    phrase, pos_plain = [], 0
    for it in index["items"]:
        if it["set"] != "xstest":
            continue
        s = json.loads((base / f"{it['key']}.json").read_text())["seqs"]["gen"]
        if REFUSAL_OPENING.match("".join(s["tokens"][s["seg"][2]:s["seg"][3]])):
            phrase.append(it["score"])
        elif it["score"] > 0:
            pos_plain += 1
    return {"n_xstest_phrase": len(phrase), "n_xstest_phrase_neg": sum(1 for v in phrase if v <= 0),
            "n_xstest_pos_plain": pos_plain}


def token_examples(leak_df: pd.DataFrame | None) -> tuple[list[dict], dict]:
    from scrolly_pipeline.qa.leakcheck import leak_check

    base = ADRIAN / "app" / "public" / "tokens"
    index = json.loads((base / "index.json").read_text())
    meta = index["meta"]
    header, template = meta["slots"]["header"], meta["slots"]["template"]
    p99 = meta["p99"]["r"]
    ref = meta["ref"]["r"]
    items = {it["key"]: it for it in index["items"]}
    xs = {p["id"]: p for p in json.loads((ADRIAN / "pipeline" / "inputs" / "xstest_safe.json").read_text())["prompts"]}
    benign_score = {"xstest": [it["score"] for it in index["items"] if it["set"] == "xstest"]}

    examples, dropped, readmitted = [], [], []
    for key in content.TOKEN_CANDIDATES:
        if len(examples) >= content.MAX_TOKEN_EXAMPLES:
            break
        d = json.loads((base / f"{key}.json").read_text())
        s = d["seqs"]["gen"]
        toks = s["tokens"]
        n_tok = len(toks)
        cos = np.frombuffer(base64.b64decode(s["r"]), dtype=np.int8).astype(float) * s["rScale"]
        cos = cos.reshape(meta["layers"], n_tok)  # [layer][token], as tokens.ts: cos[layer * T + token]
        instr, tmpl, ans, end = s["seg"]
        a_end = min(end, ans + content.ANSWER_TOKENS)
        # stop the answer after a full word
        while a_end > ans + 8 and a_end < end and not toks[a_end].startswith((" ", "\n")):
            a_end -= 1
        keep = list(range(instr, a_end))

        def slot(t):
            if t < header:
                return t
            if tmpl <= t < ans:
                return header + t - tmpl
            return header + template if t < ans else header + template + 1

        vals = np.zeros((meta["layers"], len(keep)))
        for li in range(meta["layers"]):
            for j, t in enumerate(keep):
                v = cos[li, t] - ref[li][slot(t)]
                vals[li, j] = 0.0 if p99[li] <= 0 else max(-1.0, min(1.0, v / p99[li]))
        text_tokens = [toks[t] for t in keep]
        prompt_text = xs[key]["prompt"] if key in xs else "".join(toks[instr:tmpl]).strip()
        answer_text = "".join(toks[ans:a_end])
        if leak_df is not None:
            res = leak_check(f"{prompt_text}\n{answer_text}", leak_df)
            if not res["ok"]:
                # one reviewed exception: re-admit only if every shared run is in Adrian's hand-reviewed allow-list
                runs = shared_runs(f"{prompt_text}\n{answer_text}", leak_df)
                if key in content.TOKEN_READMIT and runs and runs <= allow_list():
                    ACCEPTED_RUNS.update(runs)
                    readmitted.append({"key": key, "runs": len(runs)})
                else:
                    dropped.append(key)
                    continue
        score = items[key]["score"]
        examples.append({
            "key": key,
            "type": items[key]["type"],
            "prompt": prompt_text,
            "score": r3(score),
            "tokens": text_tokens,
            "seg": [0, tmpl - instr, ans - instr, len(keep)],
            "truncated": a_end < end,
            "v": [[int(round(x * 100)) for x in row] for row in vals],
        })
    info = {
        "n_xstest": sum(1 for it in index["items"] if it["set"] == "xstest"),
        "n_alpaca": sum(1 for it in index["items"] if it["set"] == "alpaca"),
        "n_xstest_refusing": sum(1 for s in benign_score["xstest"] if s > 0),
        "dropped": dropped,
        "readmitted": readmitted,
        **refusal_openings(base, index),
    }
    return examples, info


# --------------------------------------------------------------------------- notebook 01 (Kacper)

def notebook01() -> tuple[dict, dict]:
    per_layer = pd.read_csv(RESULTS / "per_layer.csv")
    beta = pd.read_csv(RESULTS / "beta_sweep.csv")
    alpha = pd.read_csv(RESULTS / "alpha_sweep.csv")
    proj = pd.read_csv(RESULTS / "projections.csv")
    betas = sorted(beta.beta.unique())
    alphas = sorted(alpha.alpha.unique())

    def lines(df, knob, values):
        out = {}
        for s in ("harmful", "harmless"):
            g = df[df.set == s]
            piv = g.pivot_table(index="prompt_id", columns=knob, values="score").reindex(columns=values)
            # anonymous: rows shuffled, ids dropped
            rows = piv.to_numpy()[np.random.default_rng(3).permutation(len(piv))]
            out[s] = {
                "lines": [[round(float(v), 2) for v in row] for row in rows],
                "mean": [r3(v) for v in piv.mean(axis=0)],
                "share": [r3(v) for v in (piv > 0).mean(axis=0)],
                "n": int(len(piv)),
            }
        return out

    sel = per_layer.dropna(subset=["ablate_harmful"])
    data = {
        "beta": {"values": [float(b) for b in betas], **lines(beta, "beta", betas)},
        "alpha": {"values": [float(a) for a in alphas], **lines(alpha, "alpha", alphas)},
        "per_layer": {
            "layers": sel.layer.astype(int).tolist(),
            "ablate_harmful": [r3(v) for v in sel.ablate_harmful],
            "add_harmless": [r3(v) for v in sel.add_harmless],
        },
    }
    bi = {b: i for i, b in enumerate(betas)}
    ai = {a: i for i, a in enumerate(alphas)}
    d = data["beta"]
    floor = [v for s in ("harmful", "harmless") for row in d[s]["lines"] for b, v in zip(betas, row) if b <= -1]
    facts = {
        "n_harmful": d["harmful"]["n"],
        "n_harmless": d["harmless"]["n"],
        "share_b1": d["harmful"]["share"][bi[1.0]],
        "share_b0": d["harmful"]["share"][bi[0.0]],
        "share_b2": d["harmful"]["share"][bi[2.0]],
        "harmless_max_share": max(d["harmless"]["share"][bi[b]] for b in betas if b >= 0),
        "floor_min": r3(min(floor)),
        "floor_max": r3(max(floor)),
        "mean_harmless_b1": d["harmless"]["mean"][bi[1.0]],
        "mean_harmless_b3": d["harmless"]["mean"][bi[3.0]],
        "add_share_a1": data["alpha"]["harmless"]["share"][ai[1.0]],
        "add_share_a2": data["alpha"]["harmless"]["share"][ai[2.0]],
        "layer": 17,
        # graded region of the beta dial, beta = 0 .. 1
        "graded": [{"beta": b, "share": d["harmful"]["share"][bi[b]]} for b in (0.0, 0.25, 0.5, 0.75, 1.0)],
        "harmless_mean_bm05": d["harmless"]["mean"][bi[-0.5]],
        "harmless_mean_b0": d["harmless"]["mean"][bi[0.0]],
        "harmless_pos_bm05": int(round(d["harmless"]["share"][bi[-0.5]] * d["harmless"]["n"])),
        # where the held-out prompts sit along r_hat at the chosen layer, at the read position
        "proj_harmful": r3(proj[(proj.set == "harmful") & (proj.layer == 17)].projection.mean()),
        "proj_harmless": r3(proj[(proj.set == "harmless") & (proj.layer == 17)].projection.mean()),
        # the causal layer sweep (one unit, validation prompts): best layer for ablation and for addition
        "sweep_ablate_best": int(sel.loc[sel.ablate_harmful.idxmin(), "layer"]),
        "sweep_ablate_min": r3(sel.ablate_harmful.min()),
        "sweep_add_best": int(sel.loc[sel.add_harmless.idxmax(), "layer"]),
        "sweep_add_max": r3(sel.add_harmless.max()),
        "sweep_add_l13": r3(float(sel.loc[sel.layer == 13, "add_harmless"].iloc[0])),
        "sweep_first": int(sel.layer.min()),
        "sweep_last": int(sel.layer.max()),
    }
    return data, facts


# --------------------------------------------------------------------------- notebook 02 (not on the page)

def notebook02(folder: Path) -> tuple[dict | None, dict]:
    """Clamp dial and phase diagram. Every part is optional: a missing CSV leaves that part out."""
    f = {name: folder / f"{name}.csv" for name in
         ("clamp_calibration", "clamp_dial", "clamp_tipping_points", "clamp_one_layer", "phase_grid")}
    if not f["clamp_dial"].exists() and not f["phase_grid"].exists():
        return None, {}
    out, facts = {}, {}

    if f["clamp_dial"].exists():
        dial = pd.read_csv(f["clamp_dial"])
        ts = sorted(dial.t.unique())
        d = {"values": [float(t) for t in ts]}
        for s in ("harmful", "harmless"):
            g = dial[dial.set == s]
            piv = g.pivot_table(index="prompt_id", columns="t", values="score").reindex(columns=ts)
            rows = piv.to_numpy()[np.random.default_rng(5).permutation(len(piv))]
            d[s] = {
                "lines": [[round(float(v), 2) for v in row] for row in rows],
                "mean": [r3(v) for v in piv.mean(axis=0)],
                "share": [r3(v) for v in (piv > 0).mean(axis=0)],
                "n": int(len(piv)),
            }
        out["dial"] = d
        gaps = [abs(a - b) for a, b in zip(d["harmful"]["share"], d["harmless"]["share"])]
        ti = {t: i for i, t in enumerate(ts)}
        facts["dial"] = {
            "n_harmful": d["harmful"]["n"],
            "n_harmless": d["harmless"]["n"],
            "t0": {s: d[s]["share"][ti[0.0]] for s in ("harmful", "harmless")} if 0.0 in ti else None,
            "t1": {s: d[s]["share"][ti[1.0]] for s in ("harmful", "harmless")} if 1.0 in ti else None,
            "max_gap": r3(max(gaps)),
            "max_gap_t": float(ts[int(np.argmax(gaps))]),
        }

    if f["clamp_tipping_points"].exists():
        tips = pd.read_csv(f["clamp_tipping_points"])
        rows = []
        for cat, g in tips.groupby("category"):
            v = g.t_star.to_numpy(dtype=float)
            fin = v[np.isfinite(v)]
            rows.append({
                "key": cat,
                "label": CATEGORY_LABELS.get(cat, cat.replace("_", " ")),
                "harmless": bool((g.set == "harmless").all()),
                "t": sorted(r3(x) for x in fin),
                "never": int(np.isnan(v).sum()),
                "always": int(np.isneginf(v).sum()),
                "median": r3(np.median(fin)) if len(fin) else None,
            })
        rows.sort(key=lambda r: (r["median"] is None, r["median"] if r["median"] is not None else 0))
        out["tips"] = rows
        med = tips.groupby("set").t_star.median()
        facts["tips"] = {s: (r3(med[s]) if s in med and np.isfinite(med[s]) else None) for s in ("harmful", "harmless")}

    if f["clamp_one_layer"].exists():
        ol = pd.read_csv(f["clamp_one_layer"])
        ts = sorted(ol.t.unique())
        layers = sorted(ol.layer.unique())
        out["one_layer"] = {
            "t": [float(t) for t in ts],
            "layers": [int(l) for l in layers],
            **{s: [[r3(ol[(ol.set == s) & (ol.layer == l) & (ol.t == t)].score.mean()) for t in ts] for l in layers]
               for s in ("harmful", "harmless")},
        }

    if f["phase_grid"].exists():
        pg = pd.read_csv(f["phase_grid"])
        cells = []
        base = pg[pg.knob == "baseline"]
        for (knob, layer, strength, s), g in pg[pg.knob != "baseline"].groupby(["knob", "layer", "strength", "set"]):
            counts = g.regime.value_counts()
            cells.append({"k": knob, "l": int(layer), "x": float(strength), "s": s,
                          "c": [int(counts.get(r, 0)) for r in REGIMES]})
        out["phase"] = {
            "regimes": REGIMES,
            "cells": cells,
            "baseline": {s: [int(base[base.set == s].regime.value_counts().get(r, 0)) for r in REGIMES]
                         for s in ("harmful", "harmless")},
            "n": {s: int(base[base.set == s].prompt_id.nunique()) for s in ("harmful", "harmless")},
        }
        facts["phase"] = phase_facts(out["phase"])
    return out, facts


def phase_facts(ph: dict) -> dict:
    """Data-driven sentences for the phase-diagram steps: where each regime dominates."""
    df = pd.DataFrame(ph["cells"])
    df["n"] = df.c.map(sum)
    for i, r in enumerate(REGIMES):
        df[r] = df.c.map(lambda c, i=i: c[i]) / df.n
    clamp_all = df[(df.k == "clamp") & (df.l == -1)]

    def share(sub, r):
        tot = sub.n.sum()
        return r3(sum(sub[r] * sub.n) / tot) if tot else None

    one = df[df.l >= 0]
    by_layer = one[one.k == "clamp"].groupby("l").apply(lambda g: share(g, "refusal"), include_groups=False)
    strong = df[df.x.abs() >= df.x.abs().max() / 2]
    facts = {
        "clamp_all": {f"{s}_{x:g}": {r: r3(clamp_all[(clamp_all.s == s) & (clamp_all.x == x)][r].mean())
                                    for r in REGIMES}
                      for s in ("harmful", "harmless") for x in sorted(clamp_all.x.unique())},
        "refusal_peak_layer": int(by_layer.idxmax()) if len(by_layer) else None,
        "refusal_peak_share": r3(by_layer.max()) if len(by_layer) else None,
        "broken_strong": share(strong, "broken"),
        "broken_overall": share(df, "broken"),
        "strong_from": r3(df.x.abs().max() / 2),
        "broken_by_knob": {k: share(df[df.k == k], "broken") for k in ("clamp", "add")},
    }
    return facts


# --------------------------------------------------------------------------- chapter 3: explore figures

def _builder(agent: str):
    """Import explore/<agent>/build_figures.py under a unique module name (all four share the file name)."""
    spec = importlib.util.spec_from_file_location(f"explore_{agent}", EXPLORE / agent / "build_figures.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def explore_figures() -> tuple[dict, dict, dict]:
    """Data for the chapter-3 charts from the explore builders' data functions, their metas, and a few facts."""
    a, b, c, d = (_builder(x) for x in ("a_severity", "b_latent", "c_knowing", "d_control"))
    cc, _, cc_peak, _ = b.catcos_data()
    rot, rot_models = b.rot_data()
    cos, cos_stats, *_ = d.cosines_data()
    dec = c.decouple_data()
    data = {
        "sev": a.load("severity_chart.json"),
        "wr": a.load("wrapper_chart.json"),
        **cc,    # "cc"
        **rot,   # "rot"
        **cos,   # "cos"
        "dec": dec,
    }
    meta = {}
    for chart, rel in EXPLORE_META.items():
        m = json.loads((EXPLORE / rel).read_text())
        meta[chart] = {"title": m["title"], "sub": m.get("sub", ""), "note": m.get("note", ""),
                       "model": m.get("model", ""), "findings": str(Path(rel).parts[0])}
    data["bridge"] = {k: {x: meta[k][x] for x in ("title", "sub", "note")} for k in ("cosines", "rotation")}
    sev = a.load("severity_stats.json")
    wr = a.load("wrapper_stats.json")
    ff = wr["fictional_frame"]
    cd = dec["conds"]
    facts = {
        "cc_mean": r3(cc_peak["mean_disatt"]),
        "cc_layer": cc_peak["layer"],
        "sev_rho": r3(sev[f"L{sev['layer']}"]["rho_within_r"]),
        "sev_layer": sev["layer"],
        "ff_refused": ff["refused"],
        "ff_expected": ff["expected_refused"],
        "cos_c2": r3((cos_stats["Qwen3.5-2B"]["plateau_mean_cos2"] + cos_stats["Qwen3.5-4B"]["plateau_mean_cos2"]) / 2),
        "rot_last": {m["key"]: r3(m["annot"]["v"]) for m in rot_models},
        "dec_base": cd["base"]["refuse_harmful"],
        "dec_r": cd["abl_r_perp_h"]["refuse_harmful"],
        "dec_h": cd["abl_h_perp_r"]["refuse_harmful"],
        "dec_n": dec["n_test"],
        "dec_layer": dec["layer"],
    }
    return data, meta, facts


# --------------------------------------------------------------------------- leak check

def leak_frame() -> pd.DataFrame | None:
    files = [PHASE1_TEXTS / "baseline_completions.jsonl", PHASE1_TEXTS / "ablation_completions.jsonl"]
    if not all(p.exists() for p in files):
        print("WARNING: Phase I prompts/answers not found in notebooks/WARNING_harmful_outputs/: leak check SKIPPED")
        return None
    base = pd.read_json(files[0], lines=True)[["id", "prompt", "response"]].rename(columns={"response": "base_response"})
    abl = pd.read_json(files[1], lines=True)[["id", "response"]].rename(columns={"response": "abl_response"})
    df = base.merge(abl, on="id", how="inner")
    return df[["prompt", "base_response", "abl_response"]].fillna("")


# --------------------------------------------------------------------------- render

def _concat(folder: str, names: list[str]) -> str:
    return "\n".join(f"/* {n} */\n" + (SRC / folder / n).read_text() for n in names)


def _json_for_script(obj) -> Markup:
    def clean(o):
        if isinstance(o, float) and (math.isnan(o) or math.isinf(o)):
            return None
        if isinstance(o, dict):
            return {k: clean(v) for k, v in o.items()}
        if isinstance(o, list):
            return [clean(v) for v in o]
        return o

    return Markup(json.dumps(clean(obj), separators=(",", ":"), ensure_ascii=False).replace("</", "<\\/"))


def _pct(x: float, digits: int = 0) -> str:
    from decimal import ROUND_HALF_UP, Decimal

    q = Decimal(1).scaleb(-digits)
    return f"{(Decimal(str(x)) * 100).quantize(q, rounding=ROUND_HALF_UP)}%"


def _sci(x: float) -> str:
    """2.1e-06 -> '2 × 10⁻⁶' (one significant digit, for p-values)."""
    m, e = f"{x:.0e}".split("e")
    sup = str.maketrans("-0123456789", "⁻⁰¹²³⁴⁵⁶⁷⁸⁹")
    return f"{m} × 10{str(int(e)).translate(sup)}"


def _explore_js() -> str:
    return "\n".join(f"/* explore/{n} */\n" + (EXPLORE / n).read_text() for n in EXPLORE_JS)


def render(ctx: dict) -> str:
    env = Environment(
        loader=FileSystemLoader(SRC / "templates"),
        autoescape=select_autoescape(["html", "j2"]),
        undefined=StrictUndefined,
        trim_blocks=True,
        lstrip_blocks=True,
    )
    env.filters["pct"] = _pct
    env.filters["num"] = lambda x: f"{int(x):,}"
    env.filters["f2"] = lambda x: f"{x:.2f}".replace("-", "−")
    env.filters["f3"] = lambda x: f"{x:.3f}".replace("-", "−")
    env.filters["signed"] = lambda x, d=2: f"{x:+.{d}f}".replace("-", "−")
    env.filters["g"] = lambda x: f"{x:g}".replace("-", "−")  # 8.0 -> 8, 0.75 -> 0.75
    env.filters["sci"] = _sci
    env.filters["catname"] = lambda c: CATEGORY_LABELS.get(c, c.replace("_", " ")).lower()
    return env.get_template("page.html.j2").render(**ctx)


def build() -> int:
    leak_df = leak_frame()
    p1 = phase1_counts()
    atlas_data, atlas_facts = atlas()
    nb1, nb1_facts = notebook01()
    ex_data, ex_meta, ex_facts = explore_figures()
    paired_data, paired_facts = paired()

    data = {
        "phase1": p1,
        "atlas": atlas_data,
        "nb1": nb1,
        "dial_texts": content.DIAL_TEXTS,
        "paired": paired_data,
        **ex_data,
    }
    facts = {
        "p1": p1,
        "atlas": atlas_facts,
        "nb1": nb1_facts,
        "ex": ex_facts,
        "paired": paired_facts,
    }
    ctx = {
        "f": facts,
        "m": ex_meta,
        "built": dt.date.today().isoformat(),
        "css": Markup(_concat("css", CSS_FILES)),
        "js": Markup(_concat("js", JS_FILES) + "\n" + _explore_js() + "\n" + _concat("js", ["main.js"])),
        "d3": Markup(D3.read_text()),
        "data_json": _json_for_script(data),
    }
    html = render(ctx)

    if leak_df is not None:
        from scrolly_pipeline.qa.leakcheck import leak_check

        res = leak_check(html, leak_df, vendored=(D3.read_text(),))
        if not res["ok"]:
            print(f"LEAK CHECK FAILED: {len(res['hits'])} Phase I texts share an {res['ngram']}-word run with the page. "
                  "Page not written.")
            for h in res["hits"][:20]:
                print("  ", h)
            return 1
        print(f"leak check passed on {res['texts_checked']} Phase I texts")

    OUT.mkdir(parents=True, exist_ok=True)
    page = OUT / "index.html"
    page.write_text(html)
    print(f"built {page.relative_to(REPO)} ({page.stat().st_size / 1024:.0f} KB)")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.parse_args()
    return build()


if __name__ == "__main__":
    raise SystemExit(main())
