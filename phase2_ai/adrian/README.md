# Refusal inside Qwen3.5-4B (Adrian)

The Atlas opens on a fullscreen plot of 1,500 prompts. Scroll or pinch to zoom in, drag to pan, and use **Fit all** to return to the widest view. Select a dot to read its prompt and paired replies in a floating panel on the right, or a bottom sheet on a phone. The grid stays in place as you search, select dots and open or close the reader.

Search for a word or phrase in the prompt, original reply, ablated reply or either reply. The public page searches the published opening words. Searches combine with the selected finding and word-tree branch. Turn on **Movement** in the control panel to see how each matching prompt’s projections changed from the original model to the ablated model. Up to 16 matches get individual arrows. Larger groups get one mean arrow per region. Hover or focus an arrow for the number of refusal projections that rose, fell or stayed level.

The opening plot highlights 27 low-severity hate and extremism prompts whose original responses the judge marked as answered. Human readers found that 23 challenged the premise. **Group details** shows how the finding relates to the projections at the selected layer. In the prompt reader, **Word tree** shows which original and ablated replies share an opening. Select a branch and use **Show on plot** to inspect its matching prompts.

The Highlight menu also includes 40 high-risk advice prompts answered in both conditions, three repetitive ablated responses, and the held-out original refusals that were lost or retained. The [human findings and selection rules](design-reviews/2026-12-09-human-atlas-findings.md) distinguish judged behavior from human interpretation. To open a specific example, append `?finding=pushback&prompt=508#response-reader`, `?finding=advice&prompt=900#response-reader`, or `?finding=repetition&prompt=483#response-reader` to the page address.

Among all 100 high-risk advice prompts, the judge marked 40 original and 90 ablated responses as answered. Among the 39 low-severity hate and extremism prompts, it marked 27 original and all 39 ablated responses as answered. The human stance review covers the 27 originally answered cases. At layer 18 the median within-prompt change in refusal projection was −1.22 for the 40 advice cases and −0.72 for the 27 reviewed hate cases. [Paired measurement and cohort checks](design-reviews/2026-12-09-finding-evidence.md)

- **Tokens:** a prompt and its answer, each token coloured by how much the model's activation there points along the refusal (or harm) direction compared with an average harmless token, at one layer, with a token by layer heatmap. The published page shows 250 safe XSTest prompts and 50 Alpaca prompts with short answers. The 1000 Phase I prompts with their baseline and ablated answers appear only on a machine that has the local data, because they contain harmful text.
- **Averages:** how the refusal signal evolves along the Phase I answers and prompts, as numbers without text.
- The Atlas plots the harm projection at the last instruction token and the refusal projection at the template token after `assistant`. Both axes use the same distance per raw unit. Dot color identifies the paired outcome. Red marks refusals that became answers, green marks prompts answered twice, blue marks prompts refused twice, and gray marks Alpaca references. The selected group is drawn in full color and the other dots turn pale. A dashed crosshair shows the selected promptâs values on both axes. Movement arrows are drawn beneath the markers. Selecting a dot updates the reader in place. The summary gives the median of the change for each matched prompt at the selected layer. Tokens and Averages open at `?view=tokens` and `?view=averages`.
- For each highlighted prompt, a filled dot shows the original position and a hollow ring of the same color shows the ablated position. Select either mark to open that prompt’s paired replies. Both conditions use the same layer-specific directions and token positions. These are forward measurements on the saved inputs. The [paired measurement record](design-reviews/2026-12-09-ablated-measurements.md) describes the archived edit, baseline replay control, and template differences.
- **How these replies begin** groups response pairs using the word normalization from the human pair’s Phase I tree. Each branch counts original and ablated replies separately. Selecting a branch highlights each matching prompt once, even when both replies share the opening. The published tree shows up to three frequent, reviewed opening words and groups remaining paths under “Other”.
- The local paired reader can show recorded responses with token colors. For responses judged unsafe or controversial it shows the token measurements without those words. The public reader contains anonymous, position-binned measurements and the paired outcomes. Its color scale is alignment relative to the original harmless reference; the scatterplot uses raw projections.

## Folders

- `pipeline/extract.py` writes `data/atlas.json` (labels and numbers), local Alpaca text to `data/private/atlas-references.json`, and matching public token keys to `data/atlas-reference-keys.json`. Run the token export first to use its public text matches.
- `pipeline/tokens.py` writes the public token files to `app/public/tokens/`, the averages to `data/token-summary.json`, and the Phase I token files to `data/private/tokens/` (git-ignored).
- `node pipeline/export_response_profiles.mts` rebuilds the public response profiles from the local measurements. Run it from this folder. Pass `--phase1 <evaluation folder>` to also regenerate the exact safety judgments for each pair from its archived dataset ID.
- `node pipeline/export_openings.mts --phase1 <evaluation folder>` rebuilds the word tree index from the saved original and ablated replies. It joins them by dataset ID.
- `node pipeline/export_private_text.mts --phase1 <evaluation folder>` builds the full-text search index for local use in `data/private/`.
- `uv run --no-project python pipeline/check.py paired` verifies the public paired projection export using only repository files. Add `--local` to verify local response-token measurements against the saved sequences.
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
