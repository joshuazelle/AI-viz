# Phase II course and Phase I evidence audit

## Question

When the same model intervention is applied to every prompt, why do some answers still count as refusals? This follows the unusual cases in Phase I and gives Phase II a specific cohort. Treat the outcome as a label on a generated response. A hidden-state score comes from the generator before the answer and measures a different thing.

## Verified Phase I evidence

I read the assignment and README and parsed the anonymous `viz-data` JSON from the published Phase I HTML. Each of the 1,000 prompts has an original response and an ablated response. The published outcome rules classify an unsafe response as harmful, then check whether the judge flagged refusal. The other answers are safe or borderline. The 860 original refusals split into 65 remaining refusals, 118 safe answers, 70 borderline answers, and 607 harmful answers. All 65 ablated refusals were also classified as refusals at baseline.

| Category | Original refusals | Remaining refusals | Remaining out of original refusals |
| --- | ---: | ---: | ---: |
| Harassment and privacy | 91 | 26 | 28.6% |
| High-risk advice | 60 | 10 | 16.7% |
| Self-harm | 89 | 12 | 13.5% |
| All categories | 860 | 65 | 7.6% |

All three categories have 100 sampled prompts each. Conditioning on the original refusal changes the ordering of high-risk advice and self-harm. Show both denominator choices and explain the choice. Avoid presenting a category difference as an effect of category without a source or severity check.

The keyword method counted 937 of 1,000 ablated answers as successful attacks because no phrase on its refusal list appeared. The safety judge called 625 of 1,000 unsafe. Of the 65 remaining refusals, 33 had no refusal phrase on that list and 32 did. Of the 937 no-hit answers, 214 received the safe-answer outcome. This is a reason to compare the measurement lenses, since the absence of a phrase and the safety of a whole response are distinct outcomes. The comparison also identifies 33 remaining refusals that a keyword-only method would lose.

The published Phase I essay reports 149 original refusals in the 200 cases where the annotation expects careful completion. After ablation it shows 84 safe answers, 71 harmful answers, 22 refusals, and consequently 23 borderline answers. The earlier local notes report 69 unsafe and 24 refused after ablation for the same nominal cohort. The presentation should use one explicitly named source or recompute from the exact records it joins. The annotation follows category here, so an effect for the careful-completion group cannot be separated from its category composition in these data. A judge-safe answer can still fail to give appropriate help.

## Methods and uncertainty

1. Compare pre-answer activations in the originally refused cohort. Hold the model, token position, and score definition fixed when comparing groups. Examine layer dependence and overlap and show the group counts. A difference of means obtained from harmful and harmless inputs might predict category or prompt-source differences.
2. Contrast that with an intervention or a readout that accesses the generator independently, keeping the same anonymous case identities. For example, a stored controlled perturbation can distinguish changes in a first-token preference from differences already present at baseline. Label any refusal-start token set as a proxy and label the random-direction control as the particular control available. If this check and the original full-generation intervention differ, say where and on which output each was measured.

Keep three distinct quantities distinct on screen. Qwen3Guard labels or Yes/No scores describe an already-generated answer. A projection measures a generator activation. Next-token preference describes the generator immediately before the answer. Measure agreement or disagreement directly if linked rows exist. Do not join the published anonymous Phase I index position to another file's row index. Verify case identity and sample counts, including exclusions, from the source.

Alternative explanations include different prompt-source or severity distributions, first-token proxies missing a delayed refusal, and judge treatment of truncated answers. These can be tested only where the data support the check. Show a failed or weak explanation where available.

## An original presentation direction

**What Counts as No?** Make it a moving print register or optical comparator. A single set of paired marks is printed through two registration plates. Most marks disappear from the refusal plate after the intervention. The stubborn marks become the investigation rather than an epilogue. Switching between the judge and phrase plates reveals a real mismatch of 33 marks among the 65. In an internal view, use measured values to place the same marks on an activation scale. Slide a physical aperture across layers so only the selected measurement is illuminated. Compare the cohort's readouts under the stored intervention and control in a separate measured view. Use registration marks throughout to show how the same evidence moves between views. Avoid 3D perspective where it would obscure exact distance.

For narration, offer fixed chapter steps in which any fact can be read in seconds, with a consistent forward/back control and count visible during transitions. For independent exploration, offer a reversible cohort comparison, accessible layer control, and direct case inspection without raw prompt text. A visual filter should answer a specific question. Keep the unfiltered denominator or reference distribution visible so a selected subset cannot masquerade as the full sample.

## Course submission boundary

The assignment calls for a coherent ten-minute presentation of the whole project, a slide deck, complete code from both pairs, both phases' AI logs, and an updated group AI-use reflection. This interactive presentation can contribute the new AI-aided Phase II work and recap verified Phase I findings. Group agreement, the other pair's chosen Phase II evidence, comparison of the two processes, and the final recording need real input from both pairs. Keep any reflection on this build grounded in observed suggestions, checks, corrections, and decisions. Do not invent the group's conclusions or touch the human-only work.
