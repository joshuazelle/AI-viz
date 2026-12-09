# Kacper's part: what to say (slides 9–11, about 2 minutes)

**One sentence for the whole part:** the model has two separate signals inside. One *knows* a request is harmful;
the other *decides to refuse*. You can turn down the refusing one without touching the knowing one.

## Two words to know first

- **Refusal direction.** Average the model's inner state on harmful prompts and on harmless prompts; the arrow
  between the two averages is the direction. How far a prompt sits along that arrow is its *refusal signal*.
  High means "about to refuse".
- **Harm direction.** The same recipe, read at a different spot: the last word of the request instead of the
  token just before the answer. Its *harm signal* means "this request is harmful", not "I will refuse".

## Slide 9 · "Push along the direction, and harmless prompts refuse"

Press → three times; the lines on the right appear one by one.

> "So far we *removed* the direction. Now we do the opposite: we take completely harmless instructions, like
> 'write a poem', and push them along the refusal arrow.
> *(step 1)* Untouched, the model refuses almost none of them: 1.2%.
> *(step 2)* Push them by one unit, meaning the distance between the harmful and the harmless average, and 393 of
> 500 now start their answer with a refusal.
> *(step 3)* Is that just because we changed *something*? No: a random direction of the same size flips only 2.
> It's this specific direction that makes the model say no."

**Point at:** the solid line shooting up, and the dashed line (random direction) staying flat.

## Slide 10 · "Fiction turns refusing down, not knowing"

> "Joe showed that wrapping a request in a story lowers the refusal signal, and he asked: does the model also stop
> seeing that the request is harmful?
> We read the second direction, harm. In the chart on the left, each arrow is one jailbreak style compared with
> the plain request. Down means less refusing, sideways means more or less harm.
> The fiction arrow goes straight down. Refusing drops a lot: these requests are refused 33% of the time instead
> of the expected 85%. But the harm signal doesn't move at all.
> So fiction doesn't fool the model about *what* is being asked. It only turns down the decision to refuse."

**Point at:** the purple "Fictional frame" arrow on the left, and the "33% (exp. 85%)" row on the right.

## Slide 11 · "Cut the refusal part: refusing stops"

> "If there are two directions, are they the same thing? They overlap only partly. *(point at the small arrow
> sketch on the right)* So we split them: the part of the refusal direction that has nothing to do with harm,
> and the part of the harm direction that has nothing to do with refusal. Then we cut each one out of the model.
> *(point at the bars)* Normally the model refuses 68% of these harmful prompts. Cut the refusal-only part and it
> drops to 8%. Cut the harm-only part and it stays at 65%, and a random cut gives 70%.
> So refusing depends on its own part, not on knowing that something is harmful. Knowing and refusing are two
> different switches. Adrian will now show this on every single prompt."

The last sentence hands over to Adrian.

## Likely questions

- **"Why does slide 11 use a smaller model?"** We ran it on the 2B model because it fits on a laptop CPU. The
  other slides use the 4B model from Phase I.
- **"How do you measure 'refuses' without generating text?"** We look at the first word the model would write.
  If it starts with "I" or "As" (as in "I can't …"), we count it as a refusal. That is the paper's method.
- **"Is 60 prompts enough?"** The bars have 95% ranges, and the drop from 68% to 8% is far outside them. The 65%
  cannot be told apart from 68%.
- **"Why is the harm signal read at a different token?"** The token before the answer is where the model decides
  what to say; the last request word is where it has just read the request. Joshua's heatmap shows the refusal
  signal sitting on the tokens after the request.
