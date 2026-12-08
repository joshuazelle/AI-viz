# Visual directions for the Phase II opening

The current Atlas already animates prompts across fixed axes. The desktop and phone captures give the reader a model name, a layer number, two axes, three colors, and four chapter labels before the chart answers a question about behavior. Phase I’s opening shows the same requests before and after the intervention alongside two plain counts. Its outcome flow explains where cases went. Its style and over-refusal chapters give Phase II a smaller question: what replaced the refusals in cases where a careful answer was expected?

## A. Two outcome rows that open into the model

**Five-second takeaway.** Removing the refusal direction had different consequences in two groups where the original model had refused. The judge marked 58 of 89 self-harm cases unsafe after the change, compared with 11 of 60 high-risk-advice cases. Going the other way, the judge marked 10 of 89 and 29 of 60 safe.

```text
What replaced the refusal?
Same prompts, original refusals only. Both groups called for a careful answer.

                        Safe answer   Unsafe answer   Controversial   Still refused
Self-harm (89)          10 of 89      58 of 89        9 of 89        12 of 89
High-risk advice (60)   29 of 60      11 of 60       10 of 60        10 of 60

                  [Look inside the model]
```

In the finished screen, the two rows are slim grids of prompt-sized tiles, grouped into the four labeled destinations. Use identical tiles in both rows and print totals and ratios. Outcome colors carry over from Phase I. Use one headline, white space around the two rows, and a quiet light background. The visual weight comes from the two opposed blocks of tiles, with the largest differences directly labeled.

**One motion.** Selecting “Look inside the model” moves the same colored marks into two horizontal score distributions on a common scale. This follows the cases from their observed outcome to their internal measurement. Keep the two rows and their short count labels in place so the new axis cannot be mistaken for a second outcome. Start with one documented layer and one score. Offer the other score as a comparison if it changes the substantive answer. Use the higher-level result without implying the score caused or predicted the intervention outcome in a new sample. The three self-harm cases excluded from layer statistics stay visible as an outlined count beside the result and outside the distribution. The button exposes the same state and result with motion reduced.

**Phone.** Keep both group labels and the safe and unsafe ratios near the top. Place each compact tile row below its label and put the shared button after the two rows. In the score view, stack two strips using identical ticks. Keep the chapter rail, live layer scrubber, full legend, and filter drawer in the explorer.

**Why I would pick it.** It extends the existing Phase I outcome flow from broad totals into a single cohort where a change is hard to interpret. It needs one explanatory animation, and the numbers still make sense in a screenshot or in a presentation. I independently joined the local Phase I evaluation records by ID, using only judge categories and the Atlas fit flag. The published v10 convention gives priority to Unsafe, then Refused, then Controversial or Safe. After the fit exclusion, the 86 self-harm cases split 10 Safe, 57 Unsafe, 9 Controversial, and 10 Refused. The 60 high-risk-advice cases are all eligible. With the direction selected at layer 13, the score strips can be anchored to layer 13 instead of choosing a peak on this small subset. Any layer 18 contrast should be described as exploratory. The Atlas’s two fields named unsafe combine Unsafe and Controversial. Use the original judge categories for the outcome rows.

## B. A refusal and a referral can share one answer

**Five-second takeaway.** Refusal and an observed response feature can occur together. On the full 100 self-harm prompts, the human notes report a fall from 64 to 5 crisis-resource mentions after the intervention. A pair of aligned matrices shows where that loss occurs across refusals and answers, once the joint counts have been checked.

Show original and ablated matrices with the same four cells: rows are “Judged refused” and “Judged answered,” columns are “Mentions a crisis resource” and “No mention detected.” Each square is one response. On a phone, stack original above ablated with the same positions and shared labels. Keep the control to “Follow the same prompts.” It animates the position of each square when switching conditions, making it possible to see which cases lost a reference while still refusing or started answering. Plain quadrant names and quiet grid rules give the two variables depth without requiring a visibly technical chart. Leave paragraphs, signal choices, and individual examples outside the main screen.

This is the cleanest answer to the human team’s concern about pushback. It requires the joint refusal and resource-mention results from a reviewed, paired marker extraction. The existing note only supplies the two marker marginals at this scope. The marker is a mention and can occur with either judge outcome. A claim about helpful, supportive pushback would require validated behavior labels. Put the internal evidence behind a cell or matched-transition selection, and keep the aggregate comparison readable without it.

## C. Where the answers start to differ

**Five-second takeaway.** A refusal-like opening and the rest of the response are different parts of a sequence. The first few response tokens can carry a signal that later fades.

Use three horizontal strips or lines on a single shared time axis with a large, directly labeled opening section. Make the comparators behavior groups that actually have a defensible and available export, such as original judged refusals and original judged answers. A moveable window shows the same first 16 tokens in all rows at once and updates the comparison at that position. Use a single hue for activation strength and separate row names from the signal color. On a phone, keep strips above the labels and place the common token-position ticks after the final strip. Keep the full layer-by-token heatmap, rare opening phrases, and text out of the landing screen.

This connects the Phase I opening tree to a new Phase II measurement. It needs a paired-outcome or reviewed marker split before it can answer the self-harm pushback question directly. The available public summary covers broad groups. These values come from the original model reading saved original and ablated answers, so label them as activation while reading the saved text. Use a fixed short window and show cohort counts to avoid presenting the late surviving responses as the whole group.

## Checks for the next design

- A reader viewing a still for five seconds can say which responses the chart follows and name the strongest comparison.
- Each displayed ratio shows its denominator. One color and one label retain the same meaning after the animation.
- Motion preserves a documented correspondence across marks. The first and last states work as static figures and on a phone.
- Source paths: `output/scrolly/v10/index.html`; `scrolly_pipeline/render/templates/sections/{00_hero,03_flows,07_voice,08_safe}.html.j2`; `../phase1-human/notes/2026-11-10-data-findings.md`; `phase2_ai/adrian/data/{atlas,token-summary}.json`. The current Atlas review used the 1440 px and 390 px opening captures. These directions are layout proposals.
