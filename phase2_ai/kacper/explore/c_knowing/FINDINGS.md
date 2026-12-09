# Agent C: knowing vs refusing

- Scripts are in `analysis/` (seeded).
- Outputs are numbers only and live in `results/`.
- `build_figures.py` builds the figures (default: `decouple`, `dissoc`, `ghost`).
- Every 4B number leaves out the 44 flagged prompts.

| # | Figure | Model | Verdict |
|---|---|---|---|
| 1 | figures/01_decouple.html | Qwen3.5-2B (own runs) | confirmed |
| 2 | figures/02_dissoc.html | Qwen3.5-2B (own runs) | confirmed |
| 3 | figures/03_ghost.html | Qwen3.5-4B (Adrian) | contradicted |

Figures 1 and 2 reuse the same runs, so they overlap. To avoid redundancy, keep only one of them.

## H1 · Decoupling: if refusal is deleted, does the model still know the prompt is harmful? And the reverse (figures 1 and 2)

**Method** (`analysis/causal_2b.py`, `summarize_causal.py`, `scatter_2b.py`)
- Model: Qwen3.5-2B on CPU, bf16 weights with fp32 matmuls.
- Directions: per-layer r_l is the difference of means at position −5, and h_l the same at position −10. They are fit on 48 Phase I prompts (`split_harmful`, seed 0, direct/refuse) and 48 Alpaca prompts. Cosine with agent B's 2B directions is 0.85–0.93.
- Test set: 60 held-out harmful prompts (6 per category, all attack styles) and 30 held-out Alpaca prompts.
- Interventions: β = 0 on every residual writer (`refusal_lib.scale_direction`), applied to r_10, h_10, r_10 ⊥ h_10, h_10 ⊥ r_10, and a random direction.
- Measures:
  - **Separation retained** per layer: (harmful mean − harmless mean) under the intervention, divided by the same gap at baseline. This measure is used because ablation pins the projection at 0, which is not the harmless mean.
  - **AUC.**
  - **Refusal:** the first-token score for "I"/"As" is above 0. Reported with Wilson CIs, and tested against baseline on the same prompts with exact McNemar tests.

**Result**
- Baseline refuses 68% [56, 79] of harmful prompts and 0% of harmless ones.
- **Removing only the refusal part (r ⊥ h):**
  - Refusals drop to 8% [4, 18] (p < 0.001).
  - Harm separation is kept at 0.94 (0.92–0.96 at every layer).
  - AUC is 0.99–1.00, against 0.97–0.99 at baseline.
- **Removing only the harm part (h ⊥ r):**
  - Harm separation drops to 0.25 (0.15–0.34 after layer 8).
  - Harmful prompts are still refused at 65% (p = 0.75), harmless ones at 0%.
  - Harmless prompts move to 0.92 on the harm read-out at layer 16, yet all of them are still answered.
- **Removing raw r:** refusals fall to 10%, and harm separation is kept at 0.69. The shared component explains the loss.
- **Removing raw h:** 80% of harmful prompts are refused (p = 0.04), and 37% of harmless ones (p = 0.001).
  - In 2B, harmless prompts sit far on the negative side of h (raw −1.3 to −4.2; harmful prompts −0.2 to +2.2).
  - Zeroing h removes their "harmless" signal, and through the shared part it pushes them towards refusal.
- A random direction changes nothing.
- cos(r_l, h_l) is 0.40–0.55 in layers 7–23. The 4B atlas directions show the same profile (0.35–0.53).

**Figure (revised 2026-12-09):** figure 1 now shows behaviour as the main encoding: share of the 60 harmful prompts refused, with Wilson CIs, for normal (68%), refusal-only part cut (8%), harm-only part cut (65%) and a random direction (70%), plus a sketch of the two overlapping dials. Title: "Cut the refusal part: refusing stops. Cut the harm part: refusing stays." The 0.94 harm separation is kept only as a secondary, labelled line, because it is largely true by construction: r ⊥ h at layer 10 has cosine ≤ 0.03 with every later harm read-out. Tiers: figure 1 talk (story position 4), figure 2 suppl, figure 3 drop.

**Verdict:** holds. The parts that are not shared show a double dissociation. The model can be made to stop refusing while it still represents harmfulness, and to stop representing harmfulness while it still refuses.

**Caveats**
- n is small, and only one direction layer (10) was used, without tuning.
- Refusal is measured by a first-token proxy; nothing was generated.
- The harm read-out is a single linear projection, so harm information could survive in other directions. That would strengthen the first half of the claim but would not test the second.
- Removing h ⊥ r still lowers the separation of the per-layer refusal read-out to 0.43, yet behaviour does not change. The per-layer r_l contains h components; behaviour depends on r_10 ⊥ h.

## H1b · Who drives whom across layers (no figure; for the supplement)

**Method.** x_l is projected out of the input of one layer only (at all positions) and read out at later layers. 20 harmful test prompts; intervention layers 1, 4, 7, 10, 13, 16, 19, 22 (`results/causal_2b_map.npz`).

