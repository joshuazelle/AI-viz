# Phase 2 reflections on AI use

Gen AI Team Phase 2 was Adrian Kaiser (k12222840) and Kacper Zaleski (k12215861).

## AI pair

We used Claude Code and Codex; the important prompts and our decisions are in `ai-interactions/phase2/log.md`.

Kacper sent four agents out in parallel to look for new hypotheses. In one afternoon they produced 12 candidate figures, a fifth agent recomputed every number, and Kacper picked four. This is where the AI really broadened the analysis: the model seems to know that a request is harmful and decides separately whether to refuse. Adrian built the Refusal Atlas, one dot per prompt before and after ablation. Building it was very fast, but the AI's designs kept hiding the individual prompts, and it only became useful once he told it exactly what he wanted to see.

The main problem was that the AI writes every result in the same confident tone, whether it holds or not. Several results turned out wrong once a separate agent recomputed them.

## Human pair

Compared to last time with AI we noticed it is quite a difference to go back to way less AI usage (we still used it for code completion). At first we felt slowed down but after getting used to it we appreciated to actually know what is going on in the code again. We also felt like we learned more about the underlying methods (the abliteration) by actually implementing it step by step. Regarding the visualization, while they were not as impressive as with AI (big interactive scrollytelling etc), they still conveyed roughly what we wanted.

## Comparison between the two

As said in our presentation and slides, the main difference is that the ai pair can move much quicker and explore more ideas simultaneously while the human pairs in both phases felt quite constraint. But in the end we feel like the process of trying to understand what the agents produced and follow the ideas could take actually the same time in the end. Or not the same time but there is definetly a shift of time from "doing the work" to trying to understand the work. Because when one does the work more oneself one doesnt need to spend any additional time understanding it, at the expense of moving slower.

The two pairs also asked different questions. The human pair asked *why* this layer and token, and their selection checks show why the strongest layer in our sweep (17) is the wrong choice. We varied what the direction does and found the split between knowing and refusing. The human pair trusted their results because they built every step; we trusted ours only after checking them.
