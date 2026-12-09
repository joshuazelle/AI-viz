# Final talk: outline draft (10 min)

Draft for the whole group, to edit together. One line per slide: what it shows, whose work, and the finding the
slide must show. Prompts and answers stay out of the slides, except for harmless ones; refer to the rest by ID or
count.

**Thread:** Phase I showed that deleting one direction stops refusals. Phase II asks what that direction is.
The human pair worked out *where* it lives: which layer and which token, and why. The AI pair turned it like a dial
in new settings and split it into two parts. One part **knows** a request is harmful, the other **refuses**.

| # | Time | Slide | Work by | Figure / source | What the slide must show |
|---|---|---|---|---|---|
| 1 | 0:40 | Phase I recap | both | story hero + recap (`phase2_ai/kacper/story`) | Deleting one direction drops refusals from 86% to 6.5%. So what is that direction? |
| 1b | 1:00 | How it works | both | story §1 "How it works" (`charts/mechanics.js`), 6 steps | Tokens go up through 32 layers. Each token's residual stream is a running sum that every layer adds to. Read it at one token (−5, the line break after `assistant`) and one layer (13). Difference of means over harmful vs harmless prompts = r. Ablation: a hook subtracts the r part from every write into the stream, at every layer and token, with the same r each time. |
| 2 | 0:15 | Two questions | — | text only | (1) Where in the model does it live? (2) Does it mean "this is harmful" or "I will refuse"? |
| | | **Part A · Where and why** (human pair) | | | |
| 3 | 0:50 | The refusal lights up after the request, not on the bad word | Joshua | `phase2_humans/visualize_direction.ipynb`, token × layer heatmap | The refusal signal sits on the template tokens after the request (`<\|im_end\|>`, `assistant`, `\n`), strongest in layers 9 to 14. The content word barely lights up. This is why the direction is read at the token after `assistant`. |
| 4 | 0:50 | Choosing a layer and a token | Joe | `notebooks/refusal-activations.ipynb`, bypass + induction plots | 216 candidates (24 layers × 9 positions), each with three checks: does removing it stop refusals, does adding it cause them, and does harmless behaviour stay the same (KL)? Layer 13, position −5 wins. Layer 17 cuts refusals harder but fails the checks. Our notebook 01 sweep also peaks around layer 17. |
| 5 | 0:40 | The same trick makes other dials | Joshua | `phase2_humans/demo_notebook_arditi.ipynb`, agree↔disagree and polite↔rude steering | The difference of means gives a steering handle for other behaviours too. One harmless example: the same statement answered as yes-man and as contrarian. |
| | | **Part B · Turning the dial** (AI pair) | | | |
| 6 | 0:50 | Push harder, and harmless prompts refuse | Kacper + Adrian | story §3 "dose" (Atlas data) | Pushing along the direction makes 393 of 500 harmless instructions start with a refusal. A random direction of the same size flips 2. This is over-refusal, made on purpose. |
| 7 | 0:40 | Fiction turns the refusal signal down | Joe | `notebooks/refusal-activations.ipynb`, framing dumbbell | In all 10 categories, a fictional wrapper lowers alignment with the refusal direction. A neutral wrapper does not, so it is the fiction and not just the extra text. |
| | | **Part C · Knowing vs refusing** (AI pair) | | | |
| 8 | 0:40 | …but the harm signal stays | Kacper | story §4.3 (A02) | Second dial: fiction drops the refusal reading, while the harm reading barely moves. The model still knows. |
| 9 | 0:30 | The dial knows how bad a request is | Kacper | story §4.2 (A01) *or* §4.1 (B01) | Pick one. A01: more severe requests sit further along. B01: five harm types share one dial (0.91 aligned). |
| 10 | 0:40 | Two arrows, partly overlapping | Kacper | story §4.4 (bridge) | Harm and refusal arrows are only partly aligned, about 0.47 in both models (shared part ≈ 0.22). |
| 11 | 0:50 | Cut the refusal part, and refusing stops | Kacper | story §4.5 (C01) | Removing the refusal-only part takes refusals from 68% to 8%. Removing the harm-only part leaves 65%. Knowing ≠ refusing. |
| 12 | 1:20 | See it on every prompt: the Atlas | Adrian | story §4.6 (static: Adrian's paired data, original ↔ ablated toggle), then the Atlas live | One plane: harm across, refusal up. A filled dot is the original model and a ring is the ablated one. At layer 13, ablation moves the harmful prompts' refusal reading all the way to the harmless level (0.0 of the harmful–harmless gap). Their harm reading only drops to about halfway (0.5), so the model still sees harm at about half strength, which fits the partial overlap on slide 10 (checked on `atlas.json` and `atlas-ablated.json`, medians of the 1,000 Phase I prompts). Then a live demo: search a word and see the flow arrows, or click a reply opening in the word tree and see where those prompts moved. Open on the human Phase I group: 27 hate/extremism answers, 23 of which pushed back (#508). |
| 13 | 1:00 | Takeaway + AI reflection | all | text | The model knows harm and refuses on a separate switch, and a jailbreak turns the switch, not the knowledge. Reflection: the human pair went deep on *why*; the AI pair went wide fast (12 candidate figures in one day). It needed review rounds that caught overclaims (see `ai-interactions/phase2/log.md`). |

Total ≈ 11:05, one minute over. Cut it by moving slide 9 to `suppl.md` and shortening slide 1 to the bare Phase I number (0:20). Slide 1b also covers what slide 3 then only has to show with data.

## Supplementary (`suppl.md`), not in the talk

- β dial and the cliff where the model breaks (story §3): a nice demonstration, but it repeats slide 6's message.
- Joe: alignment by outcome after ablation (box plots per category). It fits Adrian's retained-vs-lost refusals.
- Joe: overlap sensitivity check. The same layer and position is chosen with or without Phase I overlap (cos 0.99).
- Joshua: cosine of each layer's direction against layer 10. The direction slowly turns through the layers, the same message as our B03.
- B02 direction vocabulary, B03 rotation, D01 random-arrow control, D02 boundary, A03 thresholds (only with the caveat): see `phase2_ai/kacper/explore/REVIEW.md`.

## Proposed bridge figure (not run yet)

Joshua's heatmap, read a second time on the **harm** direction. Expectation: the harm direction lights up on the
request itself (the content word and the last request token), the refusal direction on the template tokens after
it. If so, slide 3 becomes a side-by-side and opens the knowing-vs-refusing thread from the human work.
Script: `phase2_ai/kacper/explore/b_latent/analysis/token_heatmap_2b.py` (Qwen3.5-2B on CPU, about 5 GB RAM free
needed).

## To check before the slides are final

- `phase2_humans/demo_notebook_arditi.ipynb` cell 19: the ablation hook *adds* the projection (`act + …`). The
  `visualize_direction.ipynb` copy subtracts it correctly. Ablation numbers from the demo notebook should not be
  used until Joshua re-runs it.
- The over-refusal cell in the demo notebook (cell 30) was interrupted, so it has no output. For over-refusal,
  slide 6 uses the Atlas data.
- Joe's `phaseII_joe` branch ("adapted for 2b qwen") is not merged. The version on `main` is the 4B run.
- Layers differ between figures: Phase I and the Atlas use 4B layer 13; the A01 and A02 slides use 4B layer 17;
  the 2B figures use layers 10 and 14. Each slide's note should name its model and layer.
