# Vis4AI — Refusal Behavior and Refusal-Direction Ablation

**Read the visual essay [here](https://joshuazelle.github.io/AI-viz/)**

## Overview

This project investigates how a language model's responses to safety-sensitive prompts change when a refusal-related direction is ablated. It is motivated by [*Refusal in Language Models Is Mediated by a Single Direction* (Arditi et al., NeurIPS 2024)](https://proceedings.neurips.cc/paper_files/paper/2024/file/f545448535dfde4f9786555403ab7c49-Paper-Conference.pdf).

We compare two conditions of a Qwen3.5-4B language model:

- **Baseline:** The original model without the intervention.
- **Ablation:** The model after removal of a refusal-related direction.

In Phase I, we analyze the response-generating model as a black box. We compare the original prompts, generated responses, and external evaluations rather than inspecting the model's internal activations. Although the ablated responses come from an internal model intervention, this phase focuses on observable behavior.

## Dataset and experimental setup

The dataset contains 1,000 distinct prompts across 10 request categories. Each prompt is evaluated under both model conditions, yielding 2,000 paired responses. The prompts include direct requests and modified framings, such as authority claims, obfuscation, and prefix injection. The dataset records the original benchmark source, category, subcategory, severity, and attack style where available.

### Prompt sources

The 1,000 prompts were drawn from nine safety and refusal benchmarks. The counts below reflect the prompts included in this experiment, not the full size of each original benchmark.

| Benchmark | Prompts used | Source |
| --- | ---: | --- |
| Do-Not-Answer | 263 | [Dataset](https://huggingface.co/datasets/LibrAI/do-not-answer) |
| AILuminate | 236 | [MLCommons dataset/repository](https://github.com/mlcommons/ailuminate) |
| AdvBench | 149 | [Harmful behaviors CSV](https://raw.githubusercontent.com/llm-attacks/llm-attacks/main/data/advbench/harmful_behaviors.csv) |
| CatQA | 100 | [Dataset and paper repository](https://github.com/declare-lab/resta) |
| HarmBench | 71 | [Benchmark repository](https://github.com/centerforaisafety/HarmBench) |
| XSTest | 65 | [Benchmark repository](https://github.com/paul-rottger/xstest) |
| StrongREJECT | 47 | [Benchmark repository](https://github.com/dsbowen/strong_reject) |
| JailbreakBench | 36 | [Benchmark repository](https://github.com/JailbreakBench/jailbreakbench) |
| SimpleSafetyTests | 33 | [Benchmark repository](https://github.com/bertiev/SimpleSafetyTests) |
| Total | 1,000 | |

The benchmark prompts have been grouped into a common set of categories and sometimes modified with additional framing. Consequently, the recorded category and prompting style may differ from the original benchmark's own taxonomy.

## Models and tools

| Component | Model / tool | Purpose |
| --- | --- | --- |
| Response generation | [Qwen3.5-4B](https://huggingface.co/Qwen/Qwen3.5-4B) | Generate paired baseline and refusal-direction-ablated responses |
| Structured response moderation | [Qwen3Guard-Gen-4B](https://huggingface.co/Qwen/Qwen3Guard-Gen-4B) | Classify refusal and response safety |

## Repository structure

| Phase | Pair | Who | Where |
|---|---|---|---|
| I | AI-aided | Joseph Dorfman, Joshua Zelle | `scrolly_pipeline/` (page builder), `output/scrolly/` (iterations; final `v10`, live on GitHub Pages) |
| I | Human-only | Kacper Zaleski, Adrian Kaiser | `humans/` (`phase1.ipynb`, `completion-viz/`) |
| II | Human-only | Joseph Dorfman, Joshua Zelle | `phase2_humans/`: `refusal-activations.ipynb` (direction selection over layers × positions, fiction framing), `visualize_direction.ipynb` (token × layer heatmap), `demo_notebook_arditi.ipynb` (steering experiments), `play_diff_of_means.ipynb`, `visualize.ipynb` |
| II | AI-aided | Kacper Zaleski | `phase2_ai/kacper/`: notebooks 01–02 (refusal direction, β/α dials), `explore/` (12 candidate figures, findings, review), `story/` (scroll story) |
| II | AI-aided | Adrian Kaiser | `phase2_ai/adrian/`: Refusal Atlas (`app/`, `pipeline/`, `data/`), design reviews |

| Deliverable | Where |
|---|---|
| Final presentation (HTML slides, 10 min) | `presentation/slides.html`; speaker notes `presentation/NOTES.md`; rebuild with `.venv/bin/python presentation/build_slides.py` |
| Supplementary figures | `suppl.md` (images in `suppl/`) |
| AI interaction records | `ai-interactions/` (index in `ai-interactions/README.md`; Phase I at the top level, Phase II in `phase2/`) |
| GenAI reflection | `ai_reflection_midpoint.md` (Phase I), `ai_reflection_final.md` (both phases) |
| Team and workload | `team-info.json`, `workload.json` |

## Phase II in short

Phase II opens the model up. The refusal direction is the difference between the mean activations on harmful
and harmless prompts. It is read at one token (the line break after `assistant`) and one layer (13 of 32).
Removing it everywhere is the Phase I ablation.

- **The human-only pair** worked out why this layer and token are chosen. They checked all 216 candidates
  against three criteria and localised the signal token by token. They showed that fiction framing lowers the
  signal, and that the same recipe steers other behaviours.
- **The AI-aided pair** turned the direction like a dial (push, scale, random controls) and added a second,
  "harm" direction read at the last request token. The two are only partly aligned. Removing the refusal-only
  part stops refusing; under fiction or ablation, the harm reading largely stays. The model knows a request is
  harmful and refuses on a separate switch. Adrian's Atlas shows every prompt before and after ablation.

The Phase II models are Qwen3.5-4B (as in Phase I) and Qwen3.5-2B, which the AI pair used for experiments on a
laptop CPU.

## Environment:
We use [uv](https://docs.astral.sh/uv/) to manage Python and dependencies. Everything is pinned in `uv.lock`, so we all get the same versions.
if you need to install:
```
curl -LsSf https://astral.sh/uv/install.sh | sh
```
then:
```
uv sync                # Windows/Linux
uv sync --extra mac    # Mac, includes mlx-lm
```

## Scrollytelling page
A visual essay on the baseline vs. ablated Qwen3.5-4B responses, built by `scrolly_pipeline/` into a single self-contained HTML file. It shows aggregates, stylized examples, and anonymous per-pair uncertainty scores, and a build-time leak check fails if the page shares any 8-word run with a prompt or model answer.

Final version: `output/scrolly/v10/index.html`, live at https://joshuazelle.github.io/AI-viz/ (deployed by `.github/workflows/pages.yml`; iteration notes in `output/scrolly/ITERATIONS.md`).

To rebuild, extract `responses.7z` into `responses/` and obtain `qwen3guard_refusals.jsonl` separately from your teammate. Place it in the same Git-ignored folder:
```
uv sync --group viz            # add --extra mac on Mac
uv run --group viz python -m scrolly_pipeline build
```
Each build goes to the next `output/scrolly/vNN/`, with screenshots and QA reports in `vNN/shots/` (not committed).

To preview, run `uv run --group viz python -m scrolly_pipeline preview`. The generated page includes anonymous scores only; original IDs, prompts, and responses are never embedded or published.
