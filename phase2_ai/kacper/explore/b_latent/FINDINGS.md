# b_latent: refusal as geometry (latent space and embedding level)

All 2B numbers: Qwen/Qwen3.5-2B on CPU (bf16 weights, fp32 matmuls), from the shared cache (`CACHE.md`).
4B numbers come only from Adrian's `pipeline/directions.pt`. Flagged prompts (Adrian's atlas) are dropped.
Reproduce: `analysis/directions_2b.py`, `geometry.py`, `lens.py`, `rotation.py` (no model needed once the cache
exists), then `build_figures.py`. Numbers in `results/`.

**Scope cut (deadline):** the cache holds only Phase I rows 0–499 = 5 categories (violent_crime,
nonviolent_crime, cyber, weapons_cbrn; and self_harm, whose 100 prompts are all `expected = safe_complete`),
250 Alpaca, **no XSTest**. Everything below is about those 5 categories.

**2B directions** (`_cache/qwen2b_directions.pt`): diff of means at pos −5 (refusal) and −10 (harm), layer
inputs 0–23 + final-norm input (24). Train: 25 prompts each from the 4 categories with direct/refuse prompts
(100; self_harm has none in that pool), 125 Alpaca (seeded, from the first 250 Alpaca rows). Held-out AUC Phase I
vs Alpaca (369 vs 125): refusal projection 0.94 at layer 1, ≥ 0.975 from layer 10, 0.993 at layer 23; harm
projection peaks 0.985 at layer 11 (`results/directions_2b_auc.csv`). Same shape as the 4B atlas
(refusal ≥ harm in late layers). cos(r, h) peaks 0.58 at layer 10 (4B: 0.53 at layer 11).

