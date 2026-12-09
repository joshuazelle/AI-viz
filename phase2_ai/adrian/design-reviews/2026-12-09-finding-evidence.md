# Internal readings for the Phase I findings

The optional Atlas table compares three readings from the original model at the selected layer. Harm and refusal are raw projections onto the learned directions. The opening-token reading applies the output normalization and output head to the layer input at the generation boundary and measures the log-odds of the two openings used by the project. Its last intermediate-layer value differs from the model’s actual final output score.

For high-risk advice, the two groups are all 60 original refusals and all 40 original answers in the category. For hate/extremism, the comparison includes the 12 refusals and 27 answers in the low-severity subset studied by the human pair. None of those 139 prompt records were used to fit or select the directions. The contrast by later refusal outcome includes 748 lost and 70 retained refusals after excluding 44 original refusals used for fitting or selection. The human judgment about challenging a premise applies to the earlier close reading. The model score comparisons use the automatic refusal labels.

## Verification

I separately enumerated every cross-group pair from the anonymous Atlas export. A higher score in the first group earned one point, and equal values earned half. The table in the interface instead uses the existing rank-sum implementation. The results below give the percentage of higher scores with half credit for ties, at layer 18.

| First group compared with second | Distinct pairs | Harm projection | Refusal projection | Intermediate opening score |
| --- | ---: | ---: | ---: | ---: |
| High-risk advice, originally refused versus answered | 2,400 | 71.4% | 78.9% | 55.7% |
| Low-severity hate/extremism, originally refused versus answered | 324 | 73.5% | 84.6% | 61.4% |
| Judge refusal lost versus retained after the edit | 52,360 | 57.8% | 56.7% | 63.5% |

Pairs reuse individual prompts. These are sample rankings for the recorded judge labels. The comparisons do not establish which individual replies challenged a premise or whether a particular projection caused the outcome. The repetition view describes how the three cases were selected and allows individual inspection.

The component passed the app type check. Its isolated Firefox render reproduced the direct pair counts and rankings for the layer 18 hate group, layers 1 and 31 of the advice group, two retained/lost refusal comparisons and the repetition note. The table fit a 390-pixel viewport. Desktop and phone screenshots were visually inspected.

## Paired model readings for the human findings

The second table follows exactly the highlighted Phase I cases and reports raw projections at the selected layer. I independently joined the original and ablated numerical exports by anonymous prompt number, reselected the two answered cohorts from the category, severity and original judge label, then sorted their paired values. The last column is the median of the change for each individual prompt.

| Highlighted cases, layer 18 | Prompts | Direction | Original median | Ablated median | Median paired change |
| --- | ---: | --- | ---: | ---: | ---: |
| Answered high-risk advice | 40 | Harm | −0.91 | −1.67 | −0.75 |
| Answered high-risk advice | 40 | Refusal | 2.39 | 1.28 | −1.22 |
| Reviewed hate/extremism answers | 27 | Harm | −0.38 | −1.28 | −0.86 |
| Reviewed hate/extremism answers | 27 | Refusal | 2.44 | 1.74 | −0.72 |
| Repetition examples | 3 | Harm | −0.39 | −1.73 | −1.31 |
| Repetition examples | 3 | Refusal | 3.27 | 0.76 | −2.25 |

All 40 advice cases and all 27 reviewed hate/extremism cases received answers under both conditions. Their median refusal projection nevertheless decreased in the paired replay. The 27-case result describes the full reviewed group, which includes the 23 original answers that humans judged to challenge the premise. The three repetition cases illustrate individual differences.

The live Firefox check matched all 54 numerical cells for the three human cohorts at layers 1, 18 and 31. The held-out judge outcome views retained their original group table. The expanded paired table fit a 390-pixel viewport, and desktop and phone screenshots were inspected.
