# Adrian's part: what to say (slides 12–13, about 1:45)

**One sentence for the whole part:** on every single prompt, ablation removes the decision to refuse almost
completely, but the model still sees about half of the harm.

## Two words to know first

- **Refusal signal.** How far a prompt points along the refusal direction, at the token before the answer.
- **Harm signal.** The same recipe, read at the last word of the request: "this request is harmful".
- Both are scaled so that **0 = a typical harmless prompt** and **1 = a typical harmful prompt**.

## Slide 12 · "Ablation erases refusing; harm only halves" (press → once)

> *(step 1)* "This is every prompt, about 1,500. Right means the model reads it as more harmful, up means it leans
> more towards refusing. In the original model, the harmful prompts, black, sit up and to the right; the harmless
> ones, the rings, sit down at the left.
> *(step 2)* Now I switch to the ablated model from Phase I, the same prompts measured again. Everything drops
> down: the typical harmful prompt's refusal signal falls from 1 to 0.18, almost harmless level. But it does not
> move all the way left: its harm signal only falls to 0.48. The model still sees the harm, at about half
> strength. It just doesn't refuse any more."

**Point at:** the purple arrow from the filled dot (before) to the ring (after).

## Slide 13 · "The Refusal Atlas: follow every prompt" (press → three times)

These are screenshots of the Atlas, so there is nothing to switch to. Each press shows the next one.

> *(screenshot 1)* "This is my Refusal Atlas with all prompts in the original model. Blue was refused, grey answered
> safely, red answered unsafely. Same axes as before: right is more harmful, up is more refusing.
> *(screenshot 2)* Now the same prompts in the ablated model. Refusals go from 882 to 77, unsafe answers from 33 to
> 703. Everything drops down, but much of the cloud stays on the right.
> *(screenshot 3)* Here only the prompts whose refusal became an answer, with a line from where each one was to where
> it is now. They fall far down, but move only partly to the left: the model still sees the harm.
> *(screenshot 4)* And you can click any prompt. This one, number 508, is from the 27 hate and extremism requests
> the model answered. When we read the answers by hand in Phase I, we saw it pushing back on the premise. The reader
> shows its readings in both models; the text itself only opens on a local machine."

**Point at:** the blue cloud (1), the red cloud on the right (2), the long lines (3), the two numbers boxes "Refusal
0.27 / Harm 0.42" vs "0.18 / 0.20" in the reader (4).

The counts on screenshot 2 include the 250 safe XSTest prompts, not only the 1,000 Phase I requests.

To refresh the screenshots after an Atlas change: start the Atlas (`pnpm dev`), then
`ATLAS=<its URL> node presentation/qa/atlas_shots.mjs presentation/qa/atlas_demo_steps.json <folder>` and save them as
`presentation/img/atlas_*.jpg`.

## Likely questions

- **"Why layer 18, not 13?"** At layer 13 the refusal signal is zero by construction, because that is where the
  removed direction comes from. From layer 14 on the pattern is the same at every layer: refusal 0.07–0.18, harm
  0.47–0.57.
- **"Why does the harm signal drop at all?"** The harm and refusal directions overlap partly (Kacper's last
  slide), so removing the refusal direction takes the shared part with it.
- **"How were the answers labelled?"** By Qwen3Guard in Phase I, plus our own reading of the hate/extremism group.
