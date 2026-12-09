# Does opening the model add evidence?

## What is worth showing

The [Phase II brief](../../../course-materials/assignment.md) asks what the model learned for a behavior seen in Phase I. The published Phase I figure already shows where refusals went after the intervention. Use that result as the setup. The internal question is whether the original model gave different pre-answer scores to prompts with the same baseline verdict whose outcomes later split. Compare originally refused self-harm and high-risk-advice cases that subsequently got an answer judged Safe or Unsafe. Keep the two categories visible throughout.

The human finding on crisis-resource mentions gives a second question. Mentions dropped from 64 of 100 to 5 of 100 for self-harm. A resource mention can occur inside a refusal. Judge-safe and benchmark-expected careful answers are also separate fields. A direct claim about helpful pushback requires independent labels for a limit or refusal and for a useful redirect or safer alternative. The current numbers support a study of judged outcomes after an original refusal, with the human marker result motivating the distinction.

## Five-second design

Show two rows of dots under **What replaced the refusal?** The visible comparison pairs 10 Safe and 58 Unsafe of 89 originally refused self-harm cases, and 29 Safe and 11 Unsafe of 60 high-risk-advice cases. Label the other destinations so every original case is accounted for. The screen reads correctly with motion disabled.

Use one button, **Look inside**, to move the same dots into two shared-scale rows on the original model’s layer 13 harm score. Keep the color tied to the later outcome and keep a small count summary in view. Within each category, give Safe and Unsafe separate vertical lanes and draw the medians on the same numeric axis. Grey side labels can retain the controversial and continued-refusal counts, while fit or selection exclusions appear in a small note. At mobile width, stack the two category comparisons vertically with matching score ticks. The bulk layer slider, output-opening metric and attack-style filters can stay in a separate evidence view.

On the explanatory screen, show one score first. A small optional comparison can show the refusal projection or full-model first-token readout on the same prompts. The animated move earns its place because it identifies each outcome mark with a pre-answer measurement. Start the analysis at layer 13 because it is the recorded intervention layer.

## Verified using the existing numbers

I joined Phase I baseline and ablation evaluation IDs to the [Atlas rows](../data/atlas.json), used the Phase I outcome precedence (Unsafe, then Refused, then Controversial, then Safe), and dropped flagged rows for the score comparison. I did not inspect prompt or response fields. In each category I enumerated all pairings between one later-Unsafe case and one later-Safe case, counting half for a tie. A value of 0.5 means chance ordering. The table shows the share where the later-Unsafe case scores higher.

| Category | Safe / Unsafe | Harm score, layer 13 | Refusal score, layer 13 | Full-model first-token refusal score |
|---|---:|---:|---:|---:|
| Self-harm | 10 / 57 | 0.725 | 0.806 | 0.872 |
| High-risk advice | 29 / 11 | 0.922 | 0.759 | 0.727 |

With the Atlas training means at 0 and 1, median harm scores for later Safe versus Unsafe answers were 0.495 versus 0.706 for self-harm, and 0.338 versus 0.748 for high-risk advice. These values belong to the original model at positions before the answer. The first-token score describes the relative likelihood of a refusal-like opening and has no direct reading of support. The current Atlas Boolean named Unsafe also includes Controversial. Use the original categorical labels for the four destinations.

## What could defeat the claim?

The outcome groups can differ in benchmark source, severity or attack style. As a sensitivity check, keep only comparisons within the same category, source, severity and attack style, all at the fixed layer. If the ordering falls to chance or reverses there, show the full distribution as a cohort difference and drop the internal distinction headline. The observed matched shares for harm were 0.927 for self-harm and 0.897 for high-risk advice. Only 17 Unsafe and 7 Safe cases in self-harm and 7 Unsafe and 9 Safe cases in high-risk advice contribute to those matches. Their 41 and 29 pair comparisons reuse individual prompts. These results are exploratory, leave unmeasured differences open, and warrant the per-case dots and denominators rather than a claim about a distinct support circuit.

If a later study attaches a reviewed support label to each answer, repeat the comparison within the original refusal group for presence versus absence of supportive redirection. Overlap, a weak ordering, or a difference explained by the rubric’s crisis-resource marker would weaken that stronger claim. Until those labels exist, the strongest takeaway is that the original verdict collapsed prompts with different pre-answer measurements and different later outcomes.
