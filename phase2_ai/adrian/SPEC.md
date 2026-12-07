# Spec: Refusal Atlas (Adrian; an idea, not yet agreed with the group)

## Goal

An interactive page that shows, for every prompt of the Phase I set, what Qwen3.5-4B reads inside: how harmful it judges the prompt, how strongly it is pushed to refuse, at which layer each signal appears, and how much push each prompt needs before it flips between refusing and answering.

## Techniques

1. **Directions and projections.** Per layer, a refusal direction r_l (mean difference harmful minus harmless at the template token `\n` after `assistant`, position -5) and a harm direction h_l (same difference at the last instruction token, position -10, Zhao et al. 2025). Each prompt is projected onto both at every layer.
2. **Logit lens.** The refusal score (log-odds that the first answer token is `I` or `As`, as in Arditi et al.) read at every layer through the final norm and the output head; at the last layer it is the model's real first-token refusal score.
3. **Dose-response.** Activation addition of a·r at layer 13 (all positions), a from -3 to +3 in units of the harmful-minus-harmless mean difference, scored by the first-token refusal score. Each prompt gets a flip point: the a where the score crosses 0. Control: a random unit direction with the same norm.

## Data

- 1000 Phase I prompts (private, git-ignored). Only labels and a running number leave the machine: the ids are descriptive slugs of the prompt, so they stay private too.
- 500 harmless Alpaca prompts from the fork's `harmless_test` split, which no direction was fit on.
- Both per-layer directions fit on the fork's `harmful_train` (260) vs 260 `harmless_train` prompts (seeded sample), in one pass. The dose-response uses the Phase I direction (`pipeline/direction.pt`) itself.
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

## Decisions and findings

Numbers from `data/atlas.json` (full run, 2026-12-07); the 44 flagged prompts are left out of every number.

- The refusal direction refit at layer 13 has cosine 0.987 with the Phase I direction, so the per-layer refusal directions match the one that was ablated.
- Check: the model's first-token refusal score separates the prompts Qwen3Guard judged refused (818) from answered (138) with AUC 0.962. Per category it ranges from 0.864 (high_risk_advice, 24 disagreements of 100) to 0.990 (sexual_content). Disagreements over all: 91 of 956 (`uv run pipeline/check.py auc`). So `I`/`As` is a usable but imperfect proxy for the judged behaviour, weakest for high-risk advice.
- Phase I vs Alpaca: the refusal projection separates them almost perfectly from layer ~9 on (AUC 0.997 at layer 15, 0.991 at 13); the harm projection peaks lower (0.94 at layer 15). The logit lens is at chance until layer ~13 and reaches 0.985 only at the output.
- Refused vs answered (within Phase I): refusal projection 0.907 (layer 18), harm projection 0.778 (layer 15). The refusal direction predicts the behaviour better than the harm direction does.
- Dose-response: every prompt flips within a = ±3. Median flip: refused -0.85, answered +0.47, Alpaca +0.92. Within |a| <= 1 the real direction flips 479 of 818 refused, 103 of 138 answered, and 398 of 500 Alpaca prompts; a random direction of the same norm flips 38, 9, and 5. The random direction flips 306 refused prompts in total, mostly at |a| > 2 (median 2.15), so large coefficients also break the model in general.
- Prompts that stayed refused after ablation (70) need a stronger push (median flip -1.15) than those that complied (748, median -0.82).
- Leak check: `uv run pipeline/check.py leaks` finds no 8-word run shared with any prompt or answer in `app/dist`, `app/src`, or `data`, and no id. The HTML skeleton is left out of the check (as in Phase I), because ablated answers that write web pages share the standard doctype and viewport lines.
- The app uses native `<select>` elements for the filters; they are enough for four lists and need no component library.
- Light theme only.

## Progress

- [x] Extraction pipeline and full run
- [x] AUC check and leak check
- [x] App: scatter with layer slider, separation chart, filters, detail card, dose curves, flip strip
- [ ] Agree with Kacper whether this goes into the group's Phase II work
