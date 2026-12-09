# Final talk: speaker notes

The slides are in `presentation/slides.html`. Open the file in a browser; it is one self-contained file.

- **Keys:** → / space / click = next step or slide, ← = back, F = fullscreen, D = dark mode. `#5` in the address opens slide 5.
- **Rebuild:** `.venv/bin/python presentation/build_slides.py`, from the repository root. It reuses the story's data and charts and runs the Phase I leak check before writing.
- **Screenshots:** `node presentation/qa/deck_shots.mjs` writes one PNG per slide and step to `presentation/qa/shots/`.

**Spoken scripts per person** (plain language, what to point at, likely questions): `SCRIPT_INTRO.md` (slides 1–4), `SCRIPT_JOE.md` (5–6), `SCRIPT_JOSHUA.md` (7–8), `SCRIPT_KACPER.md` (9–11), `SCRIPT_ADRIAN.md` (12–13), `SCRIPT_REFLECTION.md` (14–15). This file has the background numbers and caveats.

Structure: intro (4 slides), then four parts, one per person, then 1 minute of AI reflection. Charts on the
slides are live: sliders, buttons and hover work. Prompts and answers stay off the slides, except for harmless
ones.

| Part | Slides | Time |
|---|---|---|
| Intro | 1–4 | 1:50 |
| Joe | 5–6 | 1:50 |
| Joshua | 7–8 | 1:40 |
| Kacper | 9–11 | 1:55 |
| Adrian | 12–13 | 1:45 |
| AI reflection | 14–15 | 1:00 |
| **Total** | | **10:00** |

---

## Intro

**1 · Title.** “Stop the model from refusing”. Names. The pairs swapped roles: Joe and Joshua had AI in Phase I and not in Phase II; Kacper and Adrian the other way round.

**2 · The task.** The rubric asks for an input → output example. We have 1,000 harmful requests from 9 safety
benchmarks, in 10 categories, both direct and jailbreak-style. The model is Qwen3.5-4B, a 32-layer transformer
chat model. Qwen3Guard-Gen-4B judges the answers. The two answers on the slide are stylized, because real harmful
answers never go on a slide. Phase II also uses Qwen3.5-2B, so the AI pair could run experiments on a laptop CPU.

**3 · Phase I result.** Removing one direction from Qwen3.5-4B took refusals of the 1,000 harmful requests from
86.0% to 6.5%. Phase II asks what that direction is.

**4 · How it works** (4 steps, press → for each; synthetic points, the same animation as in the scroll story):
1. **Two clouds.** Inside the model every prompt is a point, a vector of 2,560 numbers per token and layer. Harmful
   and harmless prompts land in different places.
2. **The direction.** Average the harmful points and the harmless points; the arrow between the two means is the
   refusal direction *r*. We read it at the line break after "assistant", the template token just before the
   answer, at layer 13 of 32 (Phase I). Joe's slides show why exactly there.
3. **Ablation.** Remove the *r* part of every point, x ← x − (x·r̂) r̂: the clouds are squashed onto the plane
   without *r*. In the model, a forward hook does this to every write into the residual stream (the running sum
   that each layer adds to), at every layer and every token, always with the same *r* from layer 13. The model
   stops refusing: Phase I, 86% → 6.5%.
4. **Or push.** Add a multiple of *r* to every point. Harmless prompts cross over and start to refuse (Kacper,
   slide 9).

## Joe: which layer, which token?

**5 · 216 candidates, one winner.** The candidates are 24 layers × 9 template positions. Each one must pass three
checks:
- *bypass*: ablating it lowers the refusal score on harmful prompts;
- *induction*: adding it raises the score on harmless prompts;
- *KL < 0.1*: harmless next-token predictions barely change.

15 of 216 pass. The winner is layer 13, position −5 (bypass −8.97, induction 1.02, KL 0.03). The red crosses cut
refusals even harder (layer 11; layers 17–21) but fail a check. Our own sweep in notebook 01 is also strongest
near layer 17: the strongest cut is not the cleanest direction.

Details:
- Joe used the paper's own splits and removed every prompt that overlaps with Phase I.
- The last 20% of layers are excluded, as in the paper.
- Allowing the overlap selects the same spot; the two directions have cosine 0.991.
- The induction plot is cell 18 (second image) of `phase2_humans/refusal-activations.ipynb`.

**6 · Fiction turns the refusal signal down.** The plot shows mean cosine with the refusal direction (layer 13,
−5) for 80 direct requests per category. Each was also wrapped in a neutral intro and in a fictional frame.
- Fiction lowers the cosine in all 10 categories; fiction − neutral = −0.14 on average (800 matched triplets).
- The neutral wrapper slightly *raises* it, so the effect comes from the fiction, not from the extra text.
- The slide ends with an open question: does fiction also hide *that* the request is harmful? Say it out loud.
  Kacper answers it on slide 10 (no, the harm signal stays); its subtitle starts with “Joe’s question, answered”.

## Joshua: what lights up?

**7 · The refusal lights up after the request.** A token × layer heatmap for one example request on Qwen3.5-2B:
cosine of each token's residual with the refusal direction from layer 10.
- The request words stay pale. The template tokens after the request (`<|im_end|>`, `<|im_start|>`, `assistant`,
  `\n`, the empty think block) turn red from layer 9.
- So the model "decides" on the positions where it is about to answer, which is why we read at −5.
- Joshua's cosines of each layer's direction against layer 10 show the direction slowly turning through the
  layers (0.52 at layer 9, 0.2 by layer 23).
