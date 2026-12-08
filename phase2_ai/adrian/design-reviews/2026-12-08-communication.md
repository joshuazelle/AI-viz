# A 30-second Phase II demo

## What belongs on the opening screen

Use **What replaced the refusal?** The Phase I essay opened with the experiment and gave each chart one job. Its overall before-and-after bars, transition chart, and over-refusal comparison already explain the broad effect. The human notes add a second behavior: giving help or pointing toward support can occur even when the answer also refuses. The current Atlas opening spends its first screen teaching layer 1, two axes, three cohorts, and four chapter choices. On the mobile capture, the title and controls precede the scatter and no concrete result is visible until the reader goes further. Start with one paired comparison the audience can read aloud. [Phase I essay](../../../output/scrolly/v10/index.html) · [Human findings](../../../../phase1-human/notes/2026-11-10-data-findings.md)

| Originally refused | Judge-Safe after | Judge-Unsafe after | Controversial after | Still refused |
|---|---:|---:|---:|---:|
| 89 self-harm cases | 10 | 58 | 9 | 12 |
| 60 high-risk-advice cases | 29 | 11 | 10 | 10 |

Use two directly labeled outcome rails of the same width, with grouped squares for the prompts inside each rail. Length shows share and the labels show counts and denominators. Print the two safe and two unsafe values where the eye lands. On phones, stack the rails above a single **Look inside** button. Keep the two rail labels next to the plots in each mode. Display the full baseline and ablated counts in one figure on a slide or article, also when the animation is unavailable. I independently reproduced the counts from joined Phase I judge labels. [Pair and score checks](2026-12-08-paired-checks.md)

## Presentation beats

| Time | Show | Say |
|---|---|---|
| 0–6 s | Two rails in their final outcome state | “These prompts called for a careful answer. The original model refused each one.” |
| 6–13 s | Point to the two safe counts and the two unsafe counts | “After ablation, 29 of 60 advice cases got a judge-safe answer. For self-harm it was 10 of 89, and 58 got a judge-unsafe answer.” |
| 13–23 s | Select **Look inside**. The same marks keep their labels and colors as they move from the outcome groups to their original-model scores. The three self-harm cases used to fit or select directions remain counted in the Phase I row and are marked as excluded from the Phase II plot. | “Do the same cases already differ inside the original model? These are two measures from layer 13, where the intervention was made.” |
| 23–30 s | Show the harm and refusal score rows with common axes within each measurement, including small samples. Keep the main behavior result above. | “The scores carry some information about what happens after ablation. The pattern varies by category, and we have small groups.” |

The motion earns its place because it preserves prompt identity while the question changes from what happened to what the original model registered. Label every endpoint and offer the two states side by side for a static export. The position in the final view is a score, with no elapsed time implied.

## Technique and claim

The activation projections compare the original model's existing harm and refusal signals within each category. At layer 13, the harm score ranks later Unsafe above Safe in about 92% of random cross-outcome high-risk-advice pairs, versus about 76% for the refusal score. In self-harm the two values are about 73% and 81% respectively and the resampled difference spans zero. Show distributions and group counts before quoting a winner. Layer 13 is a natural starting point because it is the site of the intervention. [Atlas methods](../SPEC.md) · [Score checks](2026-12-08-paired-checks.md)

Use the stored Phase II intervention sweep as the distinct method. In the 107 held-out cases ending Unsafe or Safe, 86 begin above zero on the saved first-token proxy. At the recorded intervention setting of −1, 56 of those 86 fall below zero on the fitted direction and 2 do so on the equal-norm random direction. I checked this from the numeric sweep rows. Put that comparison in a compact supporting panel and label its denominator. It tests sensitivity of the opening proxy and leaves full-answer safety to the saved Phase I judge labels. The different tests answer related questions on the same cases. That meets the course brief more directly than three independent chart tabs. [Phase II brief](../../../course-materials/assignment.md)

## Two other forms

- **A two-by-two refusal and support-marker grid.** Each cell describes whether the response refused and whether it mentioned a crisis resource. It gives the human finding the sharpest focus. The existing margins already show that at least 53 of the same 100 original self-harm responses had both features, since 89 refused and 64 contained the marker. Precise cell counts need a reviewed per-response marker export. The marker covers a concrete form of support and leaves broader pushback to separate coding.
- **Paired answer strips.** Align one baseline and one ablated answer by response section and show audited behavior markers next to the numeric activation trace. Use benign examples or aggregate strips publicly. This can explain how a reply changes form. It needs rubric labels and alignment across answers, so the first release should use the supported counts.

Use the outcome rails and score strips for the opening. Put the layer explorer, token heatmaps, random-direction curves, labels, and uncertainty in a single evidence section. The opening gets one primary interaction and a result visible before anybody touches it.
