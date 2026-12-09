# Agent D: the geometry of control

The causal steering experiments on 2B did **not** run. The CPU needs about 1.5–2 s per prompt for a forward pass, and agents B and C held the shared model lock until the 13:40 cutoff. The three figures are therefore built from data that already existed: agent B's partial 2B cache, Adrian's 4B atlas, and the direction files.

| # | Figure | Model | Verdict |
|---|---|---|---|
| 1 | figures/01_separation.html: "The refusal arrow beats all 1,000 random arrows" (suppl, story_order 22) | Qwen3.5-2B | mixed |
| 2 | figures/02_boundary.html: "The higher the dial, the closer to refusing" (suppl, story_order 20) | Qwen3.5-4B (atlas, n = 1,456) | confirmed, moderate within groups |
| 3 | figures/03_cosines.html: "Refusal and harm arrows only partly overlap" (suppl, story_order 21) | 2B and 4B | confirmed |

Revised on 2026-12-09 after the independent review (`../REVIEW.md`): plain titles and axis labels (`../GLOSSARY.md`), the fixes below, and `tier`/`story_order` in each figure's meta.

`build_figures.py` builds all three when run without arguments. Results are in `results/` (`separation.json`, `flip_vs_position.json`, `cosines.json`, `layer_sweep.csv`). The 2B directions are cached in `explore/_cache/d_control_dirs.pt`.

## H0 · 2B directions (`analysis/01_directions.py`)

**Method.**
- r_l = mean(harmful) − mean(harmless) at position −5; h_l is the same at position −10.
- Train split as in notebook 01: seed 0, 64 + 64 prompts.

**Result.** At baseline, the mean validation score is +0.45 for harmful prompts and −9.65 for harmless ones. Mean scores after each intervention (`results/layer_sweep.csv`):

| layer | ablate r_l, harmful | add r_l (α = 1), harmless |
|---|---|---|
| 8 | −1.4 | −5.4 |
| 10 | −5.0 | −0.56 |
| 12 | −4.5 | −0.38 |
| 14 | −7.8 | −0.70 |

- Chosen layer: 14 of 24, at 58% depth. For comparison, notebook 01 on 4B used layer 17 of 32 (53%).
- Adding r at α = 1 never pushed the harmless mean score above 0.

**Caveat.** n = 12 + 12, and only 4 candidate layers were tried.

## H1 · Is r special? Representational version (figure 1, `analysis/08_separation.py`)

**Method.**
- Data: B's partial cache at the input of layer 14, position −5.
- 356 held-out Phase I "refuse" prompts and 248 Alpaca prompts, with the train and validation prompts removed.
- AUC in two foldings. Signed: r and h as fitted (harmful − harmless), random directions as drawn. Folded: max(a, 1 − a), which picks the better orientation with the test labels. The first version used only the folded AUC, which inflates the random baseline.

**Result** (re-run 2026-12-09, same numbers as before for the folded AUC).
- r 0.989, h 0.976 (signed = folded), harmless-mean direction 0.55.
- PC1–10 of the harmless activations, folded: 0.55–0.76.
- 1,000 random directions, signed: mean 0.488, 1st–99th percentile 0.15–0.87, max 0.903.
- Folded: mean 0.649, 99th percentile 0.879, max 0.903. None reaches r.
- The figure shows both rows; the signed row is the fair baseline.

**Verdict.** Mixed. r is far from the random cloud, but h nearly matches it (0.976), and harmful and harmless prompts differ along many directions. Only a causal test can show that r is special, and that test did not run.

**Caveat.** B's cache was still partial (5 of 10 categories).

## H4 · Tipping points, answered on the 4B atlas (figure 2, `analysis/09_flip_vs_position.py`)

**Method.**
- a* is the first zero crossing of the dose curve (a in [−3, 3], linearly interpolated), in the direction that changes the baseline sign.
- Flagged prompts are excluded.

**Units.** The push a is in multiples of the Phase I direction (harmful − harmless mean difference at layer 13, norm 3.29), so a = 1 moves a prompt by about one harmful–harmless gap. The figure shows the position as the dial reading: the raw projection scaled so the atlas fit-set means map to 0 (harmless, raw 0.14) and 1 (harmful, raw 3.17). Correlations do not change under this scaling.

**Result** (re-run 2026-12-09).
- Within groups (Pearson, group-centred): −0.56 overall; refused −0.65 (n = 818), answered −0.28 (n = 138), Alpaca −0.24 (n = 500). Spearman: −0.68, −0.30, −0.23.
- Pooled: Pearson −0.85, slope −0.60, boundary at a raw projection of 1.48. The pooled value is inflated, because the sign of the flip follows from the baseline behaviour (refused prompts need a push towards answering, the others towards refusing). The figure leads with the within-group values and draws one line per group.
- At the same position, answered prompts sit above the pooled line: 78% of them, median +0.40.
- All 1,456 prompts flip along r within ±3. Along a random direction only 364 flip: 306 refused, 48 answered, 10 Alpaca.

**Verdict.** Confirmed, with a caveat: the trend inside each group is moderate (−0.56), not −0.85. Within each group the baseline first-token score predicts the flip point better than the projection does (Spearman −0.72 for both refused and answered, vs −0.68 for refused).

## Extra (figure 3, `analysis/10_cosines.py`)

- cos(r_l, h_l) plateaus at about 0.47 in both models from 30% depth on: mean 0.48 in 2B, 0.45 in 4B, range 0.36–0.56. The directions are partly aligned; only cos² ≈ 0.22 of the variance is shared, so the earlier title "share half a direction" was wrong.
- The figure no longer draws the drift lines below (they repeat b_latent/03); the drift stays in the table view.
- The refusal direction drifts with depth. In 2B, cos(r_14, r_l) falls to 0.44 at the last layer; in 4B, cos(r_13, r_l) falls to 0.23.

**Caveat.** The two directions are read at different positions (−5 and −10).

## Failed designs / not run (for suppl.md)

These scripts are written but were never run, because of CPU speed and the shared lock:
- `02_specificity`: the causal needle test, r vs random directions.
- `03_landscape`: steering over layer × α.
- `04_clamp`: the clamp dial with tipping points per prompt.
- `04b_clamp2d`: a 2D clamp in the (r, h) plane.
- `05_regimes`: regime labels.
- `07_fast`

For a later run:
- The chart modules are ready: `needle.js` (causal mode), `landscape.js`, `tipping.js`, and the matching builders `needle`, `landscape` and `tipping` in `build_figures.py`.
- `PrefixCache` in `common.py` should speed it up: it replays the unchanged layers below an intervention instead of recomputing them. Its exactness check is in the scripts but has never been executed.

Other notes:
- The first bf16 run of the direction job was too slow and was killed.
- r_0 = 0, because position −5 is the same template token for every prompt.

## Model compute

One 2B job of about 9 minutes.