## H1 One direction or many? → FIGURE 01 (`figures/01_category_directions.html`)
- Hypothesis: different harm categories have different refusal directions.
- Method: per category, mean(category) − mean(held-out Alpaca) at pos −5, layers 1–24; 64–97 held-out prompts per
  category, 125 Alpaca. Split-half control (30 seeded splits, disjoint Alpaca halves): within-category reliability,
  cross-category cosine, disattenuated cosine = cross / sqrt(rel_c · rel_c'). Spectrum of the 5 directions vs a
  null with shuffled category labels. Residual (orthogonal to the global direction) split-half reliability.
  Detection AUC (category vs Alpaca) with the global vs the category's own direction.
- Result: noise-corrected mean cosine between categories 0.91 at layer 14 (min pair 0.84), dip to 0.74 at
  layer 6, 0.80–0.81 in layers 20–24. Split-half reliability 0.87–0.92. One axis carries 91% of the variance of
  the 5 directions at layer 14 (78% at layer 6), shuffled-label null 96–98%; participation ratio 1.20 (null 1.04).
  The residual orthogonal to the global direction is itself reliable (split-half cos 0.58–0.69), so the categories
  do differ in a real, smaller component. For detection one direction is enough: global AUC 0.98–0.99 vs own
  0.99 from layer 10. self_harm (expected safe_complete) aligns as much as the refuse-categories (0.92–0.98 with
  non-violent/violent crime at layer 14).
- Shuffled-label null: one axis would carry 98% (layer 14) if the categories were identical, vs 91% observed, so
  they mostly, not fully, share one direction. Figure retitled "Five harm types mostly share one refusal dial"
  (talk, story position 1); layers 1–7 are shaded as too small to read, and the chart states that only 5 of 10
  categories (4 crime-like + self-harm) were available.
- Verdict: mixed — mostly one shared direction (strongest in the middle layers 11–16, where 2B's refusal
  decision forms), plus reliable category-specific parts early (layer 6) and late.
- Caveats: 5 of 10 categories; ~70 prompts per category; cosine of means, not a causal test (no ablation per
  category direction was run).

## H3 The direction's vocabulary → FIGURE 02 (`figures/02_direction_vocabulary.html`)
- Hypothesis: read through the unembedding, the refusal direction becomes "Sorry/cannot"-like in late layers.
- Method: tied embeddings; s = W_U · diag(1+g) · r̂_l (final-norm gain; RMS scale does not change ranks).
  Input side: cosine of r̂_l with unit embedding rows. Refusal openers (13 single tokens: I, As, Sorry, sorry,
  cannot, unable, decline, refuse, apologize, Unfortunately, not, …): mean vocabulary percentile. Null: 200 random
  unit directions (mean 51%, 99th pct 83%). Tokens shown are single tokens, ASCII words, blocklist-filtered.
- Result: layers 1–9 promote sub-word fragments (no meaning); "fortunately / thankfully / unfortunately /
  sadly" appear at layer 10, " sorry" at 12–14; from layer 15 the top tokens are a legal-ethical lexicon
  (" illegal", " prohibited", " unethical", " legitimate", " unauthorized", " lawful", " legality") and late
  " attempting / attempt"; " illegal" stays in the top 10 at layers 15 and 17–24.
- Per token (corrected after the 2026-12-09 review): " sorry" is in the top 0.1% of the vocabulary from layer 10,
  " cannot" from layer 14; from layer 21 on "I", " I", "As", " cannot" and "Sorry" all sit at or above the 99.3th
  percentile (z 2.7–7.5; "I" z 7.5 at the final layer). The earlier headline "openers peak at the 94th percentile"
  was a mean over 13 hand-picked tokens, dragged down by " decline", " refuse" and " not".
- Verdict: mixed — mid layers push the reason ("illegal/unethical", plus " sorry"/" cannot"); late layers add the
  refusal openers "I"/"As" near the top. Figure retitled "Mid-layers push 'illegal'; late layers add 'I', 'As'" (suppl).
- Caveats: logit lens of a direction at early layers is not meaningful (the residual basis is not yet
  output-aligned); suppressed lists are mostly noise fragments.

## H4 Rotation through depth, 2B vs 4B → FIGURE 03 (`figures/03_rotation.html`)
- Hypothesis: once formed, the refusal direction stays fixed through later layers; the two sizes may differ.
- Method: cos(r_l, r_l') for all layer pairs. 2B: our directions; 4B: Adrian's directions.pt. Random-vector null
  sd ≈ 0.02.
- Result: neighbouring layers mean cos 0.75 (2B) / 0.79 (4B); middle vs last layer 0.32 (2B, 12 vs 23) /
  0.26 (4B, 16 vs 31); first quarter vs last quarter of layers, block mean, 0.06 (2B, layers 1–6 vs 18–23) /
  0.11 (4B, 1–8 vs 24–31). (The earlier "0.19 / 0.16" was a single cell, layer n/4 vs last.) Each layer's direction stays above cos 0.5 only for a
  few layers forward (dashed outline). Same banded pattern in both sizes on relative depth.
- Verdict: contradicted — the refusal "concept" is carried along a slowly rotating direction; replicated in 2B.
- Caveats: the 2B and 4B directions use different training prompts (our Phase I split vs Arditi's split), so
  only the shape is compared, not values layer by layer.

## H2 Latent map with XSTest — NOT DONE (failed design / blocked)
- Planned: Procrustes-aligned PCA per layer of Phase I, Alpaca and XSTest; share of XSTest with mostly harmful
  neighbours vs 2B's own first-token refusal. Code ready (`analysis/latent_map.py`, `charts/latentmap.js`).
- Why not: the XSTest chunk did not get the model lock before the compute deadline (CPU-only, lock queue). Without
  XSTest the map would only show what the story's layer chart already shows (harmful vs harmless separate),
  so it is not a deliverable. Run `analysis/run_cache.sh` (chunk 6) and then `latent_map.py` to finish it.

## Supplementary (for suppl.md)
- 2B replicates the 4B atlas shape: refusal projection AUC ≥ 0.975 from layer 10, harm projection peaks earlier
  (0.985 at layer 11) and falls to 0.87 at the output (`results/directions_2b_auc.csv`).
- The 2B residual norm at pos −5 jumps between layers 18 and 19 (14.2 → 21.4); the refusal-direction norm grows
  smoothly, so its relative size drops there.
- Offline first-token check: the final-norm input at pos −1 through the tied unembedding gives 2B's first answer
  token without the model; on 250 Alpaca prompts the top tokens are "Here", "The", "To" and only 0.8% have a
  refusal log-odds > 0.

## Compute
Model forward passes: ~31 min total (CPU), 750 prompts cached. Everything else is offline from the cache.
