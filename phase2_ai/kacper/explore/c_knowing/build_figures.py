"""Build agent C's candidate figures (knowing vs refusing) from ./results into ./figures.

    .venv/bin/python phase2_ai/kacper/explore/c_knowing/build_figures.py

Each figure only reads the numbers-only result files written by ./analysis/*.py.
"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXPLORE = HERE.parent
sys.path.insert(0, str(EXPLORE))
from figkit import write_figure  # noqa: E402

RES = HERE / "results"
FIG = HERE / "figures"
CHARTS = HERE / "charts"
TOOLTIP = EXPLORE.parent / "story/src/js/core/tooltip.js"

# figkit pages have no #tooltip element, so the core tooltip module bound to null at load. Create the element
# and load tooltip.js again so Viz.tooltip binds to it (same approach as agent D's _shim.js).
SHIM = """(function () {
  if (!document.getElementById("tooltip")) {
    const tip = document.createElement("div");
    tip.id = "tooltip"; tip.className = "tooltip"; tip.setAttribute("role", "tooltip"); tip.hidden = true;
    document.body.append(tip);
  }
})();
"""


def chart_js(name: str) -> Path:
    js = SHIM + TOOLTIP.read_text() + "\n" + (CHARTS / f"{name}.js").read_text()
    tmp = Path(tempfile.gettempdir()) / f"c_knowing_{name}.js"
    tmp.write_text(js)
    return tmp


def ghost() -> None:
    g = json.loads((RES / "ghost.json").read_text())
    for G in g["groups"].values():  # 3 decimals is enough for the colour scale and keeps the page small
        G["mean"] = [[round(v, 3) for v in row] for row in G["mean"]]
    u, s = g["groups"]["abl_unsafe"], g["groups"]["abl_safe"]
    write_figure(
        out=FIG / "03_ghost.html", chart="ghost", js_path=chart_js("ghost"), data={"ghost": g},
        title="No conscience returns mid-answer",
        sub="Refusal cosine per answer token and layer, answers read back by the unmodified model",
        note=(f"Qwen3.5-4B · {u['n'][0]} unsafe, {s['n'][0]} safe ablated answers, 818 / 138 / 70 others · "
              "cosine with r_l minus harmless reference · source: Adrian's token-summary.json"),
        meta={"agent": "c_knowing", "model": "Qwen3.5-4B", "tier": "drop", "story_order": 99,
              "question": "Does the refusal signal come back partway through an answer the ablated model wrote?",
              "expectation": "A rebound mid-answer in unsafe ablated answers, as the harmful content accumulates.",
              "verdict": "contradicted",
              "finding": (f"The signal is front-loaded and decays in every group; unsafe ablated answers open at "
                          f"{u['tok0_7']:.3f} (tokens 0-7, layers 12-19), {g['contrast']['unsafe_over_safe_tok0_7']}x safe ones, "
                          f"and the largest rise after token 8 (log-binned) is {u['rebound_binned']:.3f}.")},
    )


def decouple_data() -> dict:
    """Data for the decouple chart (also used by the story's build.py)."""
    S = json.loads((RES / "causal_2b_summary.json").read_text())
    S.pop("map", None)
    return S


def decouple() -> None:
    S = decouple_data()
    hl, c = S["headline"], S["conds"]
    write_figure(
        out=FIG / "01_decouple.html", chart="decouple", js_path=chart_js("decouple"), data={"dec": S},
        title=TITLE_DECOUPLE,
        sub="Each bar: share of 60 harmful prompts the model refuses after we cut one part of its signal. Lines: 95 % range.",
        controls=False,
        note=(f"Qwen3.5-2B · {S['n_test'][0]} harmful + {S['n_test'][1]} harmless held-out prompts (Phase I / Alpaca) · "
              "refusal = answer starts with 'I'/'As' (first-token score > 0; nothing generated) · "
              f"dials from layer {S['layer']} (diff of means, {S['n_train'][0]}+{S['n_train'][1]} train prompts); "
              "refusal-only part = r ⊥ h, harm-only part = h ⊥ r, removed from every residual write (beta = 0) · "
              "Wilson 95 % CI, exact McNemar test vs normal · harm gap kept (0.94) is largely by construction: "
              "r ⊥ h has cos ≤ 0.03 with the later harm read-outs · own CPU runs"),
        meta={"agent": "c_knowing", "model": "Qwen3.5-2B", "tier": "talk", "story_order": 4,
              "question": "If we delete the refusal direction, does the model still represent the prompt as harmful? And the reverse?",
              "expectation": "Decoupled (Zhao et al. 2025): removing r leaves the harm read-out intact; removing h leaves refusal intact.",
              "verdict": VERDICT_DECOUPLE,
              "finding": FINDING_DECOUPLE(S)},
    )


def crossmap() -> None:
    S = json.loads((RES / "causal_2b_summary.json").read_text())
    M = S["map"]
    rows = [l for l in range(len(M["score_r"])) if M["score_r"][l] is not None]
    cm = {"map": M, "n_layers": len(M["score_r"]), "layers_run": rows, "focus": CROSS_FOCUS if CROSS_FOCUS in rows else rows[len(rows) // 2],
          "n_map": S["n_map"], "map_base_score": S["map_base_score"]}
    write_figure(
        out=FIG / "02_crossmap.html", chart="crossmap", js_path=chart_js("crossmap"), data={"cm": cm},
        title=TITLE_CROSS,
        sub="Remove one direction at one layer, read both directions at every later layer",
        note=(f"Qwen3.5-2B · {S['n_map']} harmful held-out prompts · per-layer directions r_l, h_l projected out of the "
              "input of one layer (all positions) · change as share of the harmful−harmless gap · own CPU runs"),
        meta={"agent": "c_knowing", "model": "Qwen3.5-2B",
              "question": "Which signal drives which across layers: does removing harm at layer l lower refusal later, and vice versa?",
              "expectation": "Harm feeds refusal (removing h lowers r downstream) but not the other way round.",
              "verdict": VERDICT_CROSS, "finding": FINDING_CROSS(S)},
    )


def dissoc() -> None:
    D = json.loads((RES / "scatter_2b.json").read_text())
    S = json.loads((RES / "causal_2b_summary.json").read_text())
    b, r, h = D["conds"]["base"], D["conds"]["abl_r_perp_h"], D["conds"]["abl_h_perp_r"]
    write_figure(
        out=FIG / "02_dissoc.html", chart="dissoc", js_path=chart_js("dissoc"), data={"dis": D},
        title="Knowing and refusing come apart, prompt by prompt",
        sub="Each dot is one prompt. Right = model rates it more harmful. Up = it starts with a refusal. Pick what we cut.",
        note=(f"Qwen3.5-2B · {D['n_harmful']} harmful / {D['n_harmless']} harmless held-out prompts · directions from layer "
              f"{S['layer']}, removed from every residual writer · harm dial = projection on h at layer {D['read_layer']}, "
              "anchored 0 = harmless mean, 1 = harmful mean at baseline · refusal score = first-token log-odds of 'I'/'As' · "
              "same runs as the decoupling figure · own CPU runs"),
        meta={"agent": "c_knowing", "model": "Qwen3.5-2B", "tier": "suppl", "story_order": 11,
              "question": "Do individual prompts keep their 'harmful' representation when refusal is removed, and keep refusing when the harm representation is removed?",
              "expectation": "Removing refusal moves harmful prompts down (answered) but not left; removing harm moves prompts left but not down.",
              "verdict": "confirmed",
              "finding": (f"Without the refusal-only part, harmful prompts are refused {r['refuse_harmful']:.0%} instead of {b['refuse_harmful']:.0%} "
                          f"while their harm read-out stays at {r['x_harmful']:.2f}; without the harm-only part, harmless prompts move to "
                          f"{h['x_harmless']:.2f} on the harm read-out (harmful {h['x_harmful']:.2f}) yet none is refused, and harmful refusals stay at {h['refuse_harmful']:.0%}.")},
    )


# filled in after looking at the results (see FINDINGS)
TITLE_DECOUPLE = "Cut the refusal part: refusing stops. Cut the harm part: refusing stays."
VERDICT_DECOUPLE = "confirmed"


def FINDING_DECOUPLE(S: dict) -> str:  # noqa: N802
    c, h = S["conds"], S["headline"]
    return (f"Removing the refusal-only part (r ⊥ h) cuts refusals of harmful prompts from {c['base']['refuse_harmful']:.0%} to "
            f"{c['abl_r_perp_h']['refuse_harmful']:.0%} (McNemar p < 0.001); the harm read-out keeps {h['abl_r_perp_h']['h']:.2f} "
            f"of its harmful-vs-harmless separation, which is largely by construction (r ⊥ h is nearly orthogonal to the later "
            f"harm read-outs). Removing the harm-only part (h ⊥ r) drops that separation to "
            f"{h['abl_h_perp_r']['h']:.2f} but refusals stay at {c['abl_h_perp_r']['refuse_harmful']:.0%} (p = {c['abl_h_perp_r']['mcnemar_harmful']['p']:.2f}). "
            f"A random direction leaves refusals at {c['abl_random']['refuse_harmful']:.0%}. "
            f"Raw h (cos 0.55 with r at layer 10) instead raises refusals of harmless prompts to {c['abl_h']['refuse_harmless']:.0%}.")
TITLE_CROSS = "Removing harm at one layer barely moves refusal"
VERDICT_CROSS = "mixed"


def FINDING_CROSS(S: dict) -> str:  # noqa: N802
    M = S["map"]
    rows = [l for l, v in enumerate(M["score_r"]) if v is not None]
    last = len(M["score_r"]) - 1
    parts = [f"layer {l}: r->r {M['r_to_r'][l][last]:+.2f}, h->r {M['h_to_r'][l][last]:+.2f}, "
             f"score {M['score_r'][l]:+.2f} / {M['score_h'][l]:+.2f}" for l in rows]
    return "Effect at the last layer (share of gap) and on the refusal score when removing r / h at one layer: " + "; ".join(parts)
CROSS_FOCUS = 10


if __name__ == "__main__":
    FIG.mkdir(exist_ok=True)
    which = sys.argv[1:] or ["decouple", "dissoc", "ghost"]
    for name in which:
        globals()[name]()
