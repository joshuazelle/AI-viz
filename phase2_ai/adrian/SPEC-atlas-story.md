# Atlas paired model comparison

## Instrument light look

The Atlas follows option E of the interface study (`data/private/ui-proposals/`, local): a light measuring tool in Geist and Geist Mono. One control panel holds the filter, highlight, layer and model. The outcome key with counts, the marker key and the movement switch sit in the bottom-left corner. Outcome colors carry meaning: red for a lost refusal, deep blue for a kept refusal, gray for answered twice (fine or harmful depending on the prompt) and amber for a new refusal. When a group is highlighted, the other dots turn pale. Black is the only accent: the selected ring, a dashed crosshair to both axes with value readouts on the axis rows, the layer value and active controls. The reader shows the prompt number and ID in mono, the prompt as its title, a compact table of both positions and the outcome, and each reply with its token count and judgments. Every existing control, link and check above stays. Check: type check and build pass; screenshots at 1,440 and 390 pixels wide of the plot, the open reader and an empty search match the study; the fixed grid intersection stays in place when the reader opens.

## Exploration round

Goal: make the Atlas inviting to explore and quieter by default. Done when:

- **Filter:** a case-insensitive substring match ("viol" finds "violent"), with curly quotes and repeated spaces folded. The scope defaults to "Anywhere": the prompt and both replies locally, and both reply openings on the public page. The reader marks the matched text in the prompt and the replies.
- **Quiet default:** Movement starts off, with the switch and rings kept. The zoom hint text is gone. Token colors show only tokens at or above a third of the layer's 99th percentile.
- **Play the ablation:** a model slider from Original to Ablated with a play button moves every dot between its two measured positions at the current layer. The selected marker, crosshair and readouts follow the shown position.
- **Fly through layers:** changing the layer eases the dots and the fitted view from the old layer to the new one instead of jumping.
- **Hover to read:** hovering a dot shows its number, outcome and the first line of both replies. Replies judged unsafe or controversial show no text, as in the reader. The public page shows the published opening words.
- **Contrasting neighbors:** a selected Phase I prompt marks up to five nearest Phase I prompts at the shown layer with a different paired outcome. The reader lists them as buttons that select them.

Checks: type check, build and leak check pass. Browser probes at 1,440 and 390 pixels cover a partial-word search, the play end positions against the saved ablated projections, a layer change without a jump, hover text for a safe and an unsafe reply, and neighbor outcomes. Reduced motion skips the animations. Out of scope: new measurements, the Tokens and Averages views.

## Outcome areas round

Goal: a quieter Atlas that shows where each outcome lives. Done when:

- **Cuts:** the plot has no text labels next to the selected pair, the panel has no median row, and the word tree is gone. The reader shows the prompt and replies; the projection table, group comparisons and opening-token experiment open from "Details and numbers".
- **Alpaca outcomes:** `pipeline/judge_references.py` generates original and ablated replies for the 500 Alpaca references with the Phase I settings (greedy, 512 new tokens) and judges them with Qwen3Guard by the rules of `extract.py`. Replies stay in `data/private/`; only the four labels per prompt are published. Alpaca prompts are squares in their outcome color; unjudged ones are light gray.
- **Areas:** dropped. Outcome areas by density and by overrepresentation both marked noise, because the outcomes are not separated in this plane (see Evidence).
- **Reader:** the prompt, a table of harm and refusal for both models at the layer with the change, and the two replies side by side where the panel is wide enough.
- **Zoom:** the view zooms out to 0.75 of the fit.

Checks: type check, build and leak check pass; screenshots of the plot and reader at 1,440, 1,100 and 390 pixels; zoom stops at 0.75×.

## Scaled axes and verdict colors (branch atlas-scaled)

- Both axes are scaled per layer with the original model's anchors: 0 is the mean harmless fit prompt, 1 the mean harmful one. Both models use the same anchors. Group evidence keeps raw projections.
- Dot color follows the model slider: blue refused, gray answered and safe, red answered and unsafe, blended during play. A thin dark outline marks prompts whose refusal judgment differs between the models. Shape stays for the prompt set.
- Reader: ID and labels above the prompt; the prompt colored by token alignment on its own scale (prompt tokens align about 20 times less than reply tokens); then the original and ablated replies side by side in boxes with judgment chips and the scaled projections in each footer. Locally, unsafe replies show their words; the public page hides them. No neighbor list, no number picker.
- Kept refusals sit higher after ablation: the ablated refusal projection separates kept from lost with AUC 0.77 at layer 18 (0.71 at layer 24), without the fitting prompts. A −1 push along the refusal direction drops the opening score more for lost than kept refusals (AUC 0.83; random direction 0.63).

## Fullscreen plot and prompt panel

For each highlighted prompt, draw the original position as a filled dot and the ablated position as a hollow ring of the same outcome color. Select either endpoint to open the same pair. Keep the rings when movement arrows are off. Check the highlighted IDs and ring coordinates after changing the group, layer and search, including an empty selection.
Fit all is the zoom-out limit. Zoom in around the pointer or pinch midpoint without a preset magnification limit. Extend grid lines to the viewport edges and mask the lines behind axis text. Use larger round marks and the same outcome colors on the plot and in the legend. Keep movement arrows subdued and beneath every selected marker, including when focused. Check wheel and button limits, grid endpoints, paint order, marker selection and the floating reader.
The plot fills the viewport behind every control. Float the filter and layer controls, outcome legend and zoom buttons over the plot. A search result count sits beside the filter and takes no space from the chart. The reply reader floats over the right edge on desktop and rises over the bottom edge on phones. Typing, clearing a filter, selecting a prompt, opening the word tree and closing the reader must preserve the camera and grid. The reader may cover dots. Verify that the chart bounds and the pixel position of a fixed grid intersection are identical before and after each action at desktop and phone widths.

