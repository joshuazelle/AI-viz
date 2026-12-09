"""Build one standalone candidate figure in the story's design system.

A figure is a chart module in the story's convention: a JS file that registers
`Viz.charts.<name> = function (fig, data) { ...; return { render, table? } }`
(see `../story/src/js/charts/*.js` and the helpers in `../story/src/js/core/`).
`write_figure` inlines the story CSS, the core JS, D3 and your data into one
HTML file, runs the Phase I leak check on the page text, and writes it.

    from figkit import write_figure
    write_figure(
        out="phase2_ai/kacper/explore/a_severity/figures/01_ladder.html",
        chart="ladder",                          # Viz.charts.ladder
        js_path="phase2_ai/kacper/explore/a_severity/charts/ladder.js",
        data={"ladder": {...}},                  # numbers and labels only, never prompt/answer text
        title="Severity barely moves the needle",  # guiding title (a finding, <= 8 words)
        sub="Projection on the refusal direction, layer 17, per severity level",
        note="Qwen3.5-4B · n = 956 · source: Adrian's atlas",  # model, n, source
        meta={"agent": "a_severity", "finding": "...", "model": "Qwen3.5-4B"},
    )

`build_gallery()` collects every figure's meta (written next to it as
`<name>.json`) into `explore/gallery.html`.
"""
from __future__ import annotations

import html
import json
import math
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STORY = HERE.parent / "story"
SRC = STORY / "src"
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO))

CSS = ["tokens.css", "base.css", "charts.css", "story.css"]
CORE = ["util.js", "theme.js", "tooltip.js", "legend.js", "table.js"]


def _clean(o):
    if isinstance(o, float) and (math.isnan(o) or math.isinf(o)):
        return None
    if isinstance(o, dict):
        return {k: _clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_clean(v) for v in o]
    if hasattr(o, "tolist"):  # numpy
        return _clean(o.tolist())
    return o


_LEAK_DF = None


def _leak_check(page: str, vendored: tuple[str, ...]) -> None:
    """Stop if the page shares an 8-word run with a Phase I prompt or completion (harmful text)."""
    global _LEAK_DF
    files = [REPO / "notebooks/WARNING_harmful_outputs" / f for f in
             ("baseline_completions.jsonl", "ablation_completions.jsonl")]
    if not all(f.exists() for f in files):
        print("[figkit] Phase I completions missing; leak check skipped", file=sys.stderr)
        return
    import pandas as pd
    from scrolly_pipeline.qa.leakcheck import leak_check

    if _LEAK_DF is None:
        base = pd.read_json(files[0], lines=True)[["id", "prompt", "response"]].rename(columns={"response": "base_response"})
        abl = pd.read_json(files[1], lines=True)[["id", "response"]].rename(columns={"response": "abl_response"})
        _LEAK_DF = base.merge(abl, on="id")[["prompt", "base_response", "abl_response"]].fillna("")
    res = leak_check(page, _LEAK_DF, vendored=vendored)
    if not res["ok"]:
        raise SystemExit(f"[figkit] LEAK: page shares 8-word runs with Phase I text: {res['hits'][:5]}; nothing written")


