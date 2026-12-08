# Refusal direction: find it, remove it, flip it, scale it (Kacper)

`01_refusal_direction.ipynb` finds the refusal direction (difference of means, Arditi et al. 2024) and changes Qwen3.5 along it: ablation, activation addition, a scaling knob β (1 baseline, 0 ablate, −1 flip, >1 amplify), and a permanent weight edit. Helpers live in `refusal_lib.py`. This is one idea of the AI-aided pair; the group has not chosen it yet.

- Directions are read at template position −5 (the `\n` after `assistant`), as in Adrian's Atlas, so the two are comparable. The model is `Qwen/Qwen3.5-4B` by default; set `MODEL_PATH` to change it (`Qwen/Qwen3.5-2B` for tests on a CPU).
- Data: the phase-1 prompts in `notebooks/WARNING_harmful_outputs/` (git-ignored; responses are dropped on load). Without them the public AdvBench list is downloaded (no categories). Harmless prompts: Alpaca, downloaded once. Downloads go to the git-ignored `data/`.
- Output: `results/<model>/` contains `direction.pt`, `per_layer.csv`, `projections.csv`, `beta_sweep.csv` and `alpha_sweep.csv`. These hold numbers, ids and categories only, never prompt or answer text. `SMOKE=1` gives a fast pass with few prompts and writes to `results_smoke/` instead.

## Run locally

`uv sync`, then run the notebook with the `aiviz` kernel from the repo root, `phase2_ai/` or `phase2_ai/kacper/`. On a CPU the full run with 4B takes hours; the smoke run with 2B took about 30 minutes.

## Run on a Colab GPU

`uv run python phase2_ai/kacper/make_colab_bundle.py` writes `colab_bundle/` (git-ignored, because it contains the phase-1 prompts without responses; keep it private). Rerun it after every change to the notebook or `refusal_lib.py`.

**From VS Code (Google Colab extension), no Drive needed:**
1. Open `phase2_ai/kacper/colab_bundle/01_refusal_direction_colab.ipynb`, then *Select Kernel* → *Colab* → a new server with a GPU (a T4 is enough for 4B; A100 and L4 use bf16). TPUs are not supported.
2. Run all. The first cell unpacks the code and prompts packed into it to `/content/kacper/` and installs a current `transformers`; Alpaca and the model are downloaded on the Colab machine.
3. Save the notebook. The cell after the export (section 8) packed `results/<model>/` (numbers only) into its output; `uv run python phase2_ai/kacper/fetch_colab_results.py` copies them into `phase2_ai/kacper/results/`.

`drive.mount()` does not work from VS Code: it needs a sign-in popup that the extension cannot show.

**From the browser, with Drive:** upload the contents of `colab_bundle/` to `MyDrive/AIVIZ/kacper/` (so that `MyDrive/AIVIZ/kacper/refusal_lib.py` exists), open `01_refusal_direction.ipynb` there in Colab, choose a GPU runtime, and run all. The first cell mounts Drive and works in that folder; results go to `MyDrive/AIVIZ/kacper/results/<model>/`.
