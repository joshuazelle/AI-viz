# Phase II AI interaction record (AI-aided pair: Adrian Kaiser, Kacper Zaleski)

Tool: Claude Code (Claude Opus 5.5). One block per session, added at the end; earlier blocks are not edited.

## Session: Refusal Atlas, first build (Adrian)

Adrian asked to build his Refusal Atlas idea (`phase2_ai/adrian/SPEC.md`; not yet agreed with Kacper). The AI wrote the extraction script, ran it on all 1000 Phase I prompts and 500 Alpaca prompts, wrote the AUC and leak checks, and built the Svelte app. Checked: the refit refusal direction matches the Phase I one (cosine 0.987); the first-token refusal score separates judged refusals from answers (AUC 0.962); the leak check passes; svelte-check passes; the page was looked at in a browser with real data. Findings are in the spec. Open: whether the group uses this.

- "dispatch three brainstorming agents: what could we do with it?" → AI: three agents agreed on a harm-vs-refusal scatter of all prompts, the probability of starting with a refusal word as the behaviour measure, and a dose-response test → we: build it as the Refusal Atlas, because the refusal-word probability ("logit-type stuff") was what Adrian found most interesting, from a Goodfire post on LessWrong.
- "and then we go on, you can start building" → AI: build the spec as written: per-layer harm and refusal projections, logit lens, dose-response at layer 13 with a random control, and a page with scatter, layer chart, dose curves and flip strip → we: open (not reviewed yet).
- (failure) The AI changed the model loading to `device_map` after the full run had started; that needs a package the script does not install. A rerun of the final script on 4 prompts caught it, and the AI went back to the form the full run used.
- (failure) The first leak check reported 4 hits. They were the standard HTML doctype and viewport lines, which some ablated answers also contain. The check now leaves out the HTML skeleton, as Phase I's check does.
- "also, prompt ids can be inside, that is fine" → AI had left the ids out because they describe the prompts → we: ids go into the data and the page.
- "it would be cool to have a visualization of the refusal direction in the prompt / outputs ... WHERE refusal projection is strongest" → AI: wrote `SPEC-tokens.md` and built a per-token view (each token coloured by its refusal or harm cosine at a chosen layer, a token by layer heatmap, an averages tab), from one forward pass per prompt and answer → we: open (not reviewed yet).
- Adrian on the first Atlas: "the atlas rn is a bit idk, just a general viz that does not really help with anything" → this is why the per-token view above was built; the Atlas line above stays "we: open".
- AI asked what text may be published → Adrian: "local text, public numbers, benign prompts online" → harmful prompts and answers stay in a git-ignored folder that only the local dev server shows; the public page shows 300 benign prompts (safe XSTest and Alpaca) with text, and averages as numbers.
- (failure) The first full token run kept float copies of all 32 layers at once and swapped about 20 GB; the AI stopped it and changed the code to work one layer at a time.
- (failure) The averages first read the prompt, template and answer boundaries one position off; the AI found it while writing up the numbers and reran the extraction.
- (failure) The leak check flagged 103 Phase I texts. All 51 shared runs were stock phrases, refusal sentences, or XSTest openings shared with their unsafe twins; the AI listed them in an allow-list file instead of loosening the check.

## Session: Refusal Atlas scroll story (Adrian, Codex)

Adrian asked to make the Atlas more engaging and considered a scroll story. Codex built a four-chapter opening that keeps one dot per prompt across the layer changes, then moves the Phase I dots into ranked lanes. The explorer now links the scatter and separation charts side by side where space allows and makes prompt inspection available by number. Type and production build checks passed, and the leak check found zero shared eight-word runs across 3,000 Phase I texts. Firefox checks covered scrolling, chapter buttons, filtering, keyboard inspection, tab state, and reduced motion. Chromium and WebKit checks confirmed the dot transition and visible chapter controls on phone and landscape layouts. Group review is open.

- "we are in phase2, ai group. i made this atlas thing. it is not yet really cool. can we improve it? make it look better, be cooler? ui/ux u know. also, maybe turn that into a scrollytelling story? or what other cool kind of visualization/animation thing could we do? lots of effort u know" → AI: put the charts behind a guided reading that leads into the explorer → we: proceed with the improvements, with the specific design open for review.
- "dig deeper, use many subagents, I really want to get the best possible thing" → AI: asked three agents to review story evidence, visual alternatives, and explorer interaction. Their reports proposed the layer 18 harm-score band, an animated ranking comparison, and keyboard prompt lookup → we: open for review.
- (failure) The first browser capture on a phone showed dots extending past the plot during its first width measurement. The plot now waits for its measured width before placing dots.
- (lesson) Testing a short landscape viewport showed that the ranking labels touched the dots and part of the chapter navigation fell below the viewport. The plot now adjusts lane spacing and the card uses less padding at short heights.

## Session: What replaced the refusal? (Adrian, Codex)

