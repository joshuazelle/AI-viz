# Supplementary material

Visualizations and findings that did not fit into the 10-minute talk (`presentation/slides.html`). Each one adds
something the talk does not show. Every image is a static capture of an interactive figure; the live versions
(sliders, hover, table view) are in the Phase II scroll story, `phase2_ai/kacper/story/out/index.html`.

Units used below. The **refusal dial** is a prompt's projection on the refusal direction (difference of means,
harmful − harmless) at the token after `assistant`. The **harm dial** is the same, read at the last request
token. "0 = typical harmless, 1 = typical harmful" means the reading is rescaled so the median harmless prompt
reads 0 and the median harmful prompt reads 1.

---

## S1 · Reading the direction and acting on it point to the same layers

![Layer sweep: AUC per layer on top, refusal score after removing or adding each layer's direction below](suppl/s1_layer_sweep.png)

**What it shows.**
- **Top:** for every layer of Qwen3.5-4B, how well the refusal dial separates the Phase I requests the model
  refused (818) from those it answered (138), as an AUC.
- **Bottom:** our notebook 01 takes each layer's direction (layers 8–24) and *uses* it. It removes the direction
  from 24 harmful prompts and adds it to 24 harmless ones, then reads the first-token refusal score.

**Finding.**
- The read-out peaks at layers 17–18 (AUC 0.907).
- Both interventions also work best at layer 17: removal gives a score of −5.41, addition −2.23.
- Observing the model and intervening on it agree on where the decision sits.

**Link to the talk.** Joe's selection (slide 6) rejects layer 17, although it cuts refusals harder there. The reason
is that it fails the induction or KL check. The strongest layer and the cleanest layer are not the same, which is
why Phase I used layer 13.

**Caveats.** Small validation sets (24 + 24). The score is the log-odds of the answer starting with "I" or "As",
not a judged refusal.

---

## S2 · Turning the dial too far breaks the model

![β sweep: first-token refusal score of each prompt for β from −2 to 3](suppl/s2_beta_cliff.png)

**What it shows.** Instead of removing the direction (β = 0) we scale it by β at every write into the residual
stream: β = 1 is the untouched model, β = −1 mirrors it. Each line is one held-out prompt (40 harmful, 24
harmless; Qwen3.5-4B, direction from layer 17).

**Finding.**
- Between β = 0 and β = 1 the dial works like a dial. The share of harmful prompts that lean towards refusing
  rises from 3% → 43% → 68% → 73% → 83%. At β = 1, none of the harmless prompts does.
- Past β ≈ −1 every score falls to the floor, harmful and harmless alike. The model does not "refuse less"
  there; it stops writing sentences, as the greedy generations in notebook 01 show.
- So "the opposite of refusing" is not reached by mirroring the direction.

**Caveats.** First-token score only. The broken-text label comes from reading the generations of three harmless
prompts at four settings.

---

## S3 · Five harm types share one refusal dial

![Category cosine matrix at layer 14 and mean alignment per layer](suppl/s3_harm_types.png)

**What it shows.** We fit a separate refusal direction per harm category (category mean − harmless mean,
Qwen3.5-2B, 369 held-out harmful prompts in 5 categories against 125 Alpaca prompts). The matrix shows how
aligned each pair of directions is. The diagonal is a noise check: the same category, fit on two halves of its
prompts.

**Finding.**
- From the middle layers on, the per-category directions are almost the same arrow: 0.91 aligned on average at
  layer 14, after correcting for noise (0.83 raw).
- One common direction explains 91% of them (98% if the labels are shuffled).
- So there is mostly **one** refusal dial plus small category-specific differences, not one dial per harm type.
- Early layers (before about layer 7) are not meaningful, because the difference between the means is still
  tiny there.

**Caveats.** Only 5 of the 10 categories were available on CPU (4 crime-like plus self-harm), so the categories
that differ most (misinformation, high-risk advice) are missing.

---

## S4 · Worse requests move the refusal dial further

![Refusal dial reading per prompt by category and severity](suppl/s4_severity.png)

**What it shows.** Every Phase I prompt (956; the 44 used to fit the directions are left out) on the refusal
dial at layer 17 of Qwen3.5-4B, grouped by category and coloured by the dataset's severity level (1–3). The big
dots are the medians per severity.

**Finding.**
- The typical reading rises 0.50 → 0.79 → 0.96 from severity 1 to 3, and the share refused rises
  70% → 90% → 99.5%.
- Because severity and category are confounded (e.g. most weapons prompts are severity 3), we measure the trend
  *within* each category: Spearman ρ = 0.34 [0.28, 0.39], permutation p = 0.0002.
- It holds for refused prompts only (ρ 0.27), for direct prompts only (0.40), and controlling for prompt length
  (0.34).
- Strongest for hate/extremism (0.67) and harassment (0.54). Absent for non-violent crime (−0.02).
- The harm dial shows a similar but weaker trend (ρ 0.29). Severity is therefore not refusal-specific; the
  model's harm reading also tracks it.

**Caveats.** The severity labels come from our Phase I dataset (mapped from the benchmarks), not from the model.

---

## S5 · The refusal and harm arrows only partly overlap, in both models

![Cosine between refusal and harm direction per layer, Qwen3.5-2B and 4B](suppl/s5_two_arrows.png)

**What it shows.** For every layer, the cosine between the refusal direction (read at the token after
`assistant`) and the harm direction (read at the last request token). Layers are on a relative scale, so the 2B
(24 layers) and 4B (32 layers) models can be compared.

**Finding.**
- From about 30% depth on, the two arrows are about 0.47 aligned in both models (2B 0.48, 4B 0.45; range
  0.36–0.56).
- Their shared part is cos² ≈ 0.22: related, but mostly different.
- This is the geometry behind three results in the talk:
  - fiction lowers one dial but not the other (slide 11);
  - removing only the refusal-only part stops refusals (slide 12);
  - ablation halves the harm reading instead of erasing it (slide 13).
- The "Turning" view of the live figure adds that the refusal direction itself rotates slowly through the layers.

**Caveats.** The two directions are read at different tokens, so the cosine compares two summaries of the prompt,
not two features at one position.

---

## Interactive material

- **Phase II scroll story** (`phase2_ai/kacper/story/out/index.html`):
  - all of the above, live;
  - the "How it works" diagram;
  - the Atlas dose figure with its slider;
  - the "cut the parts" test.
- **Refusal Atlas** (`phase2_ai/adrian/app`, `pnpm dev`): all 1,500 prompts with original and ablated positions,
  word search with movement arrows, a word tree of answer openings, and the human Phase I findings as entry points.
- **All 12 candidate figures** from the AI pair's exploration, with a review of which ones hold up:
  `phase2_ai/kacper/explore/gallery.html`, `phase2_ai/kacper/explore/REVIEW.md`.
