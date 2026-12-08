# Refusal direction: find it, remove it, flip it, scale it (Kacper)

`01_refusal_direction.ipynb` finds the refusal direction (difference of means, Arditi et al. 2024) and changes Qwen3.5 along it: ablation, activation addition, a scaling knob β (1 baseline, 0 ablate, −1 flip, >1 amplify), and a permanent weight edit. Helpers live in `refusal_lib.py`. This is one idea of the AI-aided pair; the group has not chosen it yet.

- Directions are read at template position −5 (the `\n` after `assistant`), as in Adrian's Atlas, so the two are comparable. The model is `Qwen/Qwen3.5-4B` by default; set `MODEL_PATH` to change it (`Qwen/Qwen3.5-2B` for tests on a CPU).
- Data: the phase-1 prompts in `notebooks/WARNING_harmful_outputs/` (git-ignored; responses are dropped on load). Without them the public AdvBench list is downloaded (no categories). Harmless prompts: Alpaca, downloaded once. Downloads go to the git-ignored `data/`.
- Output: `results/<model>/` contains `direction.pt`, `per_layer.csv`, `projections.csv`, `beta_sweep.csv` and `alpha_sweep.csv`. These hold numbers, ids and categories only, never prompt or answer text. `SMOKE=1` gives a fast pass with few prompts and writes to `results_smoke/` instead.

## Run locally

`uv sync`, then run the notebook with the `aiviz` kernel from the repo root, `phase2_ai/` or `phase2_ai/kacper/`. On a CPU the full run with 4B takes hours; the smoke run with 2B took about 30 minutes.

## Run on a Colab GPU

1. Build the upload folder: `uv run python phase2_ai/kacper/make_colab_bundle.py`. It writes `colab_bundle/` (git-ignored) with the code, the phase-1 prompts without responses, and Alpaca (about 23 MB). The prompts are harmful text: keep the folder in your own Drive and do not share it.
2. Upload the folder's contents to Google Drive so they end up in `MyDrive/AIVIZ/kacper/` (that is, `MyDrive/AIVIZ/kacper/refusal_lib.py`). Another place works too: change `AIVIZ_DIR` in the notebook's first code cell.
3. Connect a GPU runtime. Either
   - in VS Code with the Google Colab extension: open `phase2_ai/kacper/01_refusal_direction.ipynb` here, *Select Kernel* → *Colab* → new server with a GPU, or
   - in the browser: open `MyDrive/AIVIZ/kacper/01_refusal_direction.ipynb` in Colab, *Runtime* → *Change runtime type* → GPU.

   A T4 is enough for 4B (fp16); A100 and L4 use bf16. TPUs are not supported (the hooks need PyTorch on CUDA, CPU or MPS).
4. Run all. The first code cell mounts Drive (it asks for permission), installs a current `transformers`, and changes into the folder; it does nothing outside Colab. The model is downloaded from Hugging Face on the runtime.
5. Results are written to `MyDrive/AIVIZ/kacper/results/<model>/`. Download that folder into `phase2_ai/kacper/results/` to commit it.

Changes to `refusal_lib.py` reach Colab only after you rebuild and re-upload the folder (or replace the one file on Drive). When you run from VS Code, the notebook itself is the local file, so no re-upload is needed for notebook changes.