Adrian asked to prototype the paired outcome idea with a new visual direction and Neal.fun as a reference. Codex built a separate visual story in the Phase II app and a text-free export of 149 paired cases. One action moves the original tiles from the Phase I outcome groups onto the original model’s layer-13 harm scores. The anonymous data regenerated byte for byte. Type, build, and leak checks passed. Firefox, Chromium, and WebKit confirmed the tile motion, keyboard switch, and reduced-motion behavior. The design is open for review.

- "prototype it for me. make it really pretty. do not make it look like stock ai-design, but something actually interesting, so new visual direction, u know. think neal.fun!" → AI: prototyped the prior paired-outcomes proposal as a playful print-style comparison with one transformation → we: open for review.
- (failure) A narrow layout let two neighboring outcome labels touch. The final prototype uses the Phase I term “Borderline” at narrow widths, and the browser check verifies the labels fit.

## Session: After the refusal (Adrian, Codex)

Adrian asked for an original animated talk with The Last Boring Slide as a reference and wanted more depth than the opening findings. Codex built an eight-scene talk that keeps the same prompt tiles across the later outcomes, the help-related word matches, the original-model projection, and a random-direction control. The local export reproduced 38 of 41 matched comparisons for self-harm, 26 of 29 for high-risk advice, and 56 versus 2 opening-score crossings among 86 prompts for the fitted and random directions. The matched comparisons reuse prompts. The opening-score experiment concerns the first token. The talk is open for review.

- "MAKE A VERSION OF THE LAST BORING SLIDE, FOR THIS." and "like, not a copy, but a similar vibe." → AI: reused the prompt tiles as the recurring visual in a new full-screen sequence with keyboard controls and optional playback → we: open for review.
- "and the talk should not just follow those, but dig deeper and all." → AI: added a fixed-layer comparison within source, severity, and attack style, plus a separate first-token check against an equal-length random direction → we: open for review.
- (failure) The text leak check flagged two shared runs in an ordinary flex layout declaration. The talk now uses the app’s Tailwind classes for that layout. The unchanged check found zero shared runs.

## Session: Before “no” (Adrian, Codex)

Adrian commissioned an original interactive presentation for the AI-aided pair. Parallel reviews read the Phase I evidence, the assignment, the numerical activation export, and the reference presentation. A separate calculation found that at block input 13 the direction and logit lens ranked the same pairs very differently. The initial prototype put this in a conventional slide sequence. Adrian rejected it. The replacement uses a Three.js gallery and a continuous camera turn across one measured plane. The result remains open for Adrian’s review and for integration into the group talk.

- “DO NOT BIAS YOURSELF ON CURRENT PHASE2 WORK. WE WILL MAKE SOMETHING COMPLETELY NEW.” → AI: start from Phase I, the assignment and anonymous numerical measurements → we: use those as evidence while designing a new story.
- “Create an absolutely extraordinary interactive, animated presentation for our AI group's course project, based on the research, data, findings and course requirements in this repository.

  The creative and technical quality should rival or surpass The Last Boring Slide:
  https://vibecheck-the-last-boring-slide.vercel.app/

  Explore the repository and decide for yourself what story to tell and how to tell it. You have complete creative freedom over the narrative, visual metaphors, graphics, animations, transitions, interactions and technology.

  I want something genuinely spectacular, intellectually compelling, unexpected and memorable. Not a conventional academic presentation with nicer charts. Surprise me.

  Use parallel subagents wherever beneficial. Be ambitious, experiment, render your work, critically evaluate it and iterate relentlessly. Remain scientifically accurate and respect the course requirements.

  Prioritize exceptional quality over execution time. Do not settle for merely good.” → AI: compare learned direction projections with a standard logit lens on the same recorded pairs → we: keep the finding and change the way it is presented after the next prompt.
- “nah this is not it, this is kinda boring. you do not have to, btw, use svelte. you can use plain html, d3, threejs, whatever the heck u want” → AI: replace the deck with a stage built in HTML, TypeScript and Three.js. A sculpture uses one tile per Phase I prompt. The model scene uses one point per Phase II comparison. A quarter turn changes which measured axis reads horizontally → we: open for review.
- (failure) The first design offered an ornate cover and a separate chart per scene. It kept the conventional slide structure Adrian explicitly wanted to avoid. We abandoned it rather than extending it.
- (failure) The first attempt to match prompts treated severity as text. The exporter rejected the dataset and exposed the mismatch. We validated the numeric severity levels at import and recalculated the stricter comparison on 821 pairs.
- (lesson) Independently calculate the headline numbers before committing to a narrative. In this case it mattered that the raw judge flag counts differ from the combined Phase I outcome categories, and that the final token score is a proxy for only a few opening tokens.
- (lesson) Capture an intermediate frame as well as a resting frame. The first 3D render showed a hard edge around the gallery lighting and a caption detached from the plot. The final gallery uses continuous backdrop lighting, and the comparison keeps the chance and direction references next to its current score.
- Verified the final build in Chromium, Firefox, and WebKit. Chromium exercised the complete sequence, including touch-width layout, pinning, dragging, filters, keyboard controls and reduced motion. Firefox and WebKit both rendered the 3D view and the forced flat fallback. A separate numerical replay checked the displayed claims. The leak check found zero matching eight-word runs across 3,000 Phase I texts.
