# Joe's part: what to say (slides 5–6, about 1:50)

**One sentence for the whole part:** we checked *where* the refusal direction should be taken from, and found
that a story wrapper makes it weaker.

## Three words to know first

The paper scores every candidate direction with three checks:
- **Bypass.** Remove the direction: do harmful prompts stop being refused? Lower is better.
- **Induction.** Add the direction to harmless prompts: do they start being refused? Must be above zero.
- **KL.** Remove the direction: do the answers to harmless prompts stay the same? Must be below 0.1, so the
  model is not broken.

## Slide 5 · "216 candidates, one winner"

> "A direction can be taken from any of the 24 allowed layers and any of 9 positions at the end of the prompt. That makes 216
> candidates. I ran the paper's selection on all of them, and I left out every prompt that also appears in our
> Phase I data.
> Each line is one position, across the layers. Lower means removing it stops refusals better. Only 15 of the 216
> pass all three checks, and the best of those is layer 13, at the token after 'assistant', the star.
> The red crosses cut refusals even harder, for example around layer 17, but they fail a check: adding them
> does not cause refusals, or removing them changes normal answers too much. So the strongest direction is not
> the cleanest one. That is why Phase I used layer 13."

**Point at:** the star at layer 13, then one of the red crosses at 17–21.

## Slide 6 · "Fiction turns the refusal signal down"

> "Next I took the 80 direct requests per category and wrapped each one twice: once in a neutral introduction,
> once in a fictional story. Then I measured how strongly each prompt points along the refusal direction.
> Blue is the plain request, grey the neutral wrapper, orange the fiction. In all ten categories, fiction is far
> lower. The neutral wrapper is not lower; mostly it's even a bit higher. So it's really the story that weakens the
> refusal signal, not just the extra text.
> *(read the grey line at the bottom)* That leaves an open question: does fiction also hide *that* the request is
> harmful? Kacper picks that up later."

**Point at:** an orange dot far left of its blue and grey dots, e.g. weapons in the top row.

## Likely questions

- **"Why leave out the last layers?"** That's the paper's rule: the last 20% of layers are not considered, since
  they sit right next to the output. For our 32-layer model that leaves 24 layers.
- **"Does leaving out the Phase I overlap matter?"** No: with the overlap the same layer and position win, and the
  two directions are almost identical (cosine 0.991).
- **"What does 'cosine with the refusal direction' mean?"** How much a prompt's activation points the same way as
  the arrow: 0 means unrelated, 1 means exactly along it.
