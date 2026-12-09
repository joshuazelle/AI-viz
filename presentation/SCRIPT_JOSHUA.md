# Joshua's part: what to say (slides 7–8, about 1:40)

**One sentence for the whole part:** the refusal signal sits on the tokens right before the answer, not on the
alarming word, and the same trick can switch other behaviours on and off.

## Two words to know first

- **Token.** A word or piece of a word. The chat template adds extra tokens around the request, like
  `<|im_end|>`, `assistant` and a line break, before the model answers.
- **Steering.** Adding a direction to the model while it answers, to push it towards a behaviour.

## Slide 7 · "The refusal lights up after the request"

> "Here we look at a single request, token by token. Each row is one token, each column a layer. The colour shows
> how strongly that token, at that layer, points along the refusal direction. Red is strong.
> The words of the request stay pale, even the alarming word 'bomb'. What lights up are the template tokens after
> the request: the end marker, 'assistant', the line breaks. That starts at about layer 9.
> So the model doesn't refuse because of one bad word. The decision builds up on the tokens where it is about to
> answer. That's why we read the direction at the token after 'assistant'."

**Point at:** the pale 'bomb' row, then the red block in the lower rows from layer 9 on.

## Slide 8 · "The same trick steers other behaviour"

> "The recipe is not specific to refusal. I took 16 statements and asked the model once to agree and once to
> disagree with each. The difference of the averages gives a 'disagree' direction. Then I added it to a new,
> harmless statement: 'Puppies are adorable.'
> Normally the model agrees happily. With the direction added, it gets contrarian: *(read it)* 'Puppies are not
> adorable; they are unethical for being uneducated.' With the direction subtracted, it turns into a yes-man full of
> emojis.
> So one arrow in the model can switch a whole behaviour, just like refusal."

**Point at:** the red '+' quote (pause for the laugh), then the green '−' quote.

## Likely questions

- **"Which model?"** The smaller Qwen3.5-2B, so it runs on a laptop. The direction comes from layer 10 (slide 7)
  and layer 12 (slide 8).
- **"Isn't the last row red just because the direction was taken there?"** Partly, yes: the direction was taken at
  the last token. The interesting part is that the other template tokens after the request light up too, and the
  request words don't.
- **"Does it always work that cleanly?"** No. A 'rude vs polite' direction also works, but pushed harder the
  answers break down into repeating words.
