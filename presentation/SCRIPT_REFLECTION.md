# AI reflection: what to say (slides 14–15, about 1:00)

**One sentence for the whole part:** AI made us fast and broad, but every result needed a human check, and the
human pair's slower work explained *why* the method works.

## Slide 14 · "AI reflection"

> "In Phase II, Joe and Joshua worked without AI. They went slow and deep: they rebuilt the paper's selection
> step by step and found out why this layer and this token are the right ones.
> Kacper and Adrian worked with AI, with Claude Code and Codex. That was very fast and very broad: in one afternoon
> four AI agents produced twelve candidate figures, and Adrian built an Atlas with 1,500 prompts.
> But the agents also overclaimed, and only checking caught it. One 'finding' was true by construction, which
> means it followed from how we measured. Another was an artefact: all prompts of one jailbreak type ended with the
> same words. So our rule became: recompute every headline number yourself before it goes on a slide.
> Our full log and the written reflection are in the repository."

**Point at:** left column (human pair), then right column (AI pair).

## Slide 15 · "Thank you"

> "To sum up: knowing that something is harmful and refusing it are two different parts of the model. Thank you,
> we're happy to take questions."

## Likely questions

- **"Did AI suggest things you wouldn't have found?"** Yes: the severity and harm-type analyses and the test of
  cutting only the refusal part came out of the AI agents' exploration. But the human pair found things we missed, like
  the neutral-wrapper control and why the strongest layer is not the right one.
- **"What went wrong with AI?"** Confident wrong claims, technical text nobody could read, and slow experiments on a
  laptop. Details: `ai_reflection_final.md`.
