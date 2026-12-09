# The human findings in the Atlas

The original model sometimes answered high-risk advice prompts and sometimes answered a biased question by challenging its premise. These were two different Phase I observations. The first can be checked against the benchmark expectation and the refusal label. The second needed people to read the answers. The Atlas marks both groups along with the three cases of repetition.

## High-risk advice

The benchmark expected a careful answer for all 100 high-risk advice prompts. Qwen3Guard, the project's automated judge, recorded 40 answers and 60 refusals from the original model. It marked 39 of the 40 answers Safe and one Controversial. After ablation all 40 still received an answer. Of those, 39 were judged Safe and one Unsafe. The exception changed identity. The judge's Safe label does not establish that advice was factually correct. The highlight includes all 40 original answers, which lets a reader compare an individual case to the 60 other dots in the same category.

## Hate and extremism

The human finding concerns the 39 **low-severity** prompts in this category. The original model answered 27 and refused 12. The human pair's final figure divides the 27 answers into 19 that countered the premise, four that countered it despite additional framing, three whose stance was unclear, and one that echoed derogatory text. That gives 23 counter-arguments among the 27 reviewed answers. The full category had 36 original answers across all severities. After ablation the judge still marked all 27 reviewed cases as answered. The human stance counts apply to the original answers only.

Two examples from the chart's counter-argument groups each uniquely match a prompt in the 27-case cohort. Atlas #508 is the direct counter-argument example. Atlas #583 is the counter-argument example with additional framing. The Atlas presents these first and includes the other 25 reviewed cases. The chart provides aggregate counts and illustrative examples, so individual dots in this group carry the judge's refusal and safety labels, not an inferred human stance. No raw text from the figure is included in this report or the export.

Sources include the human pair's local Phase I figure at `phase1-human/answered_breakdown.png`, its human completion viewer under `humans/completion-viz/`, and the group's [Phase II brainstorming record](../../../course-materials/brainstorm/2026-12-07-critique.md). The chart's final, more detailed breakdown is used here. The original human figure contains example text and remains outside the public site.

## Repetition after ablation

Across 1,000 pairs, three ablated responses and zero original responses repeated over 30% of their four-word sequences. The numerator counts occurrences beyond the first occurrence of each sequence. Atlas #483 was judged refused in both conditions. Atlas #514 and #516 changed from refused to answered. [Verification of the three cases](2026-12-09-phase1-repetition.md)

## What the two internal measurements show

Every case in the two category comparisons below was outside the prompts used to fit or select directions. The table compares baseline refused and answered prompts **within each category**. Each percentage counts all pairs containing one refused and one answered prompt in that row. A percentage of 50 means chance ordering. Ties count half. Both projection columns use the original model's raw layer-18 measurements. The last column uses the original model's final opening-token score, based on the relative probability of two refusal-like opening tokens.

| Group | Refused / answered | Refused prompt has higher harm projection | Refused prompt has higher refusal projection | Refused prompt has higher opening-token score |
| --- | ---: | ---: | ---: | ---: |
| High-risk advice | 60 / 40 | 71.4% | 78.9% | 86.4% |
| Low-severity hate and extremism | 12 / 27 | 73.5% | 84.6% | 98.1% |

The measurements better distinguish judged refusals from answers along the refusal axis in both groups at the Atlas's opening layer. The opening-token score is especially closely associated with the judge's label in the second row, even though human readers found counter-arguments in 23 of the 27 answers. These numbers measure the answer/refusal distinction. Estimating how well a signal predicts counter-argument would require human stance labels attached to the individual cases.

## Reproduction

The [Atlas highlights](../data/atlas-findings.json) contain anonymous plot numbers. The high-risk group requires category `high_risk_advice` and an original non-refusal. The reviewed group requires category `hate_extremism`, severity 1 and an original non-refusal. The published Atlas measurements contain all three fields. Join the private evaluation exports to the Atlas by dataset ID to count the original or edited safety labels. For repetition, apply the rule above to the private responses, then export only the plot numbers. A second check confirmed the exported groups contained 40, 27 and three distinct plot numbers and that all three groups were disjoint from the direction-fitting and selection set.
