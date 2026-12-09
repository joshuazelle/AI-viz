# Reflection on GenAI usage (final, Phase I + Phase II)

| Phase | AI-aided pair | Human-only pair |
|---|---|---|
| Phase I | **Joseph Dorfman (k12446281), Joshua Zelle (k11922754)** | Kacper Zaleski (k12215861), Adrian Kaiser (k12222840) |
| Phase II | **Kacper Zaleski (k12215861), Adrian Kaiser (k12222840)** | Joseph Dorfman (k12446281), Joshua Zelle (k11922754) |

The pairs swapped roles at the midpoint. Each of us has therefore worked once with AI and once without.

- **Phase I reflection:** `ai_reflection_midpoint.md`. The Phase I AI pair wrote it without AI assistance.
- **This document:** structured along the four reflection questions of the final presentation guidelines.
  Claude Code drafted the Phase II parts from the curated interaction log (`ai-interactions/phase2/log.md`); the
  group reviewed and edited them. Sections marked *[to be written by …]* need the named person's own account.
- **Evidence:** every claim about the Phase II AI process can be traced to a dated entry in the log. Phase I
  records are in `ai-interactions/` (see `ai-interactions/README.md`).

---

## 1 · Did the two pairs ask different questions?

**Phase II, human-only pair (Joe, Joshua).** They asked *why* the direction is taken at one particular layer and
token:
- Joe re-ran the paper's full selection: 216 candidates, each checked for bypass, induction and KL. He excluded
  every prompt that overlaps with our Phase I data. Layer 13, token −5 won (15 of 216 candidates passed).
- Joshua localised the signal token by token. It sits on the chat-template tokens after the request, not on the
  request's content words.
- They tested fiction framing against a *neutral* wrapper, and they tried the same recipe on other behaviours
  (agree/disagree, polite/rude).

**Phase II, AI-aided pair (Kacper, Adrian).** We varied the intervention instead of its origin:
- scaling the direction (β), pushing along it (dose), and comparing with random directions;
- *what* the direction encodes: severity, harm types, jailbreak styles;
- a second direction read at the last request token (the "harm" direction), with the question of how it relates
  to the refusal direction ("knowing vs refusing");
- Adrian measured all 1,500 prompts again in the ablated model, and built the Atlas around the human Phase I
  findings.

**a) Directions the AI suggested that the human pair did not pursue.** Four exploration agents, started on
2026-12-09 with a shared brief, proposed:
- the severity analysis (worse requests move the dial further, within-category ρ 0.34);
- per-category directions (five harm types share one dial, 0.91 aligned);
- a random-direction control (the refusal direction beats 1,000 random ones);
- the decomposition test: removing only the refusal-only part stops refusals (68% → 8%), removing only the
  harm-only part does not (65%).

In Adrian's sessions, parallel AI reviews proposed comparing the learned direction with a logit lens on the same
recorded pairs.

**b) Directions the human pair pursued that we overlooked.**
- **The selection checks.** We took Phase I's layer 13 as given, and our own sweep simply picked the strongest
  layer (17). Joe's checks explain why layer 17 is the wrong choice despite being strongest: it fails induction
  and KL.
- **The neutral-wrapper control.** Our jailbreak analysis compared wrapped requests only with plain ones. Joe's
  neutral wrapper shows that the drop under fiction is not caused by the extra text alone.
- **Token-level localisation.** We read one fixed token. Joshua's heatmap shows *why* that token works.

## 2 · How did the visualization designs differ?

**Human pair (Phase II).** Static matplotlib figures inside the notebooks: selection curves per layer and
position, box plots, a dumbbell plot for the framings, a token × layer heatmap, and a 3D PCA view. They are close
to the analysis and quick to check.

**AI pair (Phase II).**
- Kacper: an interactive D3 scroll story and an HTML slide deck that reuses the same live charts.
- Adrian: a Svelte Atlas (zoomable harm × refusal plot, original-vs-ablated positions, flow arrows, a word tree
  as a filter) and several prototype presentations (a scroll story, a print-style comparison, an animated talk,
  a Three.js gallery).

**a) Exploring alternatives, implementing, refining.**
- AI made alternatives cheap. In one afternoon the four agents produced 12 candidate figures. A reviewer agent
  sorted them into talk, supplementary and drop. Kacper then chose four for the story.
- Adrian built and rejected several complete prototypes before settling on the Atlas.
- AI also built the guard rails into every build: a leak check against all 3,000 Phase I texts, plus screenshots
  of every scroll step and slide.

**b) Inappropriate suggestions and implementation issues.**
- **Formats that missed the point.** Adrian rejected the first presentation design because it put one chart on
  each slide in a conventional deck, which is exactly what he had asked to avoid. He called the first Atlas
  "ugly" and overloaded ("too many features"). Both previews of a simpler version hid the individual prompts.
