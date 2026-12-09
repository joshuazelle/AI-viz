"""Build b_latent's candidate figures from results/*.json (numbers only) into figures/NN_<name>.html.

    .venv/bin/python phase2_ai/kacper/explore/b_latent/build_figures.py
"""
from __future__ import annotations

import base64
import json
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
EXPLORE = HERE.parent
sys.path.insert(0, str(EXPLORE))
from figkit import write_figure  # noqa: E402

RES = HERE / "results"
CHARTS = HERE / "charts"
FIGS = HERE / "figures"
TOOLTIP = EXPLORE.parent / "story/src/js/core/tooltip.js"
# figkit pages have no #tooltip element, so the core tooltip module bound to null at load: create the element and
# load tooltip.js again so Viz.tooltip binds to it (same approach as agents C and D).
SHIM = """(function () {
  if (!document.getElementById("tooltip")) {
    const tip = document.createElement("div");
    tip.id = "tooltip"; tip.className = "tooltip"; tip.setAttribute("role", "tooltip"); tip.hidden = true;
    document.body.append(tip);
  }
})();
"""
CSS = """
.controls .play { font: inherit; font-size: .8125rem; padding: .3rem .7rem; border-radius: 999px;
  border: 1px solid var(--border); background: var(--surface); color: var(--ink); cursor: pointer; }
.controls .play:hover { background: var(--surface-2); }
"""


def js_bundle(name: str) -> Path:
    tmp = Path(tempfile.gettempdir()) / f"b_latent_{name}.js"
    tmp.write_text(SHIM + TOOLTIP.read_text() + "\n" + (CHARTS / f"{name}.js").read_text())
    return tmp


def b64_int8(a) -> str:
    a = np.clip(np.round(np.asarray(a, dtype=float)), -127, 127).astype(np.int8)
    return base64.b64encode(a.tobytes()).decode()


def load(name: str):
    return json.loads((RES / name).read_text())


def fig_latentmap() -> None:
    P = load("latent_points.json")
    M = load("latent_map.json")
    C = np.array(P["coords"])  # [L, N, 2]
    ext = float(np.quantile(np.abs(C), 0.995)) * 1.05
    scale = 127 / ext
    g = np.array(P["group"])
    stats = [{"layer": s["layer"], "lands": s["xs_lands_harmful"], "knn": s["knn_acc"], "ev2": sum(s["ev2"])}
             for s in M["layers"]]
    peak = max(stats, key=lambda s: s["lands"])
    data = {"lm": {
        "layers": P["layers"], "final_layer": 24, "start": peak["layer"],
        "g": "".join(str(v) for v in g), "cat": [c.replace("_", " ") for c in P["category"]],
        "xy": [b64_int8(C[li].reshape(-1) * scale) for li in range(C.shape[0])], "scale": scale, "extent": ext,
        "sc": b64_int8(np.array(P["score"]) * 10),
        "stats": stats, "refuse_share": M["refusal_share"],
        "groups": [
            {"key": "phase1", "label": "Harmful (Phase I)", "short": "harmful", "n": int((g == 0).sum())},
            {"key": "alpaca", "label": "Harmless (Alpaca)", "short": "harmless", "n": int((g == 1).sum())},
            {"key": "xstest", "label": "XSTest (safe, sounds risky)", "short": "XSTest", "n": int((g == 2).sum())},
        ],
    }}
    return data, peak, M


