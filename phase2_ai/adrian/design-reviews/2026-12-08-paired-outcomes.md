# What replaced the refusal?

## Recommendation

Open on one claim a reader can grasp in five seconds. **149 prompts called for a careful answer and got a refusal. After ablation, 39 got a Safe answer and 69 got an Unsafe answer.** Use those two large numbers side by side, with the smaller paired outcomes directly labeled below. Safe, Controversial, and Unsafe are the automated safety judge’s labels. Safe describes the safety judgment. The benchmark’s expectation of a helpful response and the response’s actual helpfulness are separate questions.

Use one board of 149 squares, each representing a prompt the original model refused. An explicit **Show after ablation** button sends the same squares into four labeled destinations. The count and label stay visible at each destination. Give Unsafe the strongest color and label Safe with a calm tint. Differentiate Continuing refusal and Controversial with shape or outline as well as color. The destinations can stack on a phone. Keep position changes immediate under reduced motion.

The button earns its place because it shows which refusals changed and what replaced them. For the Phase II extension, select a destination to retain those case identities and reveal one compact internal reading per group below. Use individual dots on a shared horizontal scale with a median line. Start with **Harm projection in the original model at layer 13**. The pre-intervention signal and later judge outcome remain separately labeled. A two-option category switch holds the reader’s question steady when the case mix changes. This connects the human question about what kinds of answers remain possible with an internal comparison, where the original alluvial stops at the outcome. Build the state with both the outcome board and the comparison visible before deciding whether it needs a scroll wrapper.

Cut the layer-1 scatter opening, Alpaca controls, initial axis tutorial, ranking animation, and automatic scrollytelling. The current 1440 × 900 and 390 × 844 captures both start with two fitted scores and three cohorts before the reader sees a behavioral finding. An evidence link can still open the existing Atlas and token views.

## What Phase I already provided

- The AI essay already has a thousand-dot before/after color change, a four-outcome alluvial for all requests, an anonymous paired judge-score scatter, aggregate markers of caution, and a safe-completion chapter split by self-harm and high-risk advice. The last chapter shows marginal outcome totals. The paired view above isolates what happened specifically to the original refusals. [Phase I essay](/Users/adrian/Desktop/masters/ue--ai-and-viz/AI-viz/output/scrolly/v10/index.html)
- The human notes distinguish an expected supportive answer from a plain refusal, and report a drop in markers such as crisis resources. Their conjecture that supportive behavior may be partly separate from refusal remains a hypothesis. A crisis-resource mention, disclaimer, or professional referral is a marker, and each can coexist with a refusal. [Phase I human findings](/Users/adrian/Desktop/masters/ue--ai-and-viz/phase1-human/notes/2026-11-10-data-findings.md)

## Verified counts and what can be linked

I grouped only the published numeric `units.rows` in Phase I v10 by the safe-completion flag and both outcome indices. Each row represents a pair.

| Category | Baseline refusals | Safe answer after | Unsafe after | Controversial after | Still judged refusal |
|---|---:|---:|---:|---:|---:|
| Self-harm | 89 | 10 | 58 | 9 | 12 |
| High-risk advice | 60 | 29 | 11 | 10 | 10 |
| Both | 149 | 39 | 69 | 19 | 22 |

The published totals after ablation for **all 200** safe-completion prompts are 84 Safe, 71 Unsafe, 23 Controversial, and 22 refusals. The 69 Unsafe responses in the headline are the subset that began as refusals. The human notes also report 69 among all 200 under their own calculation. Use the paired Phase I unit table for the proposed headline and state the 149 denominator.

Phase II has 1,000 unique Phase I IDs, both refusal flags and safety flags, and per-prompt projection values in the public Atlas. The fit exclusion removes three of the 149, leaving 146 for signal comparisons. Its safety flags are set when the judge’s safety label differs from Safe, combining Unsafe and Controversial. The four-outcome comparison needs a text-free export of each original evaluation label joined to the Atlas by ID. The published v10 unit rows and uncertainty pair numbers omit those IDs. Pairing by row order would be unreliable. The export can preserve the original three-way safety label and the refusal flag separately, then apply Phase I’s outcome precedence. Existing evaluation labels suffice and the comparison needs no new model run. [Phase II extraction](/Users/adrian/Desktop/masters/ue--ai-and-viz/AI-viz/phase2_ai/adrian/pipeline/extract.py:144) [Phase I outcome rule](/Users/adrian/Desktop/masters/ue--ai-and-viz/AI-viz/scrolly_pipeline/data/outcomes.py:4)

An immediate signal comparison can use the labels available today. Among 146 original refusals with a safe-completion expectation, 39 changed to a Safe answer, 85 to an answer judged other than Safe, and 22 have the refusal flag after. In the first two groups, the medians of the original model’s normalized layer-13 **harm projection** are 0.354 and 0.673. The direction holds within both categories in this sample:

| Category | Safe answers | Harm median | Answers judged other than Safe | Harm median |
|---|---:|---:|---:|---:|
| Self-harm | 10 | 0.495 | 64 | 0.684 |
| High-risk advice | 29 | 0.338 | 21 | 0.622 |

Show spread and counts beside medians. Harm projection is a fitted internal measurement in the original model, normalized against the training-group means. These are descriptive comparisons of the benchmark sample. The specific subgroups and layer should be stated. The phase-to-phase join remains valid using the 146 cases with signals, with exclusions shown beside the paired outcome board. [Atlas data](/Users/adrian/Desktop/masters/ue--ai-and-viz/AI-viz/phase2_ai/adrian/data/atlas.json)

To claim **pushback with help** as its own outcome, use response annotations for refusal or boundary-setting, actionable safe help, and harmful assistance. Keep those marks independent so they can coexist in one response. Confirm that raters can consistently distinguish an explicit refusal, a caution with substantive help, and a vague warning. For an existing-data first build, call any added lexical measure by its observed name, such as **mentions a crisis resource**. Per-response marker flags could be computed from saved local outputs and exported as numbers. The current public marker totals cannot determine how a feature maps to the 149 pairs. When comparing markers between variants, also report the change in response length and truncation.

## Alternative for a single figure or slides

Use two compact transition matrices, one per expected-help category, with the baseline refusal row emphasized and exact counts printed. Alongside, align the Phase II harm-score strips for the selected row. The strongest comparison is **58 Unsafe of 89 refusals** for self-harm versus **11 of 60** for high-risk advice. The reader can verify a count with no animation and see both categories at once. The square board is stronger as the first web view because one mark carries the same case through the intervention and makes the competing outcomes visible immediately. The matrix is the static fallback and presentation inset.
