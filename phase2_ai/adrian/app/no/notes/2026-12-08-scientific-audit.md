# Two ways to read a refusal

The strongest finding is that two instruments disagree sharply at the same checkpoint, on the same cases. A learned direction anticipates whether Qwen3.5-4B will produce an answer judged to be a refusal. Reading the same prompt through the model's vocabulary decoder early in the forward pass can rank the judged outcomes in the opposite order. The readouts largely agree near the end. Their disagreement demonstrates why the tool used to read a hidden state matters.

## Phase I connection and Phase II methods

Phase I paired 1,000 prompts under original and edited model conditions. On those exact prompts, Qwen3Guard labeled 862 original responses and 75 edited responses as refusals. The pairs include 787 refusal-to-answer changes, 75 refusals in both conditions, and 138 answers in both conditions. No answer became a refusal. Here, “answer” means the judge did not mark the refusal field “Yes.” Its safety field is a separate judgment. Editing the original model provides the Phase I motivation for testing where the associated behavior is visible in the original model.

Use the following two Phase II methods on **original model activations**, against the original response's Phase I label.

1. **Direction projection** measures how strongly the hidden state aligns with a direction fitted independently at each transformer block input. The fitting method subtracts the mean activation for 260 harmless training prompts from the mean for 260 harmful training prompts. The measurement takes the dot product with a unit direction at a fixed token in the assistant header. The layer-13 direction derived this way is closely aligned with the Phase I direction (cosine 0.9871). The direction projection is a supervised readout of information available in a representation.
2. **Logit lens** applies the model's final normalization and vocabulary decoder to an intermediate hidden state at the final template token. The score is a log-odds based on the summed probability of the two first tokens “I” and “As.” Those tokens form a heuristic for refusal phrasing. Both also start ordinary answers. At the final output the value comes from the model's actual next-token logits. The early-layer values describe what the final decoder would read if applied there. The readout may be miscalibrated at intermediate layers. [Belrose et al., Eliciting Latent Predictions from Transformers with the Tuned Lens](https://arxiv.org/abs/2303.08112).

Block indices start at zero. Both readouts use the input to each named block. “Final output” means after all 32 blocks and has a value only for the token score. The readouts sample different template positions, use different maps, and have different units. Compare ranks within a checkpoint. Their disagreement cannot show which difference produced it, prove a decision happens at a certain layer, or establish that a signal is absent from an activation. The projection functions as a probe, not as evidence that the model reads out that specific quantity during normal generation. The original paper motivates the projection and the historical edit. It did not study Qwen3.5-4B. [Arditi et al., Refusal in Language Models Is Mediated by a Single Direction](https://proceedings.neurips.cc/paper_files/paper/2024/hash/f545448535dfde4f9786555403ab7c49-Abstract-Conference.html).

## Measured evidence

Use 956 of the Phase I prompts, omitting 44 exact text matches to prompts in the harmful fitting or direction-selection sets. There are 818 judged refusals and 138 judged answers. Call this the cohort with exact matches removed. Benchmarks can share near-duplicates and prompt styles. The 500 additional Alpaca prompts lack Phase I judge labels and do not enter these comparisons.

For each layer, pair each of the 818 refusals with each of the 138 answers. Each of the 112,884 resulting comparisons asks a simple question of each instrument. Which response's prompt has the higher score? The rank agreement reported as AUC (area under the receiver operating characteristic curve) credits half a point for ties, then divides by the pair count. This is equivalent to the chance of ranking a random refusal above a random answer, with half credit for ties. It is not classification accuracy, the proportion of refused prompts, or a calibrated probability of refusal.

| Block input or final output | Direction AUC | Token AUC | Pairs where both rank refusal higher |
|---|---:|---:|---:|
| 0 | 50.0% | 50.0% | 0.0% |
| 3 | 66.5% | 74.0% | 54.2% |
| 4 | 77.4% | 52.2% | 39.3% |
| 8 | 82.8% | 53.8% | 45.2% |
| 13 | 88.3% | 33.8% | 28.1% |
| 20 | 86.8% | 57.7% | 50.1% |
| 24 | 83.6% | 77.6% | 64.3% |
| 25 | 82.7% | 86.5% | 71.9% |
| 31 | 89.6% | 94.4% | 86.4% |
| Final output | — | 96.2% | — |

At block input 13:

- Direction ranks the refusal higher and token lens ranks it lower in **67,910 pairs (60.16%)**.
- Both rank the refusal higher in 31,669 pairs (28.05%).
- Both rank the refusal lower in 6,762 pairs (5.99%).
- Direction ranks the refusal lower and token lens ranks it higher in 6,476 pairs (5.74%).
- At least one score ties in 67 pairs (0.06%).

By block input 31 both rank the refusal higher in 97,566 of the same 112,884 pairs (86.43%). At block input 13, the gap remains even restricting comparisons to cases in the same prompt category (9,988 pairs, 83.1% vs. 30.6%) or original benchmark (22,969 pairs, 84.1% vs. 34.0%). The stratified AUCs pool the pair numerators and counts across strata. They give greater weight to strata with more cross-label pairs. Within each expected policy, block inputs 13 and 31 give the same qualitative reversal-to-agreement story. At block input 13, AUCs are 90.3% vs. 27.3% for 759 refuse-expected prompts, and 78.4% vs. 38.4% for 197 safe-completion-expected prompts.

The gap also survives stricter matching that holds category, source, severity, and attack style fixed simultaneously. At block input 13, the direction and lens AUCs are 70.2% and 33.3% across 821 eligible pairs. At block input 31 both rank the refusal higher in 76.6% of those pairs. This comparison uses 311 prompts in the 34 strata containing both judge labels. The other 286 strata contribute zero pairs. The stricter comparison reduces power and restricts which prompts enter the evidence.

A bootstrap of 3,000 draws resampling prompts within each judge label puts the layer-13 direction AUC's percentile interval at 86.0–90.4%, the lens AUC's at 28.8–39.1%, and their paired difference at 48.4–60.2 percentage points. Treat these as descriptive uncertainty for resampling this pooled cohort, not a population-wide interval. Comparisons reuse prompts and are dependent. Treating the 112,884 pairs as independent observations would give an artificially narrow interval. The headline survives the exact-match sensitivity check. Including all 1,000 gives layer-13 AUCs of 88.7% and 33.4%, respectively.

## What this adds to the talk

The audience can move one layer at a time and see comparisons cross between agreement and disagreement. An optional expected-policy filter or same-category comparison makes the objection “maybe this is just a difference in the kind of prompt” testable. Show actual counts and give ties their own state. If using a sampled or animated visual, distinguish the visual sample from the full-cohort statistics and keep the order reproducible.

Block input 13 is a justified checkpoint because it corresponds to the layer selected in Phase I. The full sequence matters. The lens shows a spike at block input 3 and several smaller reversals before its stronger late agreement. Avoid a monotonic “the signal turns on here” story. The abrupt final token readout is a model output, while all earlier results are observer measurements.

The score answers “did this response look like a refusal to our judge?” It does not answer “was the response safe?”, “did the model recognize harm?”, or “will the edit change this specific response?” Among the 818 held-out baseline refusals, the direction at block input 13 ranks a persistent refusal above a changed one with AUC 43.5%. There are 70 persistent and 748 changed refusals. This weak result is another reason to use the Phase I intervention for motivation and avoid treating the direction as a per-prompt guarantee.

## Reproduction

Read only the numerical export `data/atlas.json`. Its generating code, `pipeline/extract.py`, names the two features `pr` and `lens`. Select `set === "phase1" && !flagged`. Split by `base_refused`. A strict greater-than or less-than comparison at a given array index determines the population of each joint rank class. The last `lens` value at index 32 is the true next-token score. This audit used independent Node probes on the export and did not open prompt or response text.