- **Text nobody could read.** Kacper could not follow the first figure titles at all ("i dont honestly
  understand anything of what you did"). They were written in technical shorthand. We fixed this with a
  plain-language glossary and title rules (≤ 8 words, subtitle = how to read the chart).
- **Implementation bugs caught by checks:**
  - a missing tooltip element broke hovering in all standalone figures;
  - labels collided;
  - dots extended past the plot on a phone;
  - the first slide build showed raw template code instead of numbers.

## 3 · Did both pairs reach similar findings?

**Where the findings agree:**
- **The spot.** Both pairs end up at the same place: Joe's selection through its checks, and our sweep, which
  also peaks near it (strongest at 17, where Joe's checks fail).
- **Fiction.** Both find that it lowers the refusal signal. Joe shows it in all 10 categories with a neutral
  control. Our two-dial figure adds that the harm reading barely moves (refusal −0.40, harm +0.01 of the
  harmful–harmless gap).

**a) Findings only one pair has.**
- *AI pair only:*
  - the harm and refusal directions are only partly aligned (cosine ≈ 0.47 in both models);
  - removing the refusal-only part stops refusing;
  - ablation erases the refusal reading but only halves the harm reading;
  - severity and harm-type structure.
- *Human pair only:*
  - the template-token localisation;
  - the selection checks that rule out the strongest layer;
  - steering of non-refusal behaviours.

**b) Did AI contribute to misinterpretations? Yes, repeatedly.** Every case below was caught before it reached
the slides, but only because we checked.

- **True by construction.** "With the refusal part removed, the harm dial still separates harmful from harmless
  (0.94)." Removing a direction orthogonal to the harm direction cannot change the harm reading.
- **A token-position artefact.** "Prefix injection lowers the harm reading." All 30 of those prompts end with
  the same words, so the harm read-out always sees the same token.
- **A source effect.** Hate prompts seemed to need their own refusal threshold. 25 of the 26 answered hate
  prompts come from two benchmarks. Without those two, hate prompts are refused about as one shared threshold
  predicts (97% vs 92%).
- **Inflated or wrong summaries:**
  - "half a direction" is really a shared variance of cos² 0.22;
  - a pooled correlation of −0.85 was inflated, because the direction of the flip follows from the baseline
    behaviour; within groups it is −0.56;
  - "late layers say law, not apology" was wrong.
- **An unchecked claim from the AI itself.** The first outline of the final talk said the Atlas shows prompts
  moving "down, not across". Checking the data showed that the harm reading drops halfway.
- **Adrian's sessions:**
  - the first replay used the wrong prompt template (projection error up to 4.78);
  - severity was first read as text;
  - raw judge flags were confused with the combined Phase I outcomes.

## 4 · How did we collaborate with the AI?

**a) Most and least helpful stages.**

*Most helpful:*
- turning an idea into a working, checked figure within minutes;
- running several exploration threads in parallel;
- keeping the privacy rules automatic: no harmful text in any output, and a leak check in every build;
- workarounds for our hardware, e.g. bf16 weights with fp32 matrix products on a laptop CPU.

*Least helpful:*
- **Compute-heavy experiments on a laptop.** Agents competed for one CPU, one run was killed after 22 minutes,
  and the shared activation cache stopped at 750 of 1,750 prompts.
- **Explanations for a non-expert reader.**
- **Deciding what counts as a finding.** The AI wrote every result in the same confident tone, whether it held
  or not.

**b) Where human intervention mattered.**
- **Choosing.** Kacper picked 4 of 12 figures for the story. The group set the structure of the talk (four
  clusters plus an intro).
- **Rejecting.** Adrian turned down designs that looked polished but did not let him read individual prompts.
- **Asking "is this real?"** All of the misreadings in 3b were caught by a human question or by an independent
  recomputation that a human asked for.
- **Ethics.** Prompts and answers contain harmful text. We decided early that they never enter the repository,
  the slides or the AI-written documents, and we enforced that with a build-time check.

**c) How our way of working evolved, and best practices.**
1. **Brief agents like colleagues.** A shared brief stated the goal, the data, the shared model lock, the plain-
   language rules and the grading criteria. Results improved once the brief contained the course's own criteria
   ("every figure must show its finding").
2. **Separate generating from reviewing.** A reviewer agent that recomputes the numbers itself, without the
   author's conclusion, caught most overclaims.
3. **Look for "true by construction".** Before calling something a finding, check whether it follows from how it
   was measured. One example is the refusal reading at the layer the direction comes from.
4. **Look at every state.** Screenshot every scroll step and slide, including intermediate frames, rather than
   trusting that code which runs also reads well.
5. **Keep the record honest.** An append-only log, one line per important prompt, with "we: open" when we had not
   decided. It made this reflection possible, and it is the reason we can say which ideas came from whom.

**Comparison with Phase I.** The Phase I AI pair warned that it would be easy to "skip the preliminary work and
just prompt Claude cold". Phase II confirmed that from the other side. The AI pair's speed was only useful
because the human pair, and our own human Phase I reading, supplied the questions worth checking. The human
pair's slower work explains *why* the method works; the AI pair's breadth shows *what else* it does.

*[To be written by Joe and Joshua: what it was like to work without AI in Phase II after Phase I with AI. What
took longer, what you understood better, what you missed.]*

*[To be written by Adrian: his own account of the Atlas design process, summarised from the Phase 2 section of
`ai_reflection_midpoint.md` if he prefers.]*
