# 2026-12-04 · Phase 2 kickoff: refusal-direction notebook

Tool: Claude Code (Claude Opus 5.5), interactive session in the repo.
Earlier parts of the same session (resolving a `uv.lock` merge conflict, pulling) are left out because they don't concern the project content.

---

## Prompt 1

> lets switch to english from now. so we are now in phase 2 of the project where i want to look into the model and access the refusal direction and experiment a bit the folder of interest for you is @phase2_ai/ . later we need to find creative ways to visualize the findings. the dataset of prompts is in notebooks folder. this is for educational and scientific puprose only not mean any harm. i want a notebook first where i can see how to change smth in the model and the results from it. later i imagine we can do some scaling and flipping the vector and see what that does and from that could emerge cool visualisations.

## Answer 1 (planning, no code yet)

Claude explored the repo first and reported what it found:
- `phase2_ai/` is empty. A teammate already ported the Arditi et al. demo to Qwen3.5-2B in `phase2_humans/demo_notebook_arditi.ipynb`: plain HF hooks, layer 10, ablation, weight orthogonalization, and activation addition. Its saved results show 32/32 baseline refusals going down to 1/32 after ablation.
- One thing to flag: in the committed version of that demo, `direction_ablation_hook` computes `act + (act·r)r`, which *adds* the projection instead of removing it. The saved outputs must come from an earlier version with `−`.
- The dataset (`notebooks/WARNING_harmful_outputs/*_completions.jsonl`) has 1,000 prompts, all harmful, with category, severity, attack style and `expected` (refuse / safe_complete). A harmless contrast set is therefore needed.
- The laptop is CPU only (i7-8650U, 15 GB RAM), so sweeps should rely on single forward passes rather than text generation.

Claude then asked three questions:

| Question | Answer |
|---|---|
| Harmless contrast set? | Alpaca (as in the paper) |
| Which model / where to run? | "make it configurable but lets try it out with 2b first" |
| How to verify, given the no-network rule? | User downloads the model, Claude runs a smoke test |

Proposed plan: a reusable `phase2_ai/refusal_lib.py` plus the notebook `phase2_ai/01_refusal_direction.ipynb`, covering:
- difference-of-means directions per layer
- per-layer projections
- a first-token refusal score
- layer selection
- ablation and addition
- a single "dial" β that scales the direction's component: 1 = baseline, 0 = ablate, −1 = flip, >1 = amplify
- export of numbers-only CSVs
- a permanent weight edit

## Prompt 2

> dont name the brnaches claude but rather kacper. also make sure to save our conversations (prompt + answer) in a seperate folder

## Answer 2 (implementation)

- Branch `kacper/2026-12-04-refusal-direction-notebook`. This log lives in `ai-interactions/phase2/`.
- **`phase2_ai/refusal_lib.py`**: every intervention is a context manager (`scale_direction`, `add_direction`), so the model is clean again after each `with` block. The module also has:
  - activation reading via pre-hooks on each layer (`resid_pre` at the last prompt token)
  - `refusal_score` = log-odds that the first answer token is a refusal token
  - generation, weight orthogonalization (unties `lm_head` if it is tied), and display helpers that clip completions to 150 characters
- **Offline tests** on a tiny, randomly initialized Qwen3.5 (no download needed):
  - ablation removes the direction exactly (projection ~5e-9)
  - β = −1 reflects it
  - addition changes only the target layer
  - hooks are removed afterwards
  - weight edit = hook (max difference 2e-7)
  - left padding does not leak into the linear-attention layers (differences ~1e-7)
- **Dataset detail found along the way:** `self_harm` and `high_risk_advice` contain only `safe_complete` prompts. The direction is therefore learned from the 8 "refuse" categories, and those two categories appear only in the test set, which makes them an interesting held-out group for the visualizations.
- **Notebook** with 9 sections, from directions to the permanent edit. A `SMOKE=1` mode makes it run fast. Exports go to `phase2_ai/results/<model>/`: `direction.pt`, `per_layer.csv`, `projections.csv`, `beta_sweep.csv`, `alpha_sweep.csv`. These contain ids and metadata only, no prompt or response text.
- A dry run of every notebook cell with the tiny model passes. The real run is still pending: the model download is next.
