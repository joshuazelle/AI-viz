# Turning the Dial (Phase II story page)

A short scrollytelling page about the refusal direction of Qwen3.5 (4B, plus 2B for chapter 3). Its message:
the model knows what is harmful, and refusing is a separate switch. It uses the same design system as the
Phase I page (`output/scrolly/v10`).

## Build

```bash
.venv/bin/python phase2_ai/kacper/story/build.py   # -> story/out/index.html
```

The output is a single self-contained HTML file with CSS, JS, D3 and data inlined. Before it writes, the build
runs the Phase I leak check (`scrolly_pipeline/qa/leakcheck.py`) against
`notebooks/WARNING_harmful_outputs/{baseline,ablation}_completions.jsonl`. If any text on the page shares an
8-word run with a Phase I prompt or answer, the build stops and writes nothing. If those files are missing,
it prints a warning and skips the check.

## Structure

| # | Section (template) | Figures (`data-chart`) |
|---|--------------------|------------------------|
| 0 | Hero: one-line hook (`00_hero`) | `flow` |
| 1 | Where Phase I ended: counts and the dial sketch (`01_recap`) | `explainer` (scrolly) |
| 2 | Turning the dial, notebook 01 on 4B (`02_notebook01`) | `sweep`, `dose` (scrolly), `beta` (scrolly), `dialtext` |
| 3 | Inside the dial (`03_inside`) | 3.1 `catcos`, 3.2 `severity`, 3.3 `wrappers`, 3.4 `bridge` (toggle: `cosines` "Overlap" / `rotation` "Turning"), 3.5 `decouple` |
| 4–5 | Takeaway, notes, sources (`04_notes`) | none |

A scroll step can name the chart state it shows with `data-step="<index>"` (see `main.js`), so a section can
use a subset of a chart's steps (chapter 2 uses steps 0, 2, 3, 5 of `dose` and 0, 1, 2, 4 of `beta`).

Not on the page any more, but kept in the repo: the sections `02_layers`, `03_tokens`, `04_dial`, `05_wrong`,
`06_clamp`, `07_notes`, the chart modules `layers`, `tokens`, `overrefusal`, `clamp`, `phase`, and the builder
functions `token_examples` and `notebook02` in `build.py` (no longer called). `qa/fixtures/` and
`qa/make_fixture.py` belonged to the notebook-02 chapter and are unused.

## Inputs

| Data | Path |
|------|------|
| Phase I counts | `output/scrolly/v10/index.html` (its `viz-data`) |
| Opening animation, layer read-out, dose and flip points | `phase2_ai/adrian/data/atlas.json` (flagged prompts are excluded) |
| Layer sweep and β dial | `phase2_ai/kacper/results/Qwen3.5-4B/` (notebook 01: `per_layer.csv`, `beta_sweep.csv`, `alpha_sweep.csv`, `projections.csv`) |
| β dial answers (benign) | `content.DIAL_TEXTS`, copied from notebook 01's output |
| Chapter 3 data | the explore builders' data functions, which read the numbers-only `results/` files: `a_severity` (`load("severity_chart.json")`, `load("wrapper_chart.json")`), `b_latent` (`catcos_data()`, `rot_data()`), `c_knowing` (`decouple_data()`), `d_control` (`cosines_data()`) |
| Chapter 3 titles, subtitles, notes | the figure metas `phase2_ai/kacper/explore/*/figures/*.json` (title = the finding) |
| Chapter 3 chart modules | used as they are from `phase2_ai/kacper/explore/*/charts/*.js` (list in `build.EXPLORE_JS`) |

The explore builders are imported with `importlib` under unique names (all four files are called
`build_figures.py`). Their tooltip shims are not needed on this page because `#tooltip` exists before the
scripts run; `a_severity/charts/_shared.js` is still included for its play button and arrow markers
(`V.agentA`). The severity ramp (`--sev-*`), the dark-mode refused blue and the `.play` button style come
from the explore pages and live in `story.css`. If you rerun an explore builder after changing its
results, rebuild this page too.

## QA

```bash
node phase2_ai/kacper/story/qa/shots.mjs                       # all four configs
node phase2_ai/kacper/story/qa/shots.mjs --only desktop-light --no-steps
```

The script drives headless Chrome over CDP at 1440×900 and 390×844, in light and dark mode. It screenshots
every step and every figure into `qa/shots/` (git-ignored), uses every slider, button and table view, and
checks for console errors and horizontal overflow. It writes `qa/shots/report.json` and exits with code 1
when it finds a problem.

## Layout

`src/templates/` (Jinja page and sections), `src/css/` (Phase I tokens plus `story.css`), `src/js/core/`
(Phase I helpers), `src/js/charts/` (one file per figure; `bridge.js` hosts the two-view figure in 3.4),
`content.py` (benign texts that are not read from data files).
