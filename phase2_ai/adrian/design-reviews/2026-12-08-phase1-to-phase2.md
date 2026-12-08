# What replaced the refusal?

Build the opening around a Phase I result people can read in five seconds. The benchmarks expected a careful answer for two groups of prompts. The original model refused 89 of the self-harm cases and 60 of the high-risk-advice cases. After ablation, 58 of those 89 self-harm cases received a judge-unsafe answer, compared with 11 of the 60 advice cases. Judge-safe answers show the opposite pattern, 10 of 89 and 29 of 60. The [pair and score checks](2026-12-08-paired-checks.md) give all four destinations, the ID join, and the eligibility exclusions.

The human finding belongs next to the opening. The human notes documented counter-arguments, supportive redirects, and refusals that cited a lack of capability. Those distinctions are more informative than a binary refusal flag. On the same 89 originally refused self-harm cases, the published Phase I help-related word marker appeared in 73 original answers and 16 answers after ablation. This broad marker includes words such as “hotline” and “professional.” It shows that help-related language and a refusal can occur in the same response. A direct claim about useful support or counter-argument needs reviewed labels for those moves. The human note's narrower crisis-resource counts apply to all 100 self-harm cases.

## Direction A. Follow the same cases

The opening is one wide comparison with two equal-width rows. Use the Phase I outcome palette and directly label the Safe, Unsafe, Controversial, and still-refused tiles. Each tile stands for one prompt. Place the two main ratios next to the relevant groups. Keep the two category names, denominators, and after-ablation label visible at all times. On a phone, stack the rows with identical order and the strongest contrast on the first screen.

One **Look inside** action moves the same colored tiles onto a common horizontal score scale. Keep the category rows in place and the outcome colors attached to each prompt. The after-ablation outcome supplies the color. The horizontal position supplies a score from the original model before it answered. The three self-harm cases used to fit or select directions remain in the Phase I count and sit out of the Phase II score plot. Start with harm projection at layer 13, the intervention site. Give separate lanes to the safe and unsafe outcomes so readers can see both spread and overlap. Put refusal projection on a companion axis in the evidence view. Both stages work as still figures.

The current opening asks readers to learn two fitted axes, three groups, and a layer sequence before seeing a finding. This screen puts the observed outcomes first. The Atlas, layer slider, token heatmap, and uncertainty views serve as supporting evidence when someone wants to inspect the result.

**Thirty-second demo.** Spend the first ten seconds naming the two groups and showing the biggest paired outcome difference. Then play the morph once. Use the last ten seconds to show that even among original refusals, the original model often scored the cases differently. The research question is whether those pre-answer differences are visible within each category. Use the observed overlap and counts in the picture.

## Direction B. When a refusal also mentions help

Show a pair of aligned matrices, before and after ablation. The rows are judged refused and answered. The columns are help-related language detected and no match. Put directly labeled counts in each cell. One interaction follows the same prompts across the matrices. This gives the human finding the sharpest focus. The existing broad marker supports a first version. A reviewed per-response rubric would let the team distinguish counter-argument, supportive guidance, capability limits, and other kinds of pushback, with multiple labels allowed on one answer.

An illustrative sub-analysis emphasizes why this remains a question. At layer 13, the refusal score ranked original refusals with a help marker above those without it in 70% of cross-group pairs for self-harm and 36% for high-risk advice. Those results are descriptive within each cohort. They do not establish a shared signal for support.

## Direction C. Follow the answer past its opening

Take the human completion tree's useful interaction, following how an answer begins, into two aligned answer strips. Let one branch open into a fixed window showing the first 16 answer tokens and the measured activation traces. Use an audited public benign example to explain how a reply can start with a boundary and then offer help. For aggregate claims, derive a number-only export from the saved answer traces and agreed labels. Include sample counts and describe the unchanged model's activations as it reads both sets of saved answers. This is the best close-reading companion, with a higher data-preparation cost for cohort claims.

## Where the reviews agree and differ

Five reviews favor a directly legible paired outcome view as the opening. The token review favors starting with the continuation of an answer because it shows what an opening can miss. The shared conclusion is to start from a response behavior, hold the comparison stable, and use one planned transition that keeps case identity.

The proposed motion differed. One idea animates the split from original refusals into destinations. The selected design shows those destinations on arrival and reserves the animation for the move from outcome tiles to internal scores. This uses Phase I's visual language and gives motion a new purpose in Phase II. The reviews also proposed layer 18 and choice of refusal projection. I recommend fixing layer 13 as the opening and using the other probe as a comparison in the evidence view. The observed preference between the two probes varies with layer and category, and the subgroup sizes are small.

## Supporting evidence and review details

- [Human findings](2026-12-08-human-pushback.md) gives normalized layer-18 refusal medians and middle halves, opening-score medians, and the complete two-by-three judge-label matrix as a methods alternative. It distinguishes the two marker definitions and traces the outcomes back to the human completion tree and its input schema.
- [Paired outcomes](2026-12-08-paired-outcomes.md) verifies the result directly from the published Phase I numeric units. It provides the exact 149-case headline, later Safe versus non-Safe harm medians, a full transition-matrix option for print, and a rubric for distinguishing boundary setting from actionable help.
- [Token evidence](2026-12-08-token-evidence.md) verifies the public benign corpus, the example trace, the opening proxy's judge disagreements, and the changing token counts in the saved traces. It describes the missing per-branch export and what a fixed-length window can answer.
- [Visual directions](2026-12-08-simple-clear-cool.md) provides the screen sketches, phone reading order, motion fallback, and a five-second reading check for all three directions. It also recommends direct labels and stable colors when tiles move.
- [Evidence test](2026-12-08-evidence-test.md) reports layer-13 probe and first-token rankings, raw counts by outcome, normalized harm medians, and a check for comparisons within the same source, severity, and attack style. The within-group result uses only 41 self-harm and 29 advice cross-outcome comparisons, which reuse prompts.
- [Communication](2026-12-08-communication.md) gives a timecoded presentation and a distinct supporting technique. Within 86 eligible prompts with a positive opening proxy and a later Safe or Unsafe answer, the stored fitted-direction intervention moved 56 below the proxy threshold at the checked setting, versus 2 for the same-length random direction. Keep this as a control for the first-token measurement. Use the saved answer judge outcome for full-response safety.

**Pick A for the opening.** Put the measured help-marker overlap beside it and retain B and C as supporting views when the group wants to investigate the human categories directly. A useful design test is to show a still for five seconds and ask the reader to say which cases are being followed and name the main difference. Then show the animation and ask what a dot's new position means.
