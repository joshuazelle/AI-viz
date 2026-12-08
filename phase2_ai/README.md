# Phase II, AI-aided pair

Code, data, and visualizations of the AI-aided pair for Phase II. The interaction record for this work is `../ai-interactions/phase2/log.md`.

Each of us works in a subfolder (`adrian/`, ...) until the pair agrees on a common direction.

## `01_refusal_direction.ipynb`

Finds the refusal direction (difference of means, Arditi et al. 2024) and changes the model along it: ablation, activation addition, a scaling knob β (1 baseline, 0 ablate, −1 flip, >1 amplify), and a permanent weight edit. Helpers live in `refusal_lib.py`.

- Run: `uv sync`, then run the notebook from the repo root or from `phase2_ai/`. `SMOKE=1` gives a fast pass with few prompts. `MODEL_PATH` picks the model (default `Qwen/Qwen3.5-2B`).
- Data: the phase-1 prompts in `notebooks/WARNING_harmful_outputs/` if present. Otherwise the public AdvBench list is downloaded (no categories). Harmless prompts: Alpaca, downloaded once. Both downloads go to the git-ignored `data/`.
- Output: `results/<model>/` contains `direction.pt`, `per_layer.csv`, `projections.csv`, `beta_sweep.csv` and `alpha_sweep.csv`. These hold numbers, ids and categories only, never prompt or answer text.