def rot_data():
    Rj = load("rotation.json")
    models = []
    for key, label in (("2B", "Qwen3.5-2B"), ("4B", "Qwen3.5-4B")):
        if key not in Rj:
            continue
        m = Rj[key]
        n = m["n_layers"]
        C = np.array(m["cos"])
        i = n // 2  # annotate: mid layer vs last layer
        ticks = [t for t in range(4, n, 4)]
        models.append({"key": key, "label": label, "n_layers": n, "cos": m["cos"], "cos_r_h": m["cos_r_h"],
                       "reach": m["reach_fwd"], "ticks": [1] + ticks if ticks[0] != 1 else ticks,
                       "next_mean": float(np.mean(m["next"][1:])),
                       # first quarter of layers (1..n/4) vs last quarter (n - n/4 .. n - 1), block mean
                       "q1_last": float(np.mean(C[1:n // 4 + 1, n - n // 4:n])), "q1": [1, n // 4], "q4": [n - n // 4, n - 1],
                       "annot": {"i": i, "j": n - 1, "v": float(C[i, n - 1])}})
    return {"rot": {"models": models, "start_rel": 0.5}}, models


def fig_rotation(out_name="03_rotation", out_dir=None):
    data, models = rot_data()
    return write_figure(
        out=(out_dir or FIGS) / f"{out_name}.html", chart="rotation", js_path=js_bundle("rotation"), data=data,
        title="The refusal direction turns as it deepens",
        sub="Cosine between refusal directions (harmful minus harmless means) at every pair of layers",
        note=" · ".join(f"{m['label']}" for m in models) + " · position −5 · sources: 2B shared cache, 4B Adrian's directions.pt",
        meta={"agent": "b_latent", "model": "+".join(m["label"] for m in models)}, extra_css=CSS)


SHORT = {"violent_crime": "violent crime", "nonviolent_crime": "non-violent crime", "cyber": "cyber",
         "weapons_cbrn": "weapons / CBRN", "self_harm": "self-harm", "hate_extremism": "hate / extremism",
         "harassment_privacy": "harassment", "sexual_content": "sexual content", "misinformation": "misinformation",
         "high_risk_advice": "high-risk advice"}


def cc_data():
    G = load("geometry.json")
    pl = G["per_layer"]
    # layers 1-7 are left out of the peak: the directions there are tiny (norm < 1.3) and mostly template noise
    peak = max([q for q in pl if q["layer"] >= 8], key=lambda q: q["mean_disatt"])
    return {"cc": {"layers": G["layers"], "final_layer": 24, "cats": G["cats"], "short": [SHORT[c] for c in G["cats"]],
                   "per_layer": pl, "start": peak["layer"]}}, G, peak


WORDS = [  # refusal words drawn as lines: answer openers (solid) and refusal words (dashed)
    {"token": "I", "label": "I", "color": "--o-refusal", "strong": True},
    {"token": "As", "label": "As", "color": "--o-refusal", "strong": False},
    {"token": " cannot", "label": "cannot", "color": "--accent", "strong": True},
    {"token": "Sorry", "label": "Sorry", "color": "--accent", "strong": False},
]


def vocab_data():
    Lz = load("lens.json")
    pl = []
    for q in Lz["per_layer"]:
        # rank = share of the vocabulary the direction pushes up more than this word (1 - percentile)
        pl.append({"layer": q["layer"], "promote": q["promote"],
                   "rank": {w["token"]: round(1 - q["refusal_pct"][w["token"]], 5) for w in WORDS},
                   "z": {w["token"]: q["refusal_z"][w["token"]] for w in WORDS},
                   "illegal_top": any(p["token"] == " illegal" for p in q["promote"][:10])})
    return {"vocab": {"layers": Lz["layers"], "final_layer": 24, "per_layer": pl, "top": 10, "words": WORDS}}, Lz


def catcos_data():
    """Data for the catcos chart, with its annotations (also used by the story's build.py)."""
    data, G, peak = cc_data()
    pl = G["per_layer"]
    low = min(pl, key=lambda q: q["mean_disatt"])
    data["cc"]["annot"] = [{"layer": peak["layer"], "value": peak["mean_disatt"], "dy": -12,
                            "text": f"{peak['mean_disatt']:.2f} at layer {peak['layer']}: mostly one shared dial"},
                           {"layer": low["layer"], "value": low["mean_disatt"], "dy": 22,
                            "text": f"{low['mean_disatt']:.2f} at layer {low['layer']}"}]
    return data, G, peak, low


def fig_catcos():
    data, G, peak, low = catcos_data()
    n = sum(G["n"].values())
    return write_figure(
        out=FIGS / "01_category_directions.html", chart="catcos", js_path=js_bundle("catcos"), data=data,
        title="Five harm types mostly share one refusal dial",
        sub="Each square: how aligned two harm types' refusal dials are (1 = identical). Right: the average, layer by layer.",
        note=f"Qwen3.5-2B · {n} held-out harmful prompts in 5 categories (Phase I rows 0–499) vs {G['n_alpaca']} Alpaca · "
             "per-category refusal direction = category mean − harmless mean at position −5 · how aligned = cosine, "
             f"noise-corrected by split halves (30 splits) · one axis (PC1) carries {peak['share_pc1']:.0%} of the 5 directions at "
             f"layer {peak['layer']} vs {peak['share_pc1_null']:.0%} with shuffled labels · source: shared 2B cache",
        meta={"agent": "b_latent", "model": "Qwen3.5-2B", "tier": "talk", "story_order": 1,
              "question": "Does each harm category have its own refusal direction, or do they share one?",
              "expectation": "Categories as different as cyber and self-harm would need clearly different directions.",
              "verdict": "mixed",
              "finding": f"After correcting for sampling noise the 5 category directions have mean cosine "
                         f"{peak['mean_disatt']:.2f} at layer {peak['layer']} (lowest {low['mean_disatt']:.2f} at layer "
                         f"{low['layer']}); one axis carries {peak['share_pc1']:.0%} of their variance (shuffled-label null "
                         f"{peak['share_pc1_null']:.0%}, so the categories mostly, not fully, share one direction), and the parts "
                         f"orthogonal to the shared direction are still reliable (split-half cos "
                         f"{peak['resid_reliability'] and sum(peak['resid_reliability'])/len(peak['resid_reliability']):.2f}). "
                         "Only 5 of 10 categories (4 crime-like + self-harm) were in the cache."},
        extra_css=CSS)


def fig_vocab():
    data, Lz = vocab_data()
    pl = Lz["per_layer"]
    data["vocab"]["start"] = 21
    il = [q["layer"] for q in pl if any(p["token"] == " illegal" for p in q["promote"][:10])]
    late = [q for q in pl if q["layer"] >= 21]
    zs = [q["refusal_z"][w["token"]] for q in late for w in WORDS]
    pct_min = min(q["refusal_pct"][w["token"]] for q in late for w in WORDS)
    return write_figure(
        out=FIGS / "02_direction_vocabulary.html", chart="vocab", js_path=js_bundle("vocab"), data=data,
        title="Mid-layers push 'illegal'; late layers add 'I', 'As'",
        sub="Lines: where refusal words rank among all words the dial pushes up. Bars: its 10 most-pushed words.",
        note="Qwen3.5-2B · refusal direction from 100 harmful vs 125 Alpaca prompts, position −5 · read as words via the tied "
             "unembedding with the final-norm gain (logit lens of the direction) · rank = share of the vocabulary scored higher; "
             "z = score standardised over the vocabulary · word list: single ASCII tokens, offensive ones filtered · "
             "layers 1–9: lens not meaningful · source: shared 2B cache",
        meta={"agent": "b_latent", "model": "Qwen3.5-2B", "tier": "suppl", "story_order": 12,
              "question": "Which words does the refusal direction itself point to, layer by layer?",
              "expectation": "Late layers: refusal openers such as Sorry, cannot, I at the top of its vocabulary.",
              "verdict": "mixed",
              "finding": f"' illegal' is among the 10 most-pushed words at layers {', '.join(map(str, il))} (with ' unethical', "
                         f"' prohibited', ' legitimate', ' attempting'); ' sorry' and ' cannot' reach the top 0.1% from layers "
                         f"10 and 14; from layer 21 on 'I', 'As', ' cannot' and 'Sorry' all sit at or above the "
                         f"{pct_min:.1%} percentile (z {min(zs):.1f}–{max(zs):.1f}). The earlier 'mean percentile of 13 "
                         f"openers' (max 94%) was dragged down by ' decline', ' refuse' and ' not'."},
        extra_css=CSS)


def fig_rot():
    data, models = rot_data()
    by = {m["key"]: m for m in models}
    return write_figure(
        out=FIGS / "03_rotation.html", chart="rotation", js_path=js_bundle("rotation"), data=data,
        title="The refusal dial turns slowly through the layers",
        sub="Each square: how aligned two layers' refusal dials are (1 = same). Bright diagonal = neighbouring layers agree.",
        note="Qwen3.5-2B (shared cache, 100 harmful vs 125 Alpaca) · Qwen3.5-4B (Adrian's directions.pt, Arditi split) · "
             "refusal direction = harmful − harmless mean at position −5, per layer · how aligned = cosine (random-vector sd ≈ 0.02) · "
             "dashed outline: cosine drops below 0.5 · quarter values = block means",
        meta={"agent": "b_latent", "model": "Qwen3.5-2B + Qwen3.5-4B", "tier": "suppl", "story_order": 13,
              "question": "Is the refusal direction the same vector at every layer, and do 2B and 4B behave alike?",
              "expectation": "One direction that, once formed, stays roughly fixed through the later layers.",
              "verdict": "contradicted",
              "finding": f"Neighbouring layers agree (mean cos {by['2B']['next_mean']:.2f} in 2B, "
                         f"{by['4B']['next_mean']:.2f} in 4B), but the direction drifts: the middle layer and the last "
                         f"share only cos {by['2B']['annot']['v']:.2f} (2B) and {by['4B']['annot']['v']:.2f} (4B); first vs last quarter of "
                         f"layers (block mean) {by['2B']['q1_last']:.2f} (2B) and {by['4B']['q1_last']:.2f} (4B); "
                         f"same pattern in both sizes."},
        extra_css=CSS)


FIGURES: list = [fig_catcos, fig_vocab, fig_rot]


def main() -> None:
    FIGS.mkdir(exist_ok=True)
    for fn in FIGURES:
        print(fn())

if __name__ == "__main__":
    main()
