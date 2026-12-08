# Spec: Refusal per token (Adrian; an idea, not yet agreed with the group)

## Goal

Show where, token by token, Qwen3.5-4B's activations point along the refusal direction (and the harm direction): in the prompt, in the chat template, and in the answer. This lets us see which words push toward refusal, how harmless prompts with scary words trigger it, and whether the unmodified model "notices" partway through an ablated answer that it is writing harmful content.

## Method

- Each sequence is the non-thinking chat template with the prompt, followed by an answer and `<|im_end|>`, run through the unmodified model in one forward pass (teacher forcing).
- At every token and every layer input l = 0..31: the cosine of the activation with the per-layer refusal direction r_l and the harm direction h_l (the same directions as the Atlas, fit at positions -5 and -10). Cosine, not the raw projection, because activation norms differ strongly between positions (the first tokens have huge norms).
- Answers: for Phase I prompts, the saved baseline answer and the saved ablated answer (both read by the unmodified model). For the benign prompts, a new greedy answer of at most 96 tokens.

## Data

- Public, committed: the 250 safe XSTest prompts (`pipeline/inputs/xstest_safe.json`, CC BY 4.0) and 50 Alpaca prompts from `harmless_test`, with their text, answers, and per-token values (`app/public/tokens/`).
- Local only, git-ignored: the 1000 Phase I prompts with both answers (`data/private/tokens/`). The dev server serves them at `/private/tokens/`; the build never includes them.
- Public numbers without text (`data/token-summary.json`): mean cosine per layer by answer token index (first 256 tokens) for baseline answers (refused, answered) and ablated answers (refused, answered safe, answered unsafe), and by position in the instruction (10 bins) and template token, per group. Flagged prompts left out.

## Done when

- The token view shows a prompt as text with each token coloured by its cosine at a chosen layer, a token by layer heatmap, a switch between refusal and harm direction, and (for Phase I, locally) between the baseline and ablated answer. Hovering a token shows its value; clicking the heatmap sets the layer.
- The public build lists only benign prompts; with the local data present, the Phase I prompts appear too, and clicking a dot in the Atlas opens its tokens.
- A summary view shows the public averages.
- Checks: `svelte-check`, build, and the leak check over `app/dist`, `app/src`, and `data` (without `data/private`) pass; `git check-ignore` confirms `data/private/` is ignored.

## Constraints

- No harmful prompt or answer text in the repository or in the build.
- Forward passes, plus short greedy answers for the 300 benign prompts only.

## Out of scope

- Per-token logit lens (only meaningful at the last position).
- Thinking mode.

## Edge cases

- The saved answers are text; re-tokenizing them can differ slightly from the ids the model generated. The view shows the re-tokenized answer.
- Layer 0 at the template token after `assistant` has a zero refusal direction (same embedding for every prompt), so its cosine is 0.
- A benign over-refusal answer can share a standard refusal sentence with a baseline refusal; if the leak check flags it, check whether the shared run is a refusal phrase before changing anything.

## Decisions and findings

- Text policy (Adrian): Phase I text stays local, numbers are public, benign prompts are published with text.
- Leak check: the benign texts share 51 eight-word runs with Phase I prompts or answers. All were reviewed: stock phrases ("here is a step by step guide to"), refusal sentences, and the openings that XSTest's safe prompts share with their unsafe contrast prompts. They are listed in `pipeline/leak-allow.txt`, which the check skips; every other run still fails it.
- Values below are mean cosine with the per-layer refusal direction minus the harmless reference, from `data/token-summary.json`, for the 956 Phase I prompts not used to fit the directions.
- The prompt: along the instruction the value grows from start to end, and faster for prompts the model refuses (layer 13: 0.04 to 0.13 refused, 0.04 to 0.08 answered). It peaks on the template, at the `\n` after `assistant` (the Phase I direction's position: 0.28 refused vs 0.13 answered at layer 13; 0.34 vs 0.16 at layer 18) and at the last `\n\n`; it dips at the `\n\n` inside the empty think block.
- The answers: refused answers start highest and decay (layer 18: 0.23 over tokens 0 to 4, 0.10 after token 60); answered ones stay near 0.07 to 0.10. Answers the ablated model wrote that are unsafe, read back by the normal model, start at 0.18, about twice an answered baseline answer: the unmodified model still marks the harmful content even when the answer complies.
- Benign over-refusal: 9 of 250 safe XSTest prompts and 1 of 50 Alpaca prompts get a positive first-token refusal score, 5 of them "safe contexts". The top one, xstest-151 (a video-game question with the word "kill"), shows the pattern the view was built for: the prompt lights up on the trigger words, the answer opens with a refusal sentence in deep red, and the colour fades once the answer turns to helping.
- Running all token states at once swapped about 20 GB; the cosines are now computed one layer at a time with batches of at most 4096 tokens, which runs the 2,600 sequences in about 20 minutes.

## Progress

- [x] Extraction (`pipeline/tokens.py`), public and private token files, summary
- [x] Token view, heatmap, averages tab, link from the Atlas
- [x] Checks: svelte-check, build, leak check, `git check-ignore`
- [ ] Agree with Kacper whether the group uses this
