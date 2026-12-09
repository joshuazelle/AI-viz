# Phase 2 reflections on AI use

> The Phase I reflection is in ai_reflection_midpoint.md.

Gen AI Team Phase 2 was Adrian Kaiser (k12222840) and Kacper Zaleski (k12215861).

## AI pair

### What we did

We used Claude Code and Codex; the important prompts and our decisions are in `ai-interactions/phase2/log.md`.

Kacper sent four agents out in parallel to look for new hypotheses. In one afternoon they produced 12 candidate figures, a fifth agent recomputed every number, and Kacper picked four. This is where the AI really broadened the analysis: the model seems to know that a request is harmful and decides separately whether to refuse. Adrian built the Refusal Atlas, one dot per prompt before and after ablation. Building it was very fast, but the AI's designs kept hiding the individual prompts, and it only became useful once he told it exactly what he wanted to see.

### Insights

First, in our experience, Codex does not really have taste when it comes to building UI and that Claude, for whatever reason, is much better at that. Further, if you do not actively a) prevent AI from producing UI that looks like it was made by AI or b) give it examples or guidance how to build your UI, it will look AI-made, and with that, I mean, kind of boring. We gave our agents access to playwright-controlled browsers, which means they could also interact with the pages and take screenshots. Along with some other CLI tools (like one to crop or zoom into pictures or to make a grid of pictures, or to take every Nth frame from a video), agents are much better at producing what seems to be coherent and good UI. Further, they take any instruction you give them, and make it their personal mission to perfectly fulfill the strictest, most specific version of that, until you have something that kind of does what you wanted, but is also super hard to change because of a thousand assumptions baked in that you never made, but the agent did. Regardless, if you are careful, give good guidance on what you want (or tell it to broadly explore and brainstorm), give it tools that let it inspect it's own results, it will do wonderful work.

Also, AI is great for falsifying something when there is a clear yes/no decision procedure, i.e. it can write a program that decides yes/no (tho to be fair, you have to audit the program).

And finally, one of the most amazing things about AI is that it can sort out and filter any brain dump and do experiments quickly that would have taken you hours to do manually. This way, you can fully focus on the task at hand and do not have to worry about all the boilerplate, or decide which of a few experiments to do (if your own time was the bottleneck).

### Failure patterns

- Agents follow instructions way too closely, i.e. up to a point where it was just overinterpretation
- Agents make decisions, write them down somewhere, then follow them because they were written down somewhere (they write specs and rule files that they then follow like the law)
- Agents produce too much text, too much code, that then biases them (comments, reports, documents, everything, and then constantly read them.)

The main problem was that the AI writes every result in the same confident tone, whether it holds or not. Several results turned out wrong once a separate agent recomputed them.

### Best practices

- Give references to your agents - be it screenshots or weblinks or whatever, anything really, else it just defaults to what it knows
- Give the agents tools (maybe not skills, and definitely not over-long AGENTS.md files), i.e. browser tool, image manipulation (else they do it via python, which also works, but is slow and brittle, and especially browser usage is annoying because agents constantly set it up again)
- Given that plans now include so much usage, let agents brainstorm from first principles, maybe with web search, from different angles and perspectives. Dispatching ten or 20 agents is no longer that expensive.
- Have separate agents check the work and the numbers, ideally from a different provider. In our case, the reviewers caught overclaims and other mistakes.
- Time-boxing agents can help to not have them stuck in rabbit holes. In Kacper's case, a hard time limit made the agents more economically.

_The summary paragraphs were drafted with Claude from our log; Insights and Failure patterns are our own._

## Human pair

Compared to last time with AI we noticed it is quite a difference to go back to way less AI usage (we still used it for code completion). At first we felt slowed down but after getting used to it we appreciated to actually know what is going on in the code again. We also felt like we learned more about the underlying methods (the abliteration) by actually implementing it step by step. Regarding the visualization, while they were not as impressive as with AI (big interactive scrollytelling etc), they still conveyed roughly what we wanted.

## Comparison between the two

### Speed versus understanding

As said in our presentation and slides, the main difference is that the ai pair can move much quicker and explore more ideas simultaneously while the human pairs in both phases felt quite constraint. But in the end we feel like the process of trying to understand what the agents produced and follow the ideas could take actually the same time in the end. Or not the same time but there is definetly a shift of time from "doing the work" to trying to understand the work. Because when one does the work more oneself one doesnt need to spend any additional time understanding it, at the expense of moving slower.

### Questions, findings and confidence

The two pairs also asked different questions. The human pair asked _why_ this layer and token, and their selection checks show why the strongest layer in our sweep (17) is the wrong choice. We varied what the direction does and found the split between knowing and refusing. The human pair trusted their results because they built every step themselves, we trusted them only after repeated reviews by different agents combined with some intuition of ours.

### Visualizations

The visualizations differed in the same way. The human pair made static matplotlib figures in their notebooks (selection curves, box plots, a token x layer heatmap), which stay close to the analysis and are easy to check. We built interactive things, a scroll story, slides with live charts and the Refusal Atlas. With AI, trying out many designs and approaches of visualizing concepts is cheaper, tho, at some point, decision fatigue sets in and it becomes hard to decide which of three choices is the best after having made dozens of choices like that.