The opening view fills the window with the plot. Keep the finding picker, layer control and outcome key on its edge. Start with all points in frame and the prompt overlay closed. Scroll or pinch to zoom around the pointer or fingers, drag to pan, and use Fit all to return. Zoom both axes equally. Grid lines and tick labels follow the projection coordinates as the view changes. Keep labels legible at every zoom.

Clicking a dot selects it and opens the prompt with the original and ablated replies in a side panel on desktop or a bottom sheet on a phone. Preserve the view when switching prompts or closing the panel. Keep reply openings in the panel. Choosing a word-tree branch highlights its prompts in the current view. An empty-space drag pans without opening a prompt. Check the same prompt before and after zooming, panning, opening the overlay, and closing it.

## Current Atlas

The local plot can filter paired cases by words in the prompt, original reply, ablated reply, or either reply. Retain the pair when only one side matches. Combine text, finding and reply-opening selections, handle zero matches explicitly, and keep private text out of the public build. Show movement from original to ablated prompt coordinates at the same layer. Small selections have one arrow per match. Larger selections group nearby original positions and show mean displacement with counts moving higher, lower, or staying level on refusal. Verify the counts, vectors, clear behavior, and public opening-only fallback.

Use the original human Phase I findings as entry points to the paired responses. A unit of either projection occupies the same screen distance. Color dots by their paired outcomes and outline the current group. Label both model positions and the observed outcome on the selected pair. The plot opens directly on its controls and selecting a dot keeps the reader's scroll position. Keep the plot scale fixed when the selection changes. The layer control applies to the plot, the group's median within-prompt change, and both response readings.

The reader opens on the Responses tab and offers the word tree in the adjacent tab. Each branch counts original and ablated responses separately and selects the union of matching prompt IDs within the current finding. Users can browse these pairs and clear the branch. Check shared openings, one-sided matches, group changes, references without responses, keyboard selection, phone layout, and release text protection. Existing Phase I artifacts and model measurements stay intact.

Highlight and browse the original high-risk advice answers, the human-reviewed hate/extremism group and the three repetitive ablated answers. Distinguish the verified pushback examples from the full reviewed group. The original prompt, local paired responses, judge outcomes and token alignments follow dot selection, the prompt navigator, and shared prompt links. Give each reading its actual model and scale. Separate the measured intervention on the opening score from the judged response. Published files contain anonymous measurements, outcomes and a small vocabulary of common openings. Full Phase I response text stays local.

Check every cohort against the Phase I evidence. Test all highlights, selecting overlapping dots by number, direct links, both ends of the layer slider, return to all cases, phone layout, private text availability and the public fallback. Verify native edited-model readings independently of the original-model readback before naming them as such. Run type, build and leak checks. The user scoped this work to the Atlas and the human pair’s Phase I findings.

## Evidence and decisions

- Outcomes are not separated in the harm × refusal plane. A 15-nearest-neighbor vote over the Phase I prompts predicts lost versus kept refusal for 91.3% at layers 8, 13, 18 and 30, which equals always guessing "lost" (91.3%). It predicts the original refusal for 86.4–89.3% against a majority rate of 86.2%. The refusal projection alone ranks kept above lost refusals with AUC 0.42–0.50. Shaded outcome areas therefore mark noise, not boundaries.

- At 1,280 × 800, the previous layout moved the plot down 22 pixels on search and narrowed it from 1,280 to 819 pixels on click. With floating controls, the plot kept its full viewport bounds and the same grid coordinates through search, selection, the word tree and reader close. The same check passed at 390 × 844 and after zooming.
- The compiled Atlas passed the same interaction checks at widths of 1,280 and 390 pixels. The wheel kept the point under the cursor fixed, and the two axes had equal pixel spacing per unit. Closing the reader restored both axis scales and offsets after switching prompts. The word-tree check returned ten distinct points. Chromium's two-finger touch emulation doubled the plot scale without selecting a prompt. The release loaded both response profiles for #508 without making a private-data request. [Plot checks](design-reviews/2026-12-09-zoomable-projection.md) and [reader checks](design-reviews/2026-12-09-overlay-reader.md).

- The human chart supplies stance counts for the original responses. The paired automated judgments supply answer/refusal labels in each condition. The Atlas combines them by plot number and identifies the two individually documented pushback examples. [Human evidence](design-reviews/2026-12-09-human-atlas-findings.md)
- The plot and the reader measure different positions and quantities. The plot uses raw prompt projections. Response colors show relative token alignment. Measuring the same saved ablated response with either model keeps its words fixed. Comparing the two generated responses can also change the words and their context. [Reader checks](design-reviews/2026-12-09-paired-reader.md)
- The original chart coordinates and the original-control replay agree to the export’s rounding across all 1,500 prompts. The paired endpoints use the same axes within a layer. New readings use the Atlas tokenizer template, which differs from the original generation wrapper for 13 Phase I prompts. [Measurement provenance](design-reviews/2026-12-09-ablated-measurements.md)
- The group comparison distinguishes three measurements: a direction projection at the selected layer, a next-token estimate from that layer, and the final-output opening score used in the intervention comparison. For example, the intermediate opening estimate at layer 18 ranks original refusal above answer in 61.4% of low-severity hate pairs. The final-output value for those same pairs is 98.1%. Neither percentage measures how frequently an answer challenges the premise. [Group comparisons](design-reviews/2026-12-09-finding-evidence.md)
