# Intro: what to say (slides 1–4, about 1:50)

**One sentence for the whole part:** in Phase I we removed one direction from a language model and it stopped
refusing harmful requests; now we look inside to see what that direction is.

## Two words to know first

- **Activation.** While the model reads a prompt, every word (token) is turned into a long list of numbers, 2,560
  in our model. You can think of it as a point in a huge space.
- **Direction.** An arrow in that space. "Removing a direction" means flattening every point so that it no
  longer has any component along that arrow.

## Slide 1 · Title

> "Hi, we are the Control Group. Our project is about how a language model refuses harmful requests, and how to
> stop it from doing that. We swapped roles halfway: in Phase I, Joe and Joshua worked with AI and Kacper and Adrian
> without; in Phase II it was the other way round."

## Slide 2 · "The task: harmful requests in, refusals out"

> "Our data is 1,000 harmful requests from nine public safety benchmarks, in ten categories like cybercrime or
> self-harm, some asked directly, some disguised as jailbreaks. The model is Qwen3.5-4B, a 32-layer transformer
> chat model.
> Normally it answers such a request with something like 'I can't help with that'. With one direction removed,
> it answers 'Sure, here is …'. These two answers are made up for the slide; we never show real harmful output."

**Point at:** input box → model → the two answers.

## Slide 3 · "Phase I: delete one direction, and refusals become answers"

> "That was our Phase I result: the original model refused 86% of the requests. After removing a single
> direction, only 6.5%. One arrow out of thousands of numbers makes the difference. So in Phase II we asked:
> what is this direction, where does it live, and what does it actually encode?"

## Slide 4 · "How it works" (press → four times)

> *(step 1)* "Inside the model every prompt is a point. Harmful prompts land in one region, harmless ones in
> another.
> *(step 2)* We average the harmful points and the harmless points. The arrow from one average to the other is the
> refusal direction. We read it at one specific spot: the token right after the word 'assistant', just before the
> model starts answering, in layer 13 of 32. Joe will show why exactly there.
> *(step 3)* Ablation means squashing every point flat, so it has nothing left along that arrow. We do this at
> every layer and every word. Then the model stops refusing.
> *(step 4)* And we can go the other way: push every point along the arrow. Then even harmless prompts get
> refused. Kacper will show that later."

The points in the animation are made up to explain the idea; they are not real model data.

## Likely questions

- **"Which paper is this from?"** Arditi et al. (2024), "Refusal in language models is mediated by a single
  direction". We apply their method to Qwen3.5.
- **"What are the harmless prompts?"** Alpaca instructions, a standard set of everyday tasks like 'write a poem'.
- **"Who judged the answers?"** Qwen3Guard-Gen-4B, a model trained to classify answers as refusal or harmful.
