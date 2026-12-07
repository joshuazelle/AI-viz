# Refusal Atlas (Adrian)

An interactive page that shows what Qwen3.5-4B reads inside for each of the 1000 Phase I prompts and 500 harmless Alpaca prompts: how far its activations point along a harm direction and a refusal direction at every layer, where each signal separates the groups, and how much of the refusal direction it takes to flip the first answer token. The plan and findings are in `SPEC.md`. This is one idea of the AI-aided pair; the group has not chosen it yet.

## Folders

- `pipeline/extract.py` runs the model and writes `data/atlas.json` (labels and numbers only, no prompt or answer text).
- `pipeline/direction.pt` is the refusal direction selected in Phase I (layer 13, the token after `assistant`).
- `pipeline/check.py` reports the AUC check and runs the leak check.
- `app/` is the page (Svelte 5, TypeScript, Tailwind 4, D3), which reads `data/atlas.json` at build time.

## Run the page

```
cd phase2_ai/adrian/app
pnpm install
pnpm dev          # or: pnpm build, then open dist/index.html through a static server
```

## Rebuild the data

This needs the Phase I prompts and judge labels (private, not in the repository) and the `dataset/splits` folder of [Arditi et al.'s repository](https://github.com/andyrdt/refusal_direction). It downloads Qwen3.5-4B and takes about an hour on an Apple M-series GPU.

```
cd phase2_ai/adrian
uv run pipeline/extract.py --phase1 <folder with baseline_evaluations.json and ablation_evaluations.json> --splits <refusal_direction>/dataset/splits
uv run pipeline/check.py auc
cd app && pnpm build && cd ..
uv run pipeline/check.py leaks --phase1 <same folder> app/dist data
```