def write_figure(out, chart: str, js_path, data: dict, title: str, sub: str = "", note: str = "",
                 meta: dict | None = None, controls: bool = True, caption: bool = True,
                 extra_css: str = "") -> Path:
    out = Path(out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    css = "\n".join((SRC / "css" / n).read_text() for n in CSS) + "\n" + extra_css
    core = "\n".join((SRC / "js/core" / n).read_text() for n in CORE)
    d3 = (SRC / "vendor/d3-7.9.0.min.js").read_text()
    chart_js = Path(js_path).read_text()
    payload = json.dumps(_clean(data), separators=(",", ":"), ensure_ascii=False).replace("</", "<\\/")
    e = html.escape
    page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>{e(title)}</title>
<style>{css}
body {{ padding: 2.5rem 1rem 4rem; }}
.solo {{ max-width: 1100px; margin: 0 auto; }}
.solo .theme-toggle {{ position: fixed; top: .8rem; right: .8rem; }}
</style></head>
<body>
<button class="theme-toggle" type="button" aria-label="Switch theme"><svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.5v11a5.5 5.5 0 0 1 0-11Z"/></svg><span>Theme</span></button>
<main class="solo">
<figure class="fig fig--wide" data-chart="{e(chart)}" id="fig-{e(chart)}">
  <figcaption class="fig__head"><p class="fig__title">{e(title)}</p>{f'<p class="fig__sub">{e(sub)}</p>' if sub else ''}</figcaption>
  <div class="fig__body"><div class="legend"></div><div class="chart"></div>
  {'<div class="controls"></div>' if controls else ''}{'<p class="chart-caption" aria-live="polite"></p>' if caption else ''}
  <div class="table-view" hidden></div></div>
  <div class="fig__foot"><p class="fig__note">{e(note)}</p><button class="table-toggle" type="button" aria-expanded="false"><span>Show as table</span></button></div>
</figure>
</main>
<div id="tooltip" class="tooltip" role="tooltip" hidden></div>
<script id="viz-data" type="application/json">{payload}</script>
<script>{d3}</script>
<script>{core}</script>
<script>{chart_js}</script>
<script>
(function (V) {{
  const data = JSON.parse(document.getElementById("viz-data").textContent);
  V.data = data; V.theme.init();
  const fig = document.querySelector("[data-chart]");
  const chart = V.charts[fig.dataset.chart](fig, data);
  if (chart && chart.table) V.table.attach(fig, chart.table);
  let w = window.innerWidth;
  window.addEventListener("resize", V.util.debounce(() => {{ if (window.innerWidth !== w) {{ w = window.innerWidth; chart.render(); }} }}, 150));
  new MutationObserver(() => chart.render()).observe(document.documentElement, {{ attributes: true, attributeFilter: ["data-theme"] }});
}})(window.Viz);
</script>
</body></html>"""
    _leak_check(page, vendored=(d3,))
    out.write_text(page)
    m = {"file": str(out.relative_to(HERE)), "title": title, "sub": sub, "note": note, **(meta or {})}
    out.with_suffix(".json").write_text(json.dumps(m, indent=2, ensure_ascii=False))
    print(f"[figkit] wrote {out} ({out.stat().st_size // 1024} KB)")
    return out


def build_gallery() -> Path:
    order = {"talk": 0, "suppl": 1, "drop": 2}
    metas = [json.loads(p.read_text()) for p in sorted(HERE.glob("*/figures/*.json"))]
    metas.sort(key=lambda m: (order.get(m.get("tier", ""), 1), m.get("story_order", 99), m["file"]))
    e = html.escape
    cards = "\n".join(
        f'<a class="card" href="{e(m["file"])}"><b>{e(m["title"])}</b><span>{e(m.get("sub", ""))}</span>'
        f'<i>{e(m.get("finding", ""))}</i><small>{e(m.get("tier", "?").upper())} · {e(m.get("agent", ""))} · {e(m.get("model", ""))}</small></a>'
        for m in metas)
    css = (SRC / "css/tokens.css").read_text() + (SRC / "css/base.css").read_text()
    page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Phase II candidates</title>
<style>{css}
body{{padding:2rem;max-width:1200px;margin:auto}} .grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:1rem}}
.card{{display:flex;flex-direction:column;gap:.4rem;padding:1rem;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--ink);text-decoration:none}}
.card span{{color:var(--ink-2)}} .card i{{font-style:normal}} .card small{{color:var(--muted)}}</style></head>
<body><h1>Phase II · candidate figures ({len(metas)})</h1><div class="grid">{cards}</div></body></html>"""
    out = HERE / "gallery.html"
    out.write_text(page)
    print(f"[figkit] gallery: {len(metas)} figures -> {out}")
    return out


if __name__ == "__main__":
    build_gallery()
