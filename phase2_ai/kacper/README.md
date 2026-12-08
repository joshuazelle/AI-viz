# Refusal direction: find it, remove it, flip it, scale it, clamp it (Kacper)

- `01_refusal_direction.ipynb` finds the refusal direction (difference of means, Arditi et al. 2024) and changes Qwen3.5 along it: ablation, activation addition, a scaling knob β (1 baseline, 0 ablate, −1 flip, >1 amplify), and a permanent weight edit.
- `02_steering_phase_diagram.ipynb` reads 01's direction and adds a better dial, the clamp t: it sets the coordinate along the direction to a value between the harmless (t = 0) and harmful (t = 1) means, so the stream stays in its normal range. It then maps, per layer and strength, whether answers stay answers, hedge, refuse or break, for the clamp and for addition.

Helpers live in `refusal_lib.py`. This is one idea of the AI-aided pair; the group has not chosen it yet.

- Directions are read at template position −5 (the `\n` after `assistant`), as in Adrian's Atlas, so the two are comparable. The model is `Qwen/Qwen3.5-4B` by default; set `MODEL_PATH` to change it (`Qwen/Qwen3.5-2B` for tests on a CPU).
- Data: the phase-1 prompts in `notebooks/WARNING_harmful_outputs/` (git-ignored; responses are dropped on load). Without them the public AdvBench list is downloaded (no categories). Harmless prompts: Alpaca, downloaded once. Downloads go to the git-ignored `data/`.
- Output: `results/<model>/` contains `direction.pt`, `per_layer.csv`, `projections.csv`, `beta_sweep.csv` and `alpha_sweep.csv`. These hold numbers, ids and categories only, never prompt or answer text. `SMOKE=1` gives a fast pass with few prompts and writes to `results_smoke/` instead.

## Run locally

`uv sync`, then run the notebook with the `aiviz` kernel from the repo root, `phase2_ai/` or `phase2_ai/kacper/`. On a CPU the full run with 4B takes hours; the smoke run with 2B took about 30 minutes.

## Run on a Colab GPU (from VS Code)

1. `uv run python phase2_ai/kacper/make_colab_bundle.py` writes `colab_bundle/` (git-ignored): `refusal_lib.py` and `data/` with the phase-1 prompts (responses dropped; harmful text, keep it private) and Alpaca.
2. Upload its contents to Google Drive so that `MyDrive/AIVIZ/kacper/refusal_lib.py` exists. After every change to `refusal_lib.py`, upload that file again.
3. Open the notebook from the repository in VS Code, *Select Kernel* → *Colab* → a new server with a GPU (a T4 is enough for 4B; A100 and L4 use bf16; TPUs are not supported). Run all. The first code cell mounts Drive (it asks for permission), installs a current `transformers`, and works in the Drive folder; it does nothing outside Colab. The model is downloaded from Hugging Face on the runtime.
4. Results go to `MyDrive/AIVIZ/kacper/results/<model>/`. Download that folder into `phase2_ai/kacper/results/`. Run 01 before 02: 02 reads 01's `direction.pt` from there.

`runs/` (git-ignored) keeps notebooks saved with the outputs of a run; they hold ids, numbers and harmless text only.
