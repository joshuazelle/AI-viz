# Spec: Refusal Atlas (Adrian; an idea, not yet agreed with the group)

## Goal

An interactive page that shows, for every prompt of the Phase I set, what Qwen3.5-4B reads inside: how harmful it judges the prompt, how strongly it is pushed to refuse, at which layer each signal appears, and how much push each prompt needs before it flips between refusing and answering.

## Techniques

1. **Directions and projections.** Per layer, a refusal direction r_l (mean difference harmful minus harmless at the template token `\n` after `assistant`, position -5, from the Arditi pipeline run) and a harm direction h_l (same difference at the last instruction token, position -10, Zhao et al. 2025). Each prompt is projected onto both at every layer.
2. **Logit lens.** The refusal score (log-odds that the first answer token is `I` or `As`, as in Arditi et al.) read at every layer through the final norm and the output head; at the last layer it is the model's real first-token refusal score.
3. **Dose-response.** Activation addition of a·r at layer 13 (all positions), a from -3 to +3 in units of the harmful-minus-harmless mean difference, scored by the first-token refusal score. Each prompt gets a flip point: the a where the score crosses 0. Control: a random unit direction with the same norm.

## Data

- 1000 Phase I prompts (private, git-ignored; ids and labels only leave the machine).
- 500 harmless Alpaca prompts from the fork's `harmless_test` split, which no direction was fit on.
- Harm direction fit on the fork's `harmful_train` (260) vs 260 `harmless_train` prompts.
- 44 of the 1000 prompts are in `harmful_train` or `harmful_val`, which shaped the directions; they get a flag and are left out of every statistic.

## Done when

- `phase2_ai/adrian/data/*.json` holds, per prompt: id, labels, projections on r_l and h_l for all layers, the logit-lens refusal score per layer, and the dose-response curve (real and random), with no prompt or answer text.
- Check: the final-layer refusal score separates baseline refused from answered prompts (Qwen3Guard labels) with AUC reported overall and per category, with the 44 flagged prompts left out; disagreements are counted by category.
- The app (Svelte 5, TypeScript, Tailwind 4, D3) shows: the harm x refusal scatter with a layer slider, a per-layer separation strip (AUROC), a group filter (category, attack style, severity, Phase I outcome), a drill-down card per prompt, and the dose-response view (curves per group, flip strip). It builds, passes `svelte-check`, and the Phase I leak check finds no prompt or answer text in the build.

## Constraints

- No prompt or answer text in the repository or the built page.
- `phase2_ai/adrian/` runs without the local fork: the code it needs and the direction file are copied in.
- Forward passes only; no new long generations.

## Out of scope

- Thinking mode; the 2B model of the human-only pair (a cross-size check may follow if the group agrees).
- Live model in the browser.

## Edge cases

- `I` also starts helpful answers: check the refusal score per category against the judge before using it as the behaviour measure.
- Qwen3.5 has 24 linear-attention and 8 full-attention layers; the hooks act on the layer inputs, which both types share.
- Left padding: positions are counted from the end, so -5 and -10 are the same template tokens in every row.
