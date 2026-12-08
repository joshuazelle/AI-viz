# Turning the Dial (Phase II story page)

A scrollytelling page about Qwen3.5-4B's refusal direction. It uses the same
design system as the Phase I page (`output/scrolly/v10`).

## Build

```bash
.venv/bin/python phase2_ai/kacper/story/build.py            # -> story/out/index.html
.venv/bin/python phase2_ai/kacper/story/build.py --fixture  # -> story/out/index.fixture.html (QA only)
```

The output is a single self-contained HTML file with CSS, JS, D3 and data
inlined. Before it writes, the build runs the Phase I leak check
(`scrolly_pipeline/qa/leakcheck.py`) against
`notebooks/WARNING_harmful_outputs/{baseline,ablation}_completions.jsonl`.
If any text on the page shares an 8-word run with a harmful completion, the
build stops and writes nothing. If those files are missing, it prints a
warning and skips the check. Benign token examples that share a run are
dropped. There is one exception, listed in `content.TOKEN_READMIT`
(xstest-151): an example is re-admitted only if every run it shares is in
Adrian's hand-reviewed `phase2_ai/adrian/pipeline/leak-allow.txt`. The final
page check then accepts those runs and no others.

## Inputs

| Data | Path |
|------|------|
| Phase I counts | `output/scrolly/v10/index.html` (its `viz-data`) |
| Refusal Atlas, per-layer projections, dose and flip points | `phase2_ai/adrian/` (flagged prompts are excluded) |
| XSTest token cosines (benign prompts only) | `phase2_ai/adrian/` token files |
| β dial, activation addition, causal layer sweep | `phase2_ai/kacper/results/Qwen3.5-4B/` (notebook 01) |
| Over-refusal demo and replication (Qwen3.5-2B) | numbers and benign texts copied into `content.py`, from the human-only pair's notebook (read only) |

## Notebook 02 sections (optional)

Chapter 6 ("Clamping") is included only when notebook 02 results exist in
`phase2_ai/kacper/results/Qwen3.5-4B/`:

- `clamp_dial.csv`: the clamp dial chart
- `clamp_tipping_points.csv`: tipping points per prompt
- `clamp_one_layer.csv`: clamping one layer at a time
- `phase_grid.csv`: the phase diagram

The chapter appears when `clamp_dial.csv` or `phase_grid.csv` is present.
Each figure turns on separately when its own file is present. If no file is
present, the chapter is left out and the later chapters are renumbered. The
build prints which parts it found.

`--fixture` reads synthetic CSVs from `qa/fixtures/` (made by
`qa/make_fixture.py`) and writes `out/index.fixture.html` with a
"SYNTHETIC TEST DATA" banner. The default build never reads the fixtures.

## QA

```bash
node phase2_ai/kacper/story/qa/shots.mjs                       # default page
node phase2_ai/kacper/story/qa/shots.mjs phase2_ai/kacper/story/out/index.fixture.html
node phase2_ai/kacper/story/qa/shots.mjs --only desktop-light --no-steps
```

The script drives headless Chrome over CDP at 1440×900 and 390×844, in light
and dark mode. It screenshots every step into `qa/shots/` (git-ignored),
uses every slider, button and table view, and checks for console errors and
horizontal overflow. It writes `qa/shots/report.json` and exits with code 1
when it finds a problem.

## Layout

`src/templates/` (Jinja pages and sections), `src/css/` (Phase I tokens plus
`story.css`), `src/js/core/` (Phase I helpers), `src/js/charts/` (one file
per figure), `content.py` (texts and numbers that are not read from data
files).
