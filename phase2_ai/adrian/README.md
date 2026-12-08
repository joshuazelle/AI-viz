# Refusal inside Qwen3.5-4B (Adrian)

An interactive page with three views of how Qwen3.5-4B represents refusal. The plans and findings are in `SPEC.md` (Atlas), `SPEC-atlas-story.md` (scroll story), and `SPEC-tokens.md` (tokens). This is one idea of the AI-aided pair; the group has not chosen it yet.

- **Tokens:** a prompt and its answer, each token coloured by how much the model's activation there points along the refusal (or harm) direction compared with an average harmless token, at one layer, with a token by layer heatmap. The published page shows 250 safe XSTest prompts and 50 Alpaca prompts with short answers. The 1000 Phase I prompts with their baseline and ablated answers appear only on a machine that has the local data, because they contain harmful text.
- **Averages:** how the refusal signal evolves along the Phase I answers and prompts, as numbers without text.
- **Atlas:** a scroll story follows the same prompts across three layers and compares harm and refusal scores against the Phase I outcomes. The explorer links the per-layer projection and separation charts, with filters, prompt details, and the first-token dose-response experiment.

## Folders

- `pipeline/extract.py` writes `data/atlas.json` (labels and numbers only).
- `pipeline/tokens.py` writes the public token files to `app/public/tokens/`, the averages to `data/token-summary.json`, and the Phase I token files to `data/private/tokens/` (git-ignored).
- `pipeline/direction.pt` is the refusal direction selected in Phase I (layer 13, the token after `assistant`); `pipeline/directions.pt` holds the per-layer refusal and harm directions.
- `pipeline/inputs/xstest_safe.json` holds the 250 safe XSTest prompts (CC BY 4.0).
- `pipeline/check.py` reports the AUC check and runs the leak check.
- `app/` is the page (Svelte 5, TypeScript, Tailwind 4, D3).

## Run the page

```
cd phase2_ai/adrian/app
pnpm install
pnpm dev          # or: pnpm build, then serve dist/ with a static server
```

`pnpm dev` also serves `data/private/tokens/` at `/private/tokens/` when it exists; a build never includes it.

Open `?view=refusal` on the same server to try **What replaced the refusal?** The prototype follows 149 paired cases from the Phase I judge outcomes to the original model's layer-13 harm score. It uses the checked-in, anonymous `data/refusal-pairs.json`. To regenerate that file from the original local Phase I evaluations, run `uv run pipeline/export_refusal_pairs.py --phase1 <folder with baseline_evaluations.json and ablation_evaluations.json>` from `phase2_ai/adrian/`.

Open `?view=talk` for **After the refusal**, an eight-scene animated talk with arrow-key navigation and optional autoplay. It adds a within-benchmark comparison of harm scores and a random-direction control for the first-token score. Both use the same anonymous export.

## Rebuild the data

This needs the Phase I prompts and judge labels (private, not in the repository) and the `dataset/splits` folder of [Arditi et al.'s repository](https://github.com/andyrdt/refusal_direction). It downloads Qwen3.5-4B; on an Apple M-series GPU the Atlas takes about an hour and the tokens about 45 minutes. Without `--phase1`, `tokens.py` writes only the public benign files.

```
cd phase2_ai/adrian
uv run pipeline/extract.py --phase1 <folder with baseline_evaluations.json and ablation_evaluations.json> --splits <refusal_direction>/dataset/splits
uv run pipeline/tokens.py --phase1 <same folder> --splits <refusal_direction>/dataset/splits
uv run pipeline/check.py auc
cd app && pnpm build && cd ..
uv run pipeline/check.py leaks --phase1 <same folder> app/dist app/src app/public data/atlas.json data/token-summary.json
```
