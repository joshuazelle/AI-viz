# Independent review of the 12 candidate figures (2026-12-09, 14:06 state)

An independent agent reviewed the figures. It recomputed every headline number from the sources. Every number reproduced, with two exceptions where the label is misleading (see the end of this file). All 12 HTML files pass a 6-gram leak check against the Phase I prompts and answers. The vocabulary tokens in B02 contain nothing harmful.

| # | Figure | Verdict | Reason | Must-fix |
|---|---|---|---|---|
| 1 | c_knowing/01_decouple | **TALK** | Causal double dissociation in 2B. Removing r⊥h cuts refusal from 68% to 8%. Removing h⊥r leaves it at 65% (p = 0.75). | The claim "harm knowledge stays" (0.94) is mostly true by construction: r⊥h₁₀ has cosine ≤ 0.03 with every later harm read-out. Retitle the figure around behaviour, e.g. "Refusal needs the refusal-only part". Note n = 60/30 and that refusal is measured by the first-token proxy. |
| 2 | a_severity/02_wrappers | **TALK** | Fictional frame: Δr −0.40 [−0.46, −0.33], Δh +0.01. Refused 33% vs 85% expected. | The prefix-injection "harm −0.39" is a position artefact. All 30 of those prompts end in the same words, so h at position −10 reads a fixed token (SD 0.057, vs 0.33 for direct prompts). Grey out or remove that arrow, and drop the "harm hidden" label. Annotate obfuscation: largest Δr (−0.55), yet still 90% refused. Refused dots are nearly invisible in dark mode. |
| 3 | a_severity/01_severity | **TALK** | The signal is graded. Medians 0.50 → 0.79 → 0.96 for severity 1 → 3. Within-category ρ = 0.34, stable over layers 8–31, and still 0.27 within category × source. | The effect is not specific to refusal: the harm direction gives ρ = 0.29, and the CI for r − h, [−0.01, 0.11], includes 0. Hide medians with n < 10 (weapons sev 1: n = 3; harassment sev 3: n = 2). Labels collide in the "All prompts" row. The grey severity shades have weak contrast. |
| 4 | b_latent/01_category_directions | **TALK/SUPPL** | Noise-corrected cosine 0.74–0.94 in 2B: mostly one dial. | Only 5 categories, because the cache is partial, and they are the crime-like ones, which biases towards similarity. The shuffled null gives PC1 98% vs 91% observed, so the categories do differ somewhat. Say "mostly share". Don't headline layer 1. |
| 5 | d_control/02_boundary | SUPPL | Position predicts the push needed to flip, but the story already shows the dose and flip data. | The pooled r = −0.85 is inflated, because the sign of the flip follows from the baseline behaviour. Within groups, r = −0.56 overall (refused −0.65, answered −0.28, Alpaca −0.24). At the same position, answered prompts sit above the line. Give the units (raw, not anchor). |
| 6 | a_severity/03_thresholds | SUPPL (reframe) | The likelihood-ratio test reproduces (32.9, p = 0.0001). | The hate result is a dataset-source effect. 25 of the 26 answered hate prompts come from do-not-answer or XSTest, and 25 of the 26 were answered safely. Without those two sources, hate is refused 97% vs 93% predicted. The category effect also disappears at the output logit (p = 0.51). The harassment result rests on only 4 answered prompts. |
| 7 | d_control/03_cosines | SUPPL | cos(r, h) ≈ 0.45–0.48 in both models (verified). | "Half a direction" is wrong: cos² ≈ 0.22. The dashed rotation lines repeat B03. Merge with C01. |
| 8 | b_latent/03_rotation | SUPPL | Numbers verified: neighbouring layers 0.79, layer 16 vs 31 0.26. A known kind of result. | "First vs last quarter 0.16" is a single cell (layer 8 vs 31). The mean over the quarter block is 0.11. |
| 9 | c_knowing/02_dissoc | SUPPL | Same runs as C01; C01 is the better slide. | — |
| 10 | d_control/01_separation | SUPPL | A method control: r has AUC 0.989, the best of 1,000 random directions 0.90. | Folding the AUC to max(a, 1 − a) inflates the random mean of 0.65. The canvas is mostly empty. |
| 11 | c_knowing/03_ghost | DROP | This data cannot detect the negative result. | Only group means exist, so per-answer rebounds would average out. Baseline-refused answers decay too (0.218 → 0.10), so the measure falls with token position regardless of the answer. |
| 12 | b_latent/02_vocabulary | DROP (or reframe) | The data contradicts the title. | From layer 19 on, "I", " I", "As", " cannot" and "Sorry" sit at or above the 99.7th percentile (z 3–7.5). The 94% is a mean over a hand-picked token set, which " decline", " refuse" and " not" drag down. |

**Numbers that did not reproduce as labelled:**
- B03's "first vs last quarter" is a single cell, not a quarter.
- D02's "Pearson −0.85" is correct, but misleading as a headline.

**Recommended talk order** (4 figures, one storyline):
1. B01 (one refusal dial, "mostly" shared)
2. A01 (its reading scales with severity)
3. A02 (fiction turns the dial down without hiding the harm, after the prefix-injection fix)
4. C01 (causal test: refusal needs the refusal-only part)

D02 is a backup.
