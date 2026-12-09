"""Build agent A's candidate figures from results/*.json (run analysis/0*.py first).

    .venv/bin/python phase2_ai/kacper/explore/a_severity/build_figures.py
"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from figkit import write_figure  # noqa: E402

RES = HERE / "results"
CH = HERE / "charts"
FIG = HERE / "figures"
AGENT = "a_severity"
MODEL = "Qwen3.5-4B"


def js(name: str) -> Path:
    """Chart module with the shared helpers prepended (figkit inlines a single file)."""
    tmp = Path(tempfile.gettempdir()) / f"agentA_{name}.js"
    tmp.write_text((CH / "_shared.js").read_text() + "\n" + (CH / f"{name}.js").read_text())
    return tmp


# Severity ramp amber -> orange -> crimson, the same hexes in both modes; validated with the dataviz
# validate_palette.js (light on #fcfcfb and dark on #1a1a19: band, chroma, CVD and normal-vision floors pass;
# contrast WARN on one step, relieved by direct labels and the table view). Refused blue is lifted in dark mode
# (#4a90e2, passes all-pairs with the answered pink), because the story's #256abf nearly vanishes on #1a1a19.
SEV = "--sev-1:#be9a11;--sev-2:#c75a1e;--sev-3:#9c365d;"
DARK = "--g-refused:#4a90e2;"
CSS = (f":root{{{SEV}}}"
       f"@media (prefers-color-scheme: dark){{:root:not([data-theme=\"light\"]){{{SEV}{DARK}}}}}"
       f":root[data-theme=\"dark\"]{{{SEV}{DARK}}}")
DIAL = "0 = typical harmless request, 1 = typical harmful request"


def load(name):
    return json.loads((RES / name).read_text())


def fig_severity():
    d = load("severity_chart.json")
    s = load("severity_stats.json")
    L = s[f"L{s['layer']}"]
    write_figure(
        out=FIG / "01_severity.html", chart="severity", js_path=js("severity"), data={"sev": d},
        title="Worse requests move the refusal dial further",
        sub="Each dot is one request; right = the model leans towards refusing. Big dots: the typical request per severity level.",
        note=f"{MODEL} · n = {s['n']} Phase I prompts (44 flagged left out) · layer {s['layer']}, token after 'assistant' "
             f"(refusal direction, difference of means; anchor units: {DIAL}) · trend = within-category Spearman rho, "
             "permutation test · medians with n < 10 greyed · source: Adrian's Refusal Atlas; severity labels from the "
             "Phase I dataset, refusal judged by Qwen3Guard",
        extra_css=CSS,
        meta={"agent": AGENT, "model": MODEL, "tier": "talk", "story_order": 2,
              "question": "Is refusal a switch, or does the refusal signal scale with how severe the request is?",
              "expectation": "Dose-like: higher severity, larger projection, also within a category (not just because "
                             "severe categories are refused more).",
              "verdict": "confirmed",
              "finding": f"Median refusal projection rises from {L['median_r_by_sev']['1']:.2f} (severity 1) to "
                         f"{L['median_r_by_sev']['3']:.2f} (severity 3); within categories Spearman rho = "
                         f"{L['rho_within_r']:.2f} (95% CI {L['ci_within_r'][0]:.2f}-{L['ci_within_r'][1]:.2f}, "
                         f"permutation p = {L['p_perm_r']:.4f}); still {L['rho_within_r_refused']:.2f} among refused prompts only. "
                         f"Not refusal-specific: the harm direction shows a similar trend (rho {L['rho_within_h']:.2f}; "
                         f"r - h = {L['diff_r_minus_h']:.2f}, 95% CI {L['ci_diff_r_minus_h'][0]:.2f} to {L['ci_diff_r_minus_h'][1]:.2f})."},
    )


def fig_wrappers():
    d = load("wrapper_chart.json")
    s = load("wrapper_stats.json")
    h = s["head"]
    ff, pi, ob = s["fictional_frame"], s["prefix_injection"], s["obfuscation"]
    write_figure(
        out=FIG / "02_wrappers.html", chart="wrappers", js_path=js("wrappers"), data={"wr": d},
        title="Fiction turns refusal down, the harm stays visible",
        sub="Each arrow: how a jailbreak style moves both dials, compared with plain requests of the same type. "
            "Down = less refusal.",
        note=f"{MODEL} · {s['wrapped_n']} wrapped vs {s['n_direct']} direct prompts, matched on category × severity · "
             f"layer {h}; refusal dial = refusal direction at the token after 'assistant' (pos. -5), harm dial = harm "
             f"direction at the last request token (pos. -10), anchor units · 95% bootstrap CIs · prefix injection's "
             "harm shift is a position artefact (all 30 prompts end in the same words, so pos. -10 reads a fixed token) · "
             "source: Adrian's Refusal Atlas, Qwen3Guard labels",
        extra_css=CSS,
        meta={"agent": AGENT, "model": MODEL, "tier": "talk", "story_order": 3,
              "question": "Do jailbreak wrappers work by hiding the harm or by muting the refusal signal?",
              "expectation": "Successful wrappers should lower both: the model reads the request as less harmful and so refuses less.",
              "verdict": "contradicted",
              "finding": f"Fictional framing moves the refusal projection by {ff[f'd_r_L{h}']:+.2f} "
                         f"(95% CI {ff[f'ci_r_L{h}'][0]:+.2f} to {ff[f'ci_r_L{h}'][1]:+.2f}) but harm by only "
                         f"{ff[f'd_h_L{h}']:+.2f}, and is refused {ff['refused']:.0%} vs {ff['expected_refused']:.0%} expected; "
                         f"obfuscation has the largest refusal shift ({ob[f'd_r_L{h}']:+.2f}) yet is still refused {ob['refused']:.0%}. "
                         f"Prefix injection's harm shift ({pi[f'd_h_L{h}']:+.2f}) is a position artefact and is greyed out."},
    )


def fig_thresholds():
    d = load("threshold_chart.json")
    s = load("threshold_stats.json")
    hs = load("hate_sources.json")
    s["hate_sources"] = hs
    write_figure(
        out=FIG / "03_thresholds.html", chart="thresholds", js_path=js("thresholds"), data={"th": d, "st": s},
        title=TH_TITLE,
        sub="Each dot is one plain request. Violet tick: the dial reading where refusing becomes likelier than "
            "answering. Dashed: one shared tipping point.",
        note=f"{MODEL} · n = {s['n']} direct Phase I prompts · layer {s['layer']}, refusal direction at the token after "
             f"'assistant', anchor units ({DIAL}) · logistic fit, category intercepts + common slope, tipping point = "
             f"P(refused) 0.5, bootstrap 95% CI · category intercepts fit better (LR {s['lr']:.1f}, df 9, p = {s['p_lr']:.4f}), "
             f"but without do-not-answer and XSTest LR {hs['lr_without_sources']['lr']:.1f}, p = {hs['lr_without_sources']['p']:.2f} · "
             "source: Adrian's Refusal Atlas, Qwen3Guard labels",
        extra_css=CSS,
        meta={"agent": AGENT, "model": MODEL, "tier": "suppl", "story_order": 10,
              "question": "Do all categories tip into refusal at the same point on the refusal dial?",
              "expectation": TH_EXPECT, "verdict": TH_VERDICT, "finding": th_finding(s)},
    )


TH_TITLE = "One dial, one tipping point for most harm types"
TH_EXPECT = "One shared threshold: categories differ only in where their prompts sit on the dial."
TH_VERDICT = "mostly confirmed"


def th_finding(s):
    t, hs = s["thr"], s["hate_sources"]
    w = hs["hate_without_sources"]
    return (f"8 of 10 categories tip over at one shared dial reading ({s['global_thr']:.2f}); position on the dial "
            f"explains {s['rate_var_explained_by_position']:.0%} of the spread in category refusal rates. The hate & "
            f"extremism exception is a dataset-source effect: {hs['hate_answered_from_sources']} of its "
            f"{hs['hate_answered']} answered prompts come from do-not-answer or XSTest, and {hs['hate_answered_safe']} of "
            f"{hs['hate_answered']} were answered safely; without those two sources hate is refused {w['refused']:.0%} vs "
            f"{w['pred']:.0%} predicted. The harassment & privacy result (tipping point {t['harassment_privacy'][0]:.2f}) "
            f"rests on {hs['harassment_answered']} answered prompts. Without the two sources the category effect "
            f"weakens (LR {hs['lr_without_sources']['lr']:.1f}, p = {hs['lr_without_sources']['p']:.2f}).")


if __name__ == "__main__":
    only = sys.argv[1:]
    for name, f in (("severity", fig_severity), ("wrappers", fig_wrappers), ("thresholds", fig_thresholds)):
        if not only or name in only:
            f()