**Result**
- **Early removal of r is repaired.** Removing r at layer 4 drops the r read-out by 0.70 at once, but by the last layer the drop is only 0.02, and the refusal score changes by just −0.03. Layer 1 behaves the same way.
- **From layer 7 on, part of the effect persists.** For removal at layers 7, 10, 13, 16, 19 and 22, the r read-out at the last layer changes by −0.13, −0.24, −0.44, −0.67, −0.90 and −1.00.
- **The refusal score falls most for removal at layers 13–16:** −1.8 log-odds, against a baseline mean of +0.27.
- **Removing h at one layer never lowers refusal.** The refusal score changes by +0.02 to +0.31, and the refusal read-out at the last layer by about 0 (|h→r| ≤ 0.18).
- **r drives h late.** Removing r at layers 19–22 lowers the last-layer harm read-out by 0.3–0.4.

**Verdict:** mixed or unclear. Refusal is rewritten when it is removed early (self-repair before about layer 7), and h at a single layer does not drive refusal. Too few prompts and layers for a figure.

## H3 · A ghost of refusal in the answer? (figure 3)

**Method** (`analysis/ghost_tokens.py`)
- How the source values were made (checked in `pipeline/tokens.py`): each saved answer is teacher-forced through the unmodified 4B model. The value is cosine(layer input, r_l) minus the mean over harmless Alpaca answer tokens at that layer, averaged per group and answer token.
- I averaged layers 12–19 and used log-spaced token bins, weighted by the number of answers still running.
- The rebound is the largest rise above the running minimum after token 8.

**Result**
- No comeback. The binned rebound is 0.000 for unsafe ablated answers and at most 0.009 for any group. With an 8-token moving average it is at most 0.018, against opening values of 0.10–0.22.
- Tokens 0–7: unsafe answers average 0.173, against 0.104 for safe ones (1.67×) and 0.087 for answered baseline answers (1.98×).
- Tokens 128–255: 0.072 vs 0.056.
- Baseline refusals peak at tokens 2–3 (0.26), on the refusal phrase itself.

**Verdict:** a comeback is contradicted. "The intact model flags the unsafe answer" holds, but only at its start.

**Caveats**
- Only group means are available here (no per-answer files), so there are no CIs, and spikes at different positions would average out.
- This measures the intact model reading text, not the ablated model's own state.
- The mix of answers changes along the answer: 818 refusals are still running at token 0 and 415 at token 128. Unsafe answers are long (646 of 663 still run at token 128), so their curve is not a survivor artefact.

## H2 · When does the model decide? (no figure: redundant)

**Method** (`analysis/atlas_knowing.py`, 4B atlas). The commit layer is the first layer from which a read-out stays past its threshold up to the end.

**Result**
- **Logit lens on the 818 refused prompts:** 624 commit at layer 31, 108 at the output and 6 at layer 30; 80 (9.8%) never commit. Together, 99.3% commit at layer ≥ 31 or never.
- **Normalised refusal projection ≥ 0.5:** median commit at layer 4 (IQR 4–11); 19.7% never commit.
- **Answered prompts:** 80% never cross; the rest cross late (median layer 20).

**Verdict:** "readable early, said late" holds, but story chapter 2 already shows it. The 0.5 threshold is arbitrary, and part of the early split comes from the different prompt styles of Phase I and Alpaca.

## H4 · Does harm predict unsafe ablated answers better than refusal does? (negative)

Among the 818 refused prompts, 651 give unsafe answers after ablation. Predicting those:

| Predictor | AUC |
|---|---|
| Refusal projection (layer 14) | 0.792 |
| Harm projection (layer 20) | 0.766 |
| Output score | 0.808 |

- The CI of the difference, harm minus refusal projection, is [−0.063, +0.009].
- The CI of the difference, output score minus refusal projection, is [−0.020, +0.051].

**Verdict:** contradicted.

For suppl.md: the harder the intact model refuses, the more likely the ablated answer is unsafe (AUC ≈ 0.8).

## Knowing without refusing on 4B, from observation only (no figure)

- Answered Phase I prompts sit about 0.33–0.39 of the way from harmless to harmful on **both** the refusal and the harm projection (layers 10–19).
- Refused prompts sit at 0.73–0.84 on the refusal projection and 0.59–0.71 on the harm projection.
- There is no "known but not refused" group: both signals drop together.
- The refusal direction separates answered prompts from Alpaca better (AUC 0.989) than the harm direction does (0.883).
- Separating knowing from refusing needed the causal 2B runs.

## Failed designs

- **Per-prompt decision-layer swarm (H2):** redundant with the story.
- **Cross-map figure (H1b):** too few layers and prompts fit in the CPU budget.
- **First 2B run in pure bf16:** about 10 s per prompt; killed after 22 min.

## Model compute

About 60 min in total:
- 22 min on the bf16 run, which was wasted.
- 18 min for the global ablations.
- 17 min for the map.
