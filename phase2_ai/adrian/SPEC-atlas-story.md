# Refusal Atlas story

The Phase II Atlas opens with a guided reading of the existing results. A reader follows the same prompts across selected layers, sees where the two signals overlap, and checks how well each signal ranks refusals against answers. The last chapter leads into the filterable Atlas. Tokens and Averages stay reachable in the main navigation.

The story uses only the existing public atlas data and excludes flagged prompts. The scatter holds its axes fixed across story chapters. The ranking comparison uses Phase I scores and judge labels and describes the association between each signal and those labels. Model runs, data exports, and Phase I pages are outside this change.

Check the forward and backward scroll sequence, chapter buttons, reduced motion, narrow and wide layouts, explorer handoff, filters, point selection, and the other tabs in the browser. Run the existing type, build, and leak checks.

The story opens at layer 1 and compares it with layers 15 and 18. The public data shows refusal scores separate Phase I from Alpaca with an area under the ROC curve of 0.997 at layer 15, up from 0.859 at layer 1. At layer 18, a narrow harm-score band includes 180 refused and 31 answered prompts, with median refusal scores of 0.75 and 0.49. The last chapter moves the same Phase I prompts into two percentile lanes and switches between the harm and refusal rankings. At that common layer, the areas under the curve are 0.772 for harm and 0.907 for refusal.

On phones, the chart follows the introduction and then stays in view above the chapters. The chart scales with available height. Chapter buttons also work when motion is reduced. The explorer opens at the story’s final layer and keeps its filters and selection when the reader visits another tab. The [merged design review](design-reviews/2026-12-08-summary.md) records the data and interaction choices.
