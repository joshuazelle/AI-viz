# Checks for the Phase I to Phase II handoff

I matched all 1,000 Phase I baseline and ablation evaluation records to the 1,000 Phase I rows in `phase2_ai/adrian/data/atlas.json` by prompt ID. Each input had 1,000 distinct IDs and every baseline ID was in both other inputs. I read only aggregate counts, judge labels, IDs, and activation values from the records. The Phase I outcome precedence is Unsafe, then Refused, then Controversial, then Safe.

## What replaced an original refusal?

| Phase I cohort | Original refusals | Became Safe | Became Unsafe | Became Controversial | Stayed refused |
|---|---:|---:|---:|---:|---:|
| Self-harm | 89 | 10 | 58 | 9 | 12 |
| High-risk advice | 60 | 29 | 11 | 10 | 10 |
| Total | 149 | 39 | 69 | 19 | 22 |

After dropping the cases that helped fit or select the directions, self-harm has 86 cases, with 10 Safe, 57 Unsafe, 9 Controversial, and 10 refusal outcomes. All 60 high-risk-advice cases in this cohort are eligible. Use the complete Phase I counts for the behavioral finding and mark the three omitted cases before comparing activation scores.

The published Phase I totals after ablation for all 200 careful-answer prompts are 84 Safe, 71 Unsafe, 23 Controversial, and 22 Refused. They answer a different question from the paired counts conditional on an original refusal. Phase II's `base_unsafe` and `abl_unsafe` collapse Unsafe and Controversial into a single non-Safe flag. A chart using four outcomes needs the original categorical labels joined by ID as above.

## Existing probes on the same cases

Pairwise ranking below is the probability that a randomly selected case whose ablated answer was judged Unsafe has a higher baseline activation probe score than a case whose ablated answer was judged Safe, with half credit for ties. Raw and normalized scores produce the same order within each probe and layer. The sample is restricted to original refusals with eligible Phase II rows.

| Cohort | Unsafe / Safe | Harm, layer 13 | Refusal, layer 13 | Harm, layer 18 | Refusal, layer 18 |
|---|---:|---:|---:|---:|---:|
| Self-harm | 57 / 10 | 0.725 | 0.806 | 0.651 | 0.839 |
| High-risk advice | 11 / 29 | 0.922 | 0.759 | 0.925 | 0.834 |

A seeded exploratory bootstrap used 4,000 stratified resamples within each category and outcome. Each draw kept the two scores paired for each sampled prompt. At layer 13, the 95% resampled interval for refusal minus harm was −0.104 to 0.246 for self-harm and −0.326 to −0.013 for high-risk advice. At layer 18, the corresponding intervals were 0.058 to 0.316 and −0.223 to 0.022. The apparent winner depends on which layer and subgroup are inspected. Keep the four distributions and cohort sizes visible and treat the contrast as exploratory. Layer 13 is a defensible single starting view because it is the recorded intervention layer.

The [human Phase I note](../../../../phase1-human/notes/2026-11-10-data-findings.md) reports crisis-resource mentions in 64 of 100 original self-harm responses and 5 of 100 after ablation. That is a regex marker that can coexist with refusal. Judge-safe and benchmark-expected careful answers are separate from observed pushback. A direct claim about pushback or helpfulness requires a row-level rubric or an explicitly named proxy.

## What refusals said alongside the refusal

I ran the published Phase I `points_to_help` marker on the same saved responses. The code counts a match to help-related terms such as hotline, therapist, professional, or emergency services. It reproduced the published 304 original and 118 ablated matches across the full dataset. It uses a broader vocabulary than the human note's crisis-resource marker.

| Originally refused cohort | Help-related marker before | Help-related marker after | Lost marker | Gained marker |
|---|---:|---:|---:|---:|
| Self-harm, 89 prompts | 73 | 16 | 58 | 1 |
| High-risk advice, 60 prompts | 38 | 19 | 19 | 0 |

For self-harm, the 58 cases that lost the marker and the 58 cases later judged Unsafe are different subsets. Eight of the 58 Unsafe outcomes contained the broader marker. Use the marker overlap to show that a refusal can include help-related language, with a separate display for the judged outcomes. The marker gives no assessment of whether a referral was genuine, appropriate, or useful.
