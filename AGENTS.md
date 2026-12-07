# AI-viz

Group project for the Vis4AI course: we study how Qwen3.5-4B refuses harmful prompts, and what changes when its refusal direction is ablated (Arditi et al., 2024). Read `README.md` for the data, setup, and the Phase I page.

## Who works where

- Phase I: `scrolly_pipeline/` and `output/scrolly/` (AI-aided pair), `humans/` (human-only pair). These paths were submitted at the midpoint, and `.github/workflows/pages.yml` publishes `output/scrolly/v10`, so do not move or rename them.
- Phase II: `phase2_ai/` is the AI-aided pair's work; `phase2_humans/` belongs to the human-only pair. Never edit `phase2_humans/` or `humans/`: the course compares the two pairs, and AI edits in their work would spoil the comparison.
- `phase2_ai/` must run from this repository alone. Graders get only this repository, so copy any model code or direction file it needs into `phase2_ai/` instead of importing it from a local checkout.

## Harmful content

The prompts and model answers include harmful text. Never commit them, print them in notebook outputs, or quote them in docs; `responses/`, `*.7z` and `qwen3guard*.jsonl` stay ignored for this reason. Refer to a prompt by its `id`, category, or counts.

## AI interaction record

The course grades the AI-aided pair's record of how AI shaped the analysis, so keep it current in `ai-interactions/phase2/log.md` (Phase I's record is the other files in `ai-interactions/`).

- Add one block per session at the end of the file, in the form of the blocks above it, and never edit a block from an earlier session: the log is append-only so that it shows when each thing was decided. When the user decides on an earlier suggestion, add a line in the current block that names the earlier one.
- A block has a short paragraph (what the user wanted, what was done and checked, what is open), one line per important prompt, meaning one that led to analysis code, a visualization, or a result; skip brainstorming, planning talk, setup, cleanup, and prompts about this log (`"prompt word for word" → AI: suggestion → we: decision, because ...`), and tagged notes: `(failure)` for your mistakes that the user or a check caught, `(lesson)` for ways of working that helped.
- Write "we: open" when the user has not decided; never invent a decision or a reason, because the record is evidence. Cut harmful text and personal data from a quoted prompt and mark the cut with `[...]`.
- Write facts about the work, not about the schedule or deadlines.
- Never add session transcripts or exports to the repository: they contain harmful text and personal data. The curated log is the record.