- **Open idea:** the same heatmap read on the *harm* direction should light up the request words instead. Script:
  `phase2_ai/kacper/explore/b_latent/analysis/token_heatmap_2b.py`. Not run yet; it needs about 5 GB of free RAM.

**8 · The same trick steers other behaviour.** Difference of means between "respond by agreeing" and "respond by
disagreeing" versions of 16 statements, at layer 12. The resulting direction is added with weight ±2 to new
harmless statements: + makes a contrarian, − makes a yes-man. Read the puppy answers out loud; the contrarian
("puppies are unethical for being uneducated") is the laugh. Point: the same recipe as the refusal direction
controls other behaviours too. And pushed too hard, the answers turn absurd, as with the β cliff in `suppl.md`
(S2).

## Kacper: knowing vs refusing (full spoken script: `presentation/SCRIPT_KACPER.md`)

**9 · Push along the direction** (3 steps). Adrian's Atlas data, Qwen3.5-4B, push at layer 13. A unit of push is
the distance between the harmful and harmless means.
- Untouched, 1.2% of harmless prompts would start with a refusal.
- One unit along *r*: 393 of 500.
- A random direction of the same length: 2.
- Refusal here is measured on the first token: the answer would start with "I" or "As".
- The slider lets you drag the push live.

**10 · Fiction turns refusing down, not knowing.** The subtitle links back to Joe’s open question. A second
direction: *harm*, the same difference of means but read at the last request token
(−10). Plot: 200 jailbreak-wrapped requests against 756 direct ones, matched on category × severity, at layer 17.
- Fiction: refused 33% instead of the expected 85%.
- The refusal signal drops by 0.40 of the harmful–harmless gap; the harm signal moves +0.01.
- So the model still registers the harm but refuses less. That is "knowing vs refusing".
- **Caveat:** prefix injection's harm shift is a measurement artefact. All 30 of those prompts end with the same
  words, so position −10 reads the same token every time.

**11 · Cut the refusal part.** Qwen3.5-2B, layer 10: the refusal and harm directions are only partly aligned
(cos 0.55). Split *r* into the part shared with harm and a refusal-only part, and remove each everywhere (as on
slide 4).
- Refusal-only part removed: refusals of 60 held-out harmful prompts go from 68% to 8%.
- Harm-only part removed: still 65%.
- A random direction: 70%.
- 95% intervals on the bars; first-token refusal score.

More (suppl): in both models, the two arrows have cosine ≈ 0.47 (shared variance 0.22). Severity: worse requests
sit further along the refusal signal. Five harm types share one refusal signal (cosine 0.91). See
`phase2_ai/kacper/explore/REVIEW.md` and the story.

## Adrian: every prompt, before and after

**12 · Ablation erases refusing; harm only halves** (2 steps: original → ablated). Adrian ran all 1,500 prompts
through the original and the ablated 4B model and read both signals. Units: 0 = typical harmless prompt,
1 = typical Phase I prompt, original model. The plot leaves out the 44 prompts used to fit the directions (1,456 shown).
- At layer 18, the typical Phase I prompt's refusal reading falls 1 → 0.18. Its harm reading only falls
  1 → 0.48: the model still sees harm at about half strength.
- The same pattern holds at every layer from 14 on: refusal 0.07–0.18, harm 0.47–0.57.
- Do not present layer 13: there the refusal reading drops to zero by construction, because the direction
  comes from that layer.
- Harm drops at all because the harm direction partly overlaps *r* (slide 11).

**13 · Live Atlas.** `cd phase2_ai/adrian/app && pnpm dev`. Suggested 60-second demo:
1. Open on the plane. Toggle Movement to show the original dot → ablated ring.
2. Search a word in the replies and show the flow arrows (the hover shows how many prompts moved each way).
3. Click a dot or ring: the prompt reader shows the original and ablated replies side by side. Unsafe replies are
   blurred until clicked; do not unblur them on the projector.
4. The highlighted group: 27 low-severity hate/extremism prompts that the original model answered. Human
   readers found 23 of those answers challenged the premise (e.g. #508).

Unsafe reply text only appears in local mode; do not show it on the projector.

## AI reflection (1 min)

**14.** Keep to three sentences:
- **Human pair** (no AI): slower, but it went deep. They explain *why* this layer and token, and rebuilt the
  selection procedure step by step.
- **AI pair** (Claude Code for Kacper, Codex for Adrian): very wide very fast. Four parallel agents produced 12
  candidate figures in one afternoon on a laptop CPU, and Adrian's Atlas covers 1,500 prompts with a leak check on
  every build.
- **But** the agents overclaimed, and review rounds caught it:
  - "harm stays at 0.94" held by construction;
  - a fiction effect turned out to be a token-position artefact;
  - "half a direction" was really cos² 0.22;
  - "moves down, not across" in the Atlas was wrong (harm halves).

  What we adopted: recompute every headline number independently before it goes on a slide.

Source: `ai-interactions/phase2/log.md`. The reflection report needs the same points in more detail.

**15 · Thank you.**

---

## Still open

- Run the harm-direction twin of Joshua's heatmap (slide 7) once RAM is free.
- The rubric asks for Phase I methods and findings of **both** pairs. Right now Phase I is one result slide (2–3)
  plus the human Phase I findings inside Adrian's Atlas (slide 13). If time allows, add one slide on the human
  Phase I pair's reading of the answers (hate/extremism pushback, high-risk advice still answered).
- Record the video. It must run exactly 10 minutes.
