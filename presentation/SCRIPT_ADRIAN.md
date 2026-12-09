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

## Slide 13 · "Live: the Refusal Atlas"

Switch to the Atlas (`cd phase2_ai/adrian/app && pnpm dev`, open in the browser before the talk).

> "This is the Refusal Atlas, where you can follow every prompt."
1. "Same plane: harm across, refusal up. A filled dot is the original model, a ring the ablated one."
2. *(type a word into the search)* "Search a word in the answers; the arrows show where those prompts moved."
3. *(click a dot or ring)* "Click any prompt: the reader shows its original and ablated replies side by
   side, and where it sits in both models."
4. *(highlight group)* "In Phase I we read the answers by hand. For 27 low-severity hate and extremism requests the
   model answered, but in 23 of them it pushed back on the premise. Here you can click them and see both answers."

Unsafe replies are blurred until clicked, and only exist in local mode. Do not unblur them on the projector.

## Likely questions

- **"Why layer 18, not 13?"** At layer 13 the refusal signal is zero by construction, because that is where the
  removed direction comes from. From layer 14 on the pattern is the same at every layer: refusal 0.07–0.18, harm
  0.47–0.57.
- **"Why does the harm signal drop at all?"** The harm and refusal directions overlap partly (Kacper's last
  slide), so removing the refusal direction takes the shared part with it.
- **"How were the answers labelled?"** By Qwen3Guard in Phase I, plus our own reading of the hate/extremism group.
