"""Build the final-talk slide deck into one self-contained HTML file.

Run from the repository root:

    .venv/bin/python presentation/build_slides.py        # -> presentation/slides.html

Reuses the story builder in phase2_ai/kacper/story (same data, chart modules, CSS and leak check). The
human pair's figures are taken from their committed notebook outputs (plots only). Keys: → / space next
(steps first), ← back, F fullscreen, T table of the current chart.
"""
from __future__ import annotations

import base64
import datetime as dt
import json
import sys
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, StrictUndefined, select_autoescape
from markupsafe import Markup

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
sys.path.insert(0, str(REPO / "phase2_ai" / "kacper" / "story"))
import build as story  # noqa: E402

OUT = HERE / "slides.html"

# (notebook, cell index, image index within the cell) for the human pair's plots
NOTEBOOK_IMAGES = {
    "joe_bypass": (REPO / "phase2_humans" / "refusal-activations.ipynb", 18, 0),
    "joe_induction": (REPO / "phase2_humans" / "refusal-activations.ipynb", 18, 1),
    "joe_framing": (REPO / "phase2_humans" / "refusal-activations.ipynb", 22, 0),
    "josh_heatmap": (REPO / "phase2_humans" / "visualize_direction.ipynb", 32, 0),
}


# screenshots of a scripted Atlas demo (public mode, no prompt or reply text):
# node presentation/qa/atlas_shots.mjs presentation/qa/atlas_demo_steps.json <dir>, then saved as JPEG in img/
ATLAS_SHOTS = ["atlas_1_original", "atlas_2_ablated", "atlas_3_movement", "atlas_4_reader"]


def file_image(name: str) -> str:
    return "data:image/jpeg;base64," + base64.b64encode((HERE / "img" / f"{name}.jpg").read_bytes()).decode()


def notebook_image(path: Path, cell: int, k: int) -> str:
    nb = json.loads(path.read_text())
    imgs = [o["data"]["image/png"] for o in nb["cells"][cell].get("outputs", []) if "image/png" in o.get("data", {})]
    data = imgs[k]
    data = "".join(data) if isinstance(data, list) else data
    base64.b64decode(data)  # validate
    return "data:image/png;base64," + data.replace("\n", "")


def main() -> int:
    leak_df = story.leak_frame()
    p1 = story.phase1_counts()
    atlas_data, atlas_facts = story.atlas()
    ex_data, ex_meta, ex_facts = story.explore_figures()
    paired_data, paired_facts = story.paired()
    data = {"phase1": p1, "atlas": atlas_data, "paired": paired_data, **ex_data}
    facts = {"p1": p1, "atlas": atlas_facts, "ex": ex_facts, "paired": paired_facts}

    env = Environment(loader=FileSystemLoader(HERE / "src"), autoescape=select_autoescape(["html", "j2"]),
                      undefined=StrictUndefined, trim_blocks=True, lstrip_blocks=True)
    env.filters["pct"] = story._pct
    env.filters["num"] = lambda x: f"{int(x):,}"
    env.filters["f2"] = lambda x: f"{x:.2f}".replace("-", "−")
    env.filters["signed"] = lambda x, d=2: f"{x:+.{d}f}".replace("-", "−")

    css = story._concat("css", story.CSS_FILES) + "\n" + (HERE / "src" / "slides.css").read_text()
    js = (story._concat("js", [f for f in story.JS_FILES if f != "core/scroller.js"]) + "\n" + story._explore_js()
          + "\n" + (HERE / "src" / "slides.js").read_text())
    html = env.get_template("slides.html.j2").render(
        f=facts, m=ex_meta, img={**{k: notebook_image(*v) for k, v in NOTEBOOK_IMAGES.items()}, **{k: file_image(k) for k in ATLAS_SHOTS}},
        built=dt.date.today().isoformat(), css=Markup(css), js=Markup(js), d3=Markup(story.D3.read_text()),
        data_json=story._json_for_script(data),
    )

    if leak_df is not None:
        from scrolly_pipeline.qa.leakcheck import leak_check

        res = leak_check(html, leak_df, vendored=(story.D3.read_text(),))
        if not res["ok"]:
            print(f"LEAK CHECK FAILED: {len(res['hits'])} Phase I texts share an {res['ngram']}-word run. Not written.")
            for h in res["hits"][:20]:
                print("  ", h)
            return 1
        print(f"leak check passed on {res['texts_checked']} Phase I texts")
    OUT.write_text(html)
    print(f"built {OUT.relative_to(REPO)} ({OUT.stat().st_size / 1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
