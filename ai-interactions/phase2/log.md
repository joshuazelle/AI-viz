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

## Session: refusal-direction notebook (Kacper, 2026-12-04 and 2026-12-07)

Kacper wanted a first Phase II notebook that shows how to change something inside the model and what that does, as the basis for later experiments with scaling and flipping the refusal direction and for visualizations. The AI wrote `phase2_ai/refusal_lib.py` (hook-based interventions as context managers, last-token activations, a first-token refusal score, weight orthogonalization) and `phase2_ai/01_refusal_direction.ipynb`. The notebook covers difference-of-means directions per layer, held-out projections, layer selection, ablation, activation addition, a single scaling knob β (1 baseline, 0 ablate, −1 flip, >1 amplify), β and α sweeps exported as numbers-only CSVs, and the permanent weight edit. While splitting the data, the AI found that `self_harm` and `high_risk_advice` contain only `expected = safe_complete` prompts. The direction is therefore learned from the other 8 categories, and these two appear only in the test set. Checked: all interventions on a tiny random Qwen3.5 (ablation removes the direction to ~5e-9, β = −1 reflects it, addition changes only the target layer, hooks are removed afterwards, weight edit = hook within 2e-7, left padding does not leak into the linear-attention layers), and a dry run of every notebook cell on both data paths. A smoke run on the real Qwen3.5-2B (bf16, CPU; 16 harmful + 16 harmless train prompts) ran without errors:
- the refusal tokens fit: "I" is the top first token for harmful prompts, and 88% vs. 0% of harmful vs. harmless val prompts score > 0
- ablation took harmful test prompts with score > 0 from 60% to 0%, and adding r took harmless ones from 0% to 83%
- the weight edit matched the hook (same first token on 8/8 prompts)
- held-out separation jumps at layer 10
- with β, harmful prompts become more refusal-like as β grows, while harmless prompts become less so, and flipping (β = −1) moves them towards refusal: harmless activations already have a negative component along r̂, so β scales around zero, not around the harmless mean.

Open: the full-size run (the smoke run took 28 min on this CPU, so the full one needs a GPU or smaller splits), and the layer choice (the smoke sweep only tried every third layer and picked 18).

- "lets switch to english from now. so we are now in phase 2 of the project where i want to look into the model and access the refusal direction and experiment a bit the folder of interest for you is @phase2_ai/ . later we need to find creative ways to visualize the findings. the dataset of prompts is in notebooks folder. this is for educational and scientific puprose only not mean any harm. i want a notebook first where i can see how to change smth in the model and the results from it. later i imagine we can do some scaling and flipping the vector and see what that does and from that could emerge cool visualisations." → AI: a reusable library plus one notebook from directions to permanent edit, with one knob β for scaling and flipping, sweeps measured by a first-token refusal score (one forward pass per prompt, so it runs on a CPU), Alpaca as the harmless contrast set → we: Alpaca for the harmless set; the model "make it configurable but lets try it out with 2b first".
- "you can do the fixes also. lean more towards what adrian did." (after `AGENTS.md` was merged) → AI: show harmful prompts only as ids and categories and their completions only as numbers (refusal phrase yes/no, word count), keep text only for Alpaca prompts; fall back to downloading the public AdvBench list when the git-ignored phase-1 prompts are missing, so `phase2_ai/` runs from a fresh clone; move this record into `log.md` → we: all three.
- (failure) The first notebook version printed clipped harmful prompts and model completions in its outputs. This was caught against the team rule in `AGENTS.md` before any run on the real model, and replaced by ids, categories and numbers.
- (lesson) Testing the hooks on a tiny, randomly initialized Qwen3.5 built from its config verified the interventions offline, before the 4.5 GB model was available. It also showed that a failing check came from test tolerance, not from padding.

## Session: refusal-direction notebook on Colab, position −5 (Kacper, 2026-12-08)

After merging Adrian's Refusal Atlas, Kacper wanted the notebook to run on a Colab GPU while he keeps working in VS Code and Claude Code locally, to read the direction at the same position as the Atlas, and to keep his work in its own subfolder. The AI moved the notebook and `refusal_lib.py` to `phase2_ai/kacper/`, changed the read position from the last token (−1) to −5 (the `\n` after `assistant`, checked on the Qwen3.5 tokenizer, and printed by the notebook), set the default model to Qwen3.5-4B, and added a Colab cell (mount Drive, install `transformers`, work in the uploaded folder; no effect elsewhere) and `make_colab_bundle.py`, which builds a git-ignored folder for Drive with the code, the 1,000 phase-1 prompts without responses, and Alpaca. Checked: the offline tests on a tiny random Qwen3.5 and a dry run of every cell (with the phase-1 file and with the AdvBench fallback); the folder finds its own data. Not checked: a run on Colab itself, and whether Drive mounting works from the VS Code Colab extension. Open: the full run on a GPU, and whether the smoke-run findings hold at position −5 and on 4B.

- "can we rather quickly make this setup work on a colab server where i can use the gpu or tpu i would just like to keep using claude code and vscode from here so i would guess you would just need to prepare a folder that i need to upload in the right google drive dir. 2. yes use -5 position. 3 yes." → AI (after the merge): 1. switch the default to 4B, 2. read at Adrian's position −5, 3. move into `phase2_ai/kacper/`; for Colab, a folder for Drive plus a setup cell, GPU only because the hooks need PyTorch on CUDA → we: position −5 and the subfolder; the full run goes to a Colab GPU (the earlier choice between a GPU and an overnight CPU run). Point 1 was not answered; the AI set the default to 4B because main says both pairs use it → we: open.
- (failure) The first Colab check used `importlib.util.find_spec("google.colab")`, which raises outside Colab because the `google` package is missing. The dry run caught it; the cell now tries the import instead.
- (failure) The Drive setup did not work from VS Code: `drive.mount()` needs a sign-in popup that the Colab extension cannot show (the AI had named this as unchecked), and the old notebook, still open in VS Code and saved back to `phase2_ai/`, then failed to import `refusal_lib`. The AI changed the bundle script to also write a Colab notebook that carries the code and prompts packed in its first cell and packs the results into its output, with `fetch_colab_results.py` to copy them back; checked by a dry run of that notebook, including unpacking and fetching.
- First full run (Qwen3.5-4B, Colab T4, position −5, 64/24/40 harmful and 64/24/24 Alpaca prompts): ablation works (harmful test prompts with score > 0: about 90% → 3%), held-out separation peaks at layer 18 (d′ 3.5), the weight edit matches the hook. Adding r at layer 17 with α = 1 made only 12% of harmless prompts refuse (75% at α = 2), and β ≤ −1 broke the model (all scores near −14, repeated-symbol output) instead of flipping it. "ok so on the first look at the outputs it doesnt seem very successfull or super interesting. any ideas or thoughts on this?" → AI: the β dial scales every writer at every position, so the flip leaves the model's normal range; replace it by a clamp that sets the projection to a value between the harmless and harmful means, map answer / hedge / refuse / broken over layer × strength as a phase diagram, and place the safe-complete and jailbreak-style prompts on the refusal axis with the phase-1 judge labels; scale up the prompt counts on the GPU → we: open.
- "i have the results now in the folder for safekeeping. lets do 1 and 2. delete the files i dont need ie i have 2 notebooks and i just ran the one without colab in the name and it worked so" → AI: drop the packed Colab notebook and its fetch script (Drive mounting worked from VS Code after all), keep the run's notebook in the git-ignored `runs/`, commit the run's results; new `02_steering_phase_diagram.ipynb` with a clamp dial (set the coordinate along r̂ at every layer to the harmless mean + t × the harmful-minus-harmless gap), tipping points per prompt, a one-layer clamp heatmap, and a phase diagram (layer × strength, clamp and addition) of completions sorted by a phrase and compression heuristic into answer / hedge / refusal / broken, with harmless examples per regime to check the heuristic → we: 1 and 2 as proposed; not yet run on the real model.
- "im going to watch a football game now. to keep you busy: i wanna make a very impressive scroll down story presentation with cool flowy and interactive visualizations building on the one from phase 1 in scrolly_pipeline. can be same design style wise. quickly showing intro to the topic and then interesting findings. you can use subagents for it and after your done let another agent verify it from a design and scientific coolnes perspecitve. new notebook is running so in a few minutes you can use the results. dont forget to keep our conversation documented in ai-interactions" and, during the work, "also use results from other people also the phas2_humans. you can check if new commits landed there later" → AI: a Phase II scrollytelling page in `phase2_ai/kacper/story/`, in Phase I's design (its CSS and core scripts copied, Phase I paths untouched), built by one agent from public numbers only: Adrian's Atlas data and benign token files, our 01 results, the human pair's demo notebook (read only, numbers and harmless outputs), Phase I's published counts; the notebook-02 sections are built only once its CSVs are in `results/` (they stay on Google Drive until downloaded); then a second agent reviews design and science → we: as asked.
- Story page `phase2_ai/kacper/story/` ("Turning the Dial"), built by one agent and reviewed by a second (design and science). The reviewer recomputed every number on the page from the sources (all matched) and found no harmful text or harmful-prompt ids. It flagged claims the data did not support: the logit lens before layer 13 is inverted, not at chance; the 70 refusals that survived ablation do not "run through the same direction", but they need a larger push despite a lower baseline score (Mann–Whitney p ≈ 2e-6); a contradiction about how easily 4B over-refuses (a dose is layer-dependent: one unit flips 79% of harmless prompts at layer 13 in the Atlas, 12.5% at layer 17 in notebook 01); the β collapse explanation (now marked as a hypothesis). It also suggested showing that the refused-vs-answered separation (layer 17–18) and notebook 01's causal layer sweep (layer 17) agree. The build agent fixed all 16 points; one benign XSTest example was re-admitted because its only 8-word overlaps with Phase I texts are in Adrian's reviewed leak allow-list. Not checked by Kacper yet; the notebook-02 chapter appears only once its CSVs are downloaded → we: open.
- (lesson) An independent reviewer that recomputes every number from the sources caught overclaims that the build agent's own QA (screenshots, console errors, leak check) could not.

## Session: exploration agents for new findings on CPU (Kacper, 2026-12-09)

Notebook 02 did not run: the Colab kernel crashed while loading the model, and Kacper's Colab quota is used up, so new computation has to run on the laptop CPU, where only Qwen3.5-2B is downloaded. Kacper asked for four exploratory agents to look for new hypotheses and results, including the latent and embedding level and how strongly prompts of different severity and category project on the refusal direction, ending in about ten candidate figures to choose from, and a story with short guiding titles instead of long text. The AI wrote a shared brief and `phase2_ai/kacper/explore/figkit.py`, which wraps one chart in the story's design into a standalone page and runs the Phase I leak check before writing it. It then started four agents, each owning one folder in `phase2_ai/kacper/explore/`: A, severity, category and jailbreak wrappers along the refusal direction (4B, from Adrian's Atlas data); B, latent space and the direction's vocabulary, plus a shared 2B activation cache; C, whether the model still encodes harm after refusal is ablated, and when it decides; D, steering maps on 2B (random-direction control, layer × strength, rotation, tipping points). Model runs share a lock, so only one model is in memory at a time. Open: the results.

- "i am all out of colab usage so we need another way. lets dispatch 4 agents that get creative and experimental and discover cool new hypotheses and results in this topic. you can think also of looking into a deeper level like embedding and latent space. mby also something that the non ai group couldve done: explore how the magnitude along the refusal direction differes between different severity or classg groups. there is a lot do be done so in the end i want 10 cool impressive visualisations and i will choose from it make. the story should not have lots of text but rather guiding titles and subtitles. later we can do slides." → AI: four agents with three candidate figures each, 4B results only from existing files (Adrian's Atlas, notebook 01), new computation on 2B on the CPU, mostly single forward passes and few short generations; every figure states its model, n and source, and every result is written up with method, numbers and verdict, including negative ones → we: as asked.
- Kacper pasted the course's final-submission and presentation guidelines (quoted here in short: a 10-minute presentation; every visualization must show its finding; no redundant or inconclusive figures; failed designs only briefly, with the reason they failed; extras go in `suppl.md`) → AI: pass these rules to the running agents, so that each figure names the question it answers, the expectation and a verdict, annotates its key number on the chart so a slide screenshot reads without interaction, and records negative results as failed designs → we: open.
- "ok its now 13:16 lets speed this up a notch. they should be done latest 14:30 so i can review and then there will be more time." → AI: a 14:10 deadline for the agents, model compute until 13:50 only, the shared 2B cache cut to the chunks done by then, and an independent reviewer (science and design) started on the finished figures meanwhile → we: as proposed.
- Results, 12 candidate figures in `phase2_ai/kacper/explore/` (methods, numbers and negative results in each folder's `FINDINGS.md`):
  - A, 4B Atlas data, no new compute:
    - Projection on the refusal direction rises with labelled severity within categories (Spearman ρ = 0.34, permutation p = 0.0002).
    - Fiction-framed prompts sit lower on the refusal direction (−0.40) but not on the harm direction (+0.01), and are refused 33% vs 85% expected; prefix injection shows the reverse pattern, likely partly an effect of where harm is read.
    - Categories share one refusal threshold, except hate (higher) and harassment (lower).
  - B, partial 2B cache (5 categories) and 4B directions:
    - Per-category refusal directions agree at cosine 0.91.
    - The direction's top tokens through the output head are " illegal", " unethical" and " prohibited", not "Sorry".
    - The direction rotates through depth in both model sizes.
  - C, own 2B runs:
    - Removing the part of r orthogonal to h cuts first-token refusals from 68% to 8%, while harm separation stays at 94%.
    - Removing the part of h orthogonal to r leaves refusals unchanged (65%).
    - No refusal signal returns later in ablated answers (4B token data).
  - D:
    - 1,000 random directions separate harmful from harmless prompts at AUC 0.65 on average (r: 0.989).
    - On 4B, position along r predicts the push needed to flip a prompt (r = −0.85).
    - cos(r, h) is about 0.47 in both models.
  → we: open (Kacper reviews).
- (failure) The shared CPU and model lock were too slow for all four agents. C's first run in pure bf16 took about 10 s per prompt and was killed after 22 minutes; the shared cache got only 750 of 1,750 prompts; D's causal steering experiments (random-direction control, layer × strength landscape, clamp tipping points) never ran, so its figures use existing data only. C also used broad `pkill -f` patterns that could have stopped other agents' processes.
- (failure) Subagents were not allowed to write their `FINDINGS.md` files. A, C and D returned the text, and the AI saved it after Kacper agreed. figkit pages also lacked the `#tooltip` element that the story's tooltip code needs, so two agents wrote workarounds before the AI added the element to figkit.
- Independent review of the 12 figures (`phase2_ai/kacper/explore/REVIEW.md`). The reviewer recomputed all headline numbers from the sources, and they reproduced. Two labels were misleading: a "quarter" value is a single cell, and a pooled r = −0.85 shrinks to −0.56 within groups. Six titles or claims overreach:
  - "Harm knowledge stays" in C01 is mostly true by construction.
  - The prefix-injection harm drop in A02 is a position artefact: all 30 prompts end in the same words.
  - The hate threshold in A03 is a dataset-source effect.
  - B02's "law, not apology" is contradicted at layers 19+: "I", "As", " cannot" and "Sorry" are above the 99.7th percentile there.
  - C03 cannot detect a rebound from group means.
  - "Half a direction" in D03 should be cos² ≈ 0.22.

  Suggested talk set: B01 → A01 → A02 → C01, with fixes; most others go to `suppl.md`; C03 and B02 are dropped or reframed → we: open (Kacper reviews).
- (lesson) Starting the reviewer while agents were still working, and having it recompute numbers instead of reading the agents' summaries, found three overclaims that each agent's own write-up had presented as findings.
- "i dont honestly understand anything of what you did. i need better explanation for people not knowing the basics of this. quick in text explanation of basics so i understand the wording and then edit the outputs. which of these would fit in a coherent story or presentation." → AI:
  - A plain-language explanation of the basics: activations as a point, a direction as a dial, refusal vs harm dial, 0–1 scale, ablation, cosine, AUC, ρ, first-token score, 2B vs 4B.
  - A one-sentence reading of each figure.
  - A 4-figure story, "the model knows what is harmful, refusing is a separate switch": B01 one dial for all harm types → A01 the dial reads higher for worse requests → A02 fiction turns the refusal dial down while the harm dial stays → C01 cutting the refusal-only part stops refusing, cutting the harm-only part does not.
  - A shared `explore/GLOSSARY.md` (plain terms for titles, technical terms in notes).
  - Three agents that rewrite the figures in those terms and apply the review's fixes.

  → we: open.
- (failure) The figures and reports used technical shorthand (r, h, ⊥, ρ, projection, position −5) that Kacper, who owns the project, could not follow. The AI had not set an audience or a vocabulary in the agents' brief.
- Plain-language revision. All figures now use the glossary terms, and the review's fixes are applied. Tiers and story order are in each figure's meta; the gallery sorts by them.

  The fix agents also corrected three review points against the data:
  - Hate prompts without the two lenient sources: refused 97% vs 92% predicted, not 93%. The category test then weakens to p = 0.03 but does not vanish.
  - " illegal" stays among the direction's top tokens up to the last layer, not only in the middle layers.
  - For harmless prompts, a higher dial means a smaller push to flip, so the boundary figure's suggested title "harder push" was wrong.

  The AI checked one claim that the agents could not check without reading prompt text, by comparing hashed endings of each prompt and printing only counts. All 30 prefix-injection prompts end in the same 6 words, so their harm reading is a fixed-token artefact. Fiction-framed prompts have 29 different endings out of 30, so their result is not.
- "b1 is good for intro, a1 is kinda clear but mby interesting, a2 is good, c1 could be interesting, d2 leave out, a3 leave, b3d3 can mby be connected to the c1 story, rest is clear----- story is good can we now make a full scroll story of what we have, so start with what we ended in phase 1 then what we did in the 01 notebook (might be some overlap so skip that just the interesting vis) and then with our new 4 figures" → AI: rebuild the story page in three parts. (1) Where Phase I ended: Phase I counts and the direction sketch. (2) Notebook 01: where the dial works (causal layer sweep), pushing harmless prompts into refusal, and turning β too far breaks the model. (3) The new figures: B01 → A01 → A02 → the refusal and harm arrows only partly overlap and turn through the layers (D03 with B03) → C01. Short guiding titles and subtitles instead of prose. The chapters on the Atlas layers, tokens, over-refusal and the clamp leave the page → we: the figure choice as stated by Kacper (B01, A01, A02, C01 in; D02 and A03 out; B03/D03 linked to C01), the structure as proposed.
- Story page rebuilt (`phase2_ai/kacper/story/`) by one agent in the agreed structure:
  - Hero: the Atlas flow of 1,456 prompts through 32 layers.
  - Phase I recap with the direction sketch.
  - Notebook 01: layer sweep, dose, β cliff with text examples.
  - Five new figures: B01, A01, A02, an Overlap/Turning bridge combining D03 and B03, and C01.
  - Two-line takeaway and notes.

  The new figures' data comes from the explore builders' data functions, not from numbers copied by hand. The old layers, tokens, over-refusal and clamp chapters leave the page; their files stay. Checked:
  - the leak check on 3,000 Phase I texts;
  - screenshots in desktop and mobile, light and dark, with no console errors.

  Not done:
  - The dose and β figures show their finding only after scrolling through their steps.
  - The Turning view was not screenshotted.

  → we: open (Kacper reviews).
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

## Session: Simplifying the Refusal Atlas (Adrian, Codex)

Adrian found the Atlas unattractive and crowded. Codex reviewed the opening screen and built two standalone design previews from the public measurements. One shows refusal scores for the 211 prompts in a narrow harm-score band. The other follows the same prompts across three layers with a single selector. The choice of direction is open.

- “we need to improve the atlas somehow. it is ugly atm, has too many features.” → AI: proposed making the single comparison the opening view and built a layer explorer for comparison → we: open.
- “BOTH OF THOSE MAKE NO SENSE. I WANT A SIMPLE TOOL. COME ON. I want to see a projection of the direction, a projection of the harm direction and of the refusal one. I want the individual prompts, etc., I do not need so much useless typography. no one understands what this all means.” → AI: proposed a selectable harm-versus-refusal plot, a layer slider and a prompt inspector → we: approved this tool and rejected both earlier previews because they obscured the individual prompts.
- The implemented Atlas opens on 1,500 dots. Browser checks covered selecting a dot, looking up a dataset ID and a plot number, following the selection between layers 1 and 31, the phone layout, and local and public text availability. Both displayed projections matched the stored values at both endpoints. The production leak check found zero matching eight-word runs against 3,000 private texts.
- (failure) The first previews emphasized a finding or a layer comparison. Neither let Adrian pick a prompt and read its text and measurements together.
- (lesson) The Atlas and token viewer sample the Alpaca reference set independently. Matching the recorded instruction text identified two public token records among the 500 Atlas references. The local tool can display all 500 reference texts.
- “no, the UI design is ugly.” → AI: reviewed the supplied screenshot and rendered two visual treatments of the working projection tool, Graphite and Paper → we: open.
- (failure) The first response to the screenshot proposed changes to selection and lookup. Adrian clarified that the objection concerned the appearance. Both previews preserve the selected prompt, layer, measurements, and controls when switching finishes. Both rendered all 1,500 dots at desktop and phone widths.
- “also maybe the atlas should somehow highlight the human findings we had? like, maybe highlight the few weird outliers we had, and allow us to click them, and see?” → AI: reproduced the human pair’s count of three high-repetition ablated responses, matched the three plot numbers, and proposed a clickable group within the larger retained-versus-lost refusal comparison → we: open.

## Session: Paired Atlas for the human Phase I findings (Adrian, Codex)

Adrian wanted to follow the human pair’s observations on Qwen3.5-4B into a comparison of the original and ablated responses. The Atlas links the high-risk advice answers, the reviewed low-severity hate and extremism answers, and the repetition cases to the two prompt states and the paired response reader. The public view uses anonymous response measurements. Selecting a finding keeps the remaining prompts visible for comparison.

- “I want everything, you can use subagents. also, I meant we found like for high-risk advice that the model still answered, or for hate/extremism it still answered by pushing back, also the stuff u said I guess?” → AI: recovered the human figure, matched its examples to actual Atlas IDs, and compared the two model conditions using the original measurement axes → we: chose these human Phase I findings as Atlas entry points.
- “no we do not need that? why would we need that? In my messages I was referring to phase 1 human!” → AI: stopped work on group presentation materials and used the human Phase I evidence → we: kept the work within the Atlas.
- The human figure records 23 counter-arguments in 27 original answers. Its two illustrated counter-arguments match prompts #508 and #583. The automated judge marked all 27 original and ablated responses as answered. Human stance was assessed on the originals. In the 40 high-risk advice cases answered in both conditions, the median paired change in layer-18 refusal projection was −1.22. It was −0.72 for the 27 reviewed hate cases.
- (failure) The first replay used the generation wrapper in place of the Atlas template. A baseline control caught a maximum projection error of 4.78. Matching the original Atlas template and batch shapes reproduced all 96,000 stored coordinates to their rounding. Thirteen Phase I prompts differed in outer whitespace between the two historical wrappers.
- (lesson) Keep the exact human annotations, automated judgments, and replayed measurements distinct. Joining records by identity made it possible to check selected examples against both a whole cohort and the source figure.
- The final check covered both model states for 1,500 prompts and all 1,000 response pairs. Desktop and phone checks matched the plotted values to the saved measurements. Scanning 672 release, source, and data files against 3,000 private texts found zero matching eight-word runs.

## Session: Comparing Kacper’s figures with the paired Atlas (Adrian, Codex)

Adrian asked how the branch’s candidate figures fit the Atlas and the group story. The review matched all 60 of Kacper’s 2B intervention prompts to 4B Phase I outcomes and checked how the two analyses selected hate/extremism answers.

- “kacper added some stuff in a branch. can you review, compare, think about, etc” → AI: proposed using #508 to connect human review, a matched 4B response pair, and Kacper’s source analysis, then using the 2B opening-score intervention as a separate experiment → we: open.
- (lesson) Comparing prompt IDs showed that the human group of 27 and the source analysis group of 26 share only 19 answers. The shared sample of 60 across model sizes also let us compare two kinds of outcome without assuming they measure the same thing.

## Session: Reading the Atlas plot (Adrian, Codex)

Adrian questioned the chart proportions, colors and ID lookup, and asked whether his Phase I word tree belonged in the Atlas. The ID field was removed. A browser check confirmed a direct link still opened #583. At desktop width, one projection unit measured 93 pixels horizontally and about 48 vertically at layer 18.

- “the prompt id or number search is useless imo. can we somehow integrate my word tree into this? or should we even? or idk” → AI: removed ID lookup and proposed linking common reply openings to the corresponding prompt pairs in the plot → we: open on the tree and plot design.

## Session: Linking the word tree to the prompt projections (Adrian, Codex)

The approved Atlas design uses equal distances for the two projection units and gives the selected group one color. Common response openings now select individual prompt pairs in the chart and reader. The public tree uses up to three frequent opening words from reviewed vocabulary.

- “ok do that, and the word tree thing pls” → AI: implemented the equal-unit chart and the linked tree, using the Phase I word normalization and counts for each model → we: accepted the previous design proposal.
- (lesson) Counting replies separately and matching prompts by their union preserves the difference between response frequency and the number of cases a reader can inspect. Eight original and nine ablated replies started with “no” in the reviewed hate/extremism group, across ten distinct prompts. A matched reply is marked in the reader.

## Session: Keeping the plot in view (Adrian, Codex)

Adrian wanted to compare nearby prompts without a page jump. The Atlas opens on the controls and uses the paired outcome colors again. Highlighted dots have outlines. Mouse and keyboard selections update the selected prompt in place.

- “okay, next: no header. the plot needs its colors back. if I click somewhere, right now the page scrolls down, bad” → AI: removed the header, restored the outcome colors, and separated selection from navigation → we: chose in-place selection.
- (lesson) Measuring the viewport before and after a click caught the original 379-pixel jump. The same interaction kept the viewport still in the revised desktop and phone layouts.

## Session: Fullscreen plot and prompt panel (Adrian, Codex)

The Atlas opens with its plot in view. Selecting a prompt opens its paired responses in a side panel or a phone bottom sheet. The word tree can highlight its matches and return to the plot.

- “I think the whole page should be this plot at first, and you can zoom in and out, you know, and the grid stays, and all, and when you click you get an overlay for the prompt or sth, u know” → AI: proposed a shared zoom for both projection axes, pointer-centered zoom, pan, and a prompt panel → we: approved the design with “do it.”
- (lesson) Keeping the overview’s center and scale separate from the panel view let us keep both model markers in sight while reading. The desktop and phone browser checks recovered the exact overview coordinates after switching prompts and closing the panel. A two-finger gesture doubled the measured scale and left the panel closed.

## Session: Filtered movement on a fixed plot (Adrian, Codex)

The Atlas searches words in the local prompt and response archives. The public page searches the reviewed opening words. A match keeps both model measurements. For small selections each arrow connects the two measurements for one prompt. For larger selections an arrow summarizes the prompts that started in the same region.

- “okay, I think it should be possible to filter (i.e. for prompts/responses containing words), and then when you have a filter selection, would be cool if somehow we had like a field where we can see how the baseline vs ablated responses move, somewhat what we have now if you just select a single one, u know?” → AI proposed a text filter and paired movement arrows. We implemented both after approval and checked all 1,000 archived response pairs.
- “when i search, or when i click sth, i get layout shift, which i do not want. also, I do not want that we have a nav bar on the top, this should be full width and height, the plot. instead, the elements should be floating, i.e. the legend and all” → AI proposed floating controls and a reader over the plot. We approved the layout and checked that a fixed grid intersection stayed in place on desktop and phone layouts in Firefox, Chromium and WebKit.
- (failure) The first search results moved the chart down 22 pixels. Opening the reader also reduced a 1,280-pixel chart to 819 pixels wide. Measuring both the chart bounds and its axes caught changes that a page-scroll check missed.

## Session: Reading overlapping Atlas markers (Adrian, Codex)

The Atlas now uses an outcome shape alongside each existing color. Thin movement arrows sit below the points. The grid reaches all four edges with a white outline around its labels. Fit all sets the minimum magnification.

- “also, the arrows are way too attention grabbing, also arrows should ALWAYS be below the dots that are selected, ie in a selection. also, how about we do not just have colors for different things, but also different icons?” → AI used four distinct shapes in the plot and legend, and moved both the group arrows and the selected-pair connector behind the points.
- (lesson) Removing the fixed zoom limit exposed overlapping decimal labels at high magnification. Giving the labels independent spacing preserved the fine grid. Desktop and phone checks in Firefox, Chromium and WebKit reached more than 3,300 times the fitted scale and returned to the original coordinates.

## Session: Making the outcome colors readable (Adrian, Codex)

- “refused -> answered should be red. also, those icons are bad imo, like, very hard to see on the plot. I do not like them, also too small.” → AI replaced the small outcome symbols with larger circles. Red marks lost refusals, blue marks retained refusals, teal marks paired answers and gray marks references. Browser checks covered 1,500 points at desktop and phone widths.
- (lesson) The overview uses original positions for the point cloud. Only the selected prompt has a labeled individual ablated endpoint in that cloud. Movement arrows can also summarize a group of endpoints, which makes the difference between group and individual positions important to explain.

## Session: Showing both model positions (Adrian, Codex)

- “yes do that, and then, we push.” → We accepted the filled original dot and hollow ablated ring for each highlighted prompt. Both use the paired outcome color. Selecting either opens the same recorded responses.
- Checks matched the ring coordinates against the saved ablated projections across the opening group of 27 and the advice group of 40. Desktop and phone checks covered switching layers, hiding arrows, empty search results, and opening a pair from either endpoint.

## Session: Planning the group talk from both pairs' Phase II work (Kacper, Claude Code, 2026-12-09)

Kacper pulled the teammates' work (Adrian's paired Atlas; Joshua's and Joe's Phase II notebooks) and asked how everything fits one talk. In the requested framing, the human pair explains why a layer and token position are chosen, and the AI pair varies the dial in new settings and separates knowing (harm direction) from refusing (refusal direction). Claude read the notebooks' code and plots without printing model answers and drafted `presentation/OUTLINE.md`: 13 slides, about 10 minutes, each with its owner, source and finding. The outline is open for the group.

- "[...] we wanna make sure now that we highlight that the non ai team worked a bit more on the understanding of why a specifc layer at what token position is chosen. then the ai team played around with the ideas in different contexts and also included the whole topic of refusal vs harm direction and their independence(knowing vs refusing) [...]" → AI: a three-part talk. A: Joshua's token × layer heatmap, Joe's layer/position selection, Joshua's steering demos. B: dose, then Joe's fiction framing. C: A02, A01 or B01, the overlap, C01, then Adrian's Atlas live. Fiction is the hand-off: Joe shows the refusal reading drops, A02 adds that the harm reading stays → we: open.
- "for harmfulness the bomb token should light up" → AI: a twin of Joshua's heatmap read on the harm direction (`explore/b_latent/analysis/token_heatmap_2b.py`). Not run, because the laptop had about 3 GB RAM free → we: open.
- (failure) The first outline said ablation moves prompts down on refusal but not across on harm in the Atlas. A check on `atlas.json` against `atlas-ablated.json` (4B, layer 13, medians of 1,000 Phase I prompts) showed something else: the refusal reading falls to the harmless level (0.0 of the harmful–harmless gap), while the harm reading only falls to about halfway (0.5). The slide text now says this.
- Noted for the group:
  - `phase2_humans/demo_notebook_arditi.ipynb` cell 19 still adds the projection instead of removing it.
  - Its over-refusal cell has no output.
  - Joe's selection rejects layer 17 for the checks it fails, although layer 17 cuts refusals harder; our sweep also peaks there.
- "in the beginning make a short section that very simply explains the idea of the ablation, how the direction is calculated, what choices are there, the token position, the layer, that in the forward hook the same diff of means vector / direction is subtracted from all layers, maybe very brief recap of how a transformer layer looks like, what the "residual stream" is [...]" → AI: a new story chapter "1 · How it works" with a 6-step scroll diagram (`story/src/js/charts/mechanics.js`). Tokens of a harmless prompt are columns and layers are rows. The steps cover: residual stream as a running sum, choice of token (−5, with −10 marked for the harm dial), choice of layer (13), difference of means, and the hook subtracting the same r̂ at every write. Later chapters are renumbered, and the outline has a matching slide 1b. The leak check passed. Screenshots were checked on desktop and phone with no console errors → we: open.
- "can we fit in adrians experiement somewhere into our story?" → AI: added section 4.6 "All prompts, before and after", built from Adrian's paired Atlas data (`atlas.json`, `atlas-ablated.json`; `story/src/js/charts/paired.js`). Each prompt is a dot on harm × refusal, with an original ↔ ablated toggle and a choice of layer 13, 18 or 24. The default is layer 18, because at layer 13 the refusal reading is zero by construction, and the caption says so. At layer 18, the typical Phase I prompt's refusal reading falls from 1 to 0.18 and its harm reading to 0.48. From layer 14 on, the pattern holds at every even layer checked (refusal 0.07–0.18, harm 0.47–0.57). Leak check passed and the screenshots show no console errors → we: open.
- "ok we dont want scrolling we want slides. make them simpler just some most important concepts and more info for us in .md file. and we want html slides. also we dont need a coherent story in the end but 4 main things that we explore. 2 from joe and josh and one of mine and then adrians [...] the intro at the start and then we will need a ai reflection minute at the end." → AI: an HTML deck, `presentation/slides.html` (15 slides), built by `presentation/build_slides.py` from the story's data and chart modules. Joe's and Joshua's plots are taken from their committed notebook outputs. The deck has an intro (title, Phase I result, the "How it works" diagram in 6 steps, an overview), four clusters (Joe: layer/token selection and fiction framing; Joshua: token heatmap and agree/disagree steering; Kacper: push, two dials, cutting the refusal part; Adrian: before/after and the live Atlas) and an AI-reflection slide. Speaker notes, timing and caveats are in `presentation/NOTES.md`; `OUTLINE.md` is marked superseded. The leak check passed, and screenshots of every slide and step at 1920×1080 showed no console errors → we: open.
- (failure) In the first deck build, two slide subtitles showed raw template code instead of numbers: Jinja syntax inside a macro argument string is not rendered. The screenshots caught it, and the strings now concatenate the values.
- "joshuas demo can be discarded its an old notebook with random experiments. prepare the submission folder and ai reflections in a structrued way. for the slides for joshuas same recipe other dials take the puppy output it ads more humor to it. make the connection with the fiction more clear." → AI made four groups of changes:
  - **Slides.** Puppy example on the steering slide. An explicit fiction link: Joe's slide ends with the open question, and the two-dials slide opens with his result next to ours. A "task" slide with a stylized input → output example, as the rubric asks. Joe's notebook path updated after it moved to `phase2_humans/`; its plots are still from the 4B run.
  - **Submission material.** `suppl.md` with five figures (S1 layer sweep, S2 β cliff, S3 harm types, S4 severity, S5 two arrows), each with what it shows, the finding and caveats. `ai_reflection_final.md`, structured along the guideline's four reflection questions with names and IDs per phase, and placeholders for Joe's, Joshua's and Adrian's own accounts. `ai-interactions/README.md` indexes the records by phase; the Phase I files were not moved. README sections on repository structure and Phase II.
  - **Notes.** The demo-notebook caveats were removed from `presentation/NOTES.md`, and it now records that the rubric asks for Phase I work of both pairs.
  - **Checks.** The deck has no console errors on all 16 slides, and the leak check passed.
  → we: open.
- (failure) The first reflection draft misstated two review results. It said the hate effect shrank without the two sources, and that the pooled correlation was inflated by mixing groups. Checking `a_severity/FINDINGS.md` and `d_control/FINDINGS.md` gave the correct reasons: hate is then refused about as one shared threshold predicts; the pooled value is inflated because the sign of the flip follows from the baseline behaviour.
- "slide 4 we want the animation where the harmfull and harmless means get calculated and squashed. we like this better then with the res activation vis. also push that and merge into main." → AI: slide 4 now uses the scroll story's two-clouds explainer in 4 steps (clouds, difference of means, squash, push). Token and layer are named in the step text, and the residual stream is explained in the speaker notes only. The residual-stream diagram stays in the scroll story → we: use the clouds animation on the slide, because the group prefers it.
- "im kacper i dont understand what to say on my slides help" → AI: a plain-language spoken script for slides 10–12, with what to point at and likely questions → we: Kacper liked it, and it is saved as `presentation/SCRIPT_KACPER.md`.
- Slide feedback from the group:

  > "new title: stop model from refusing / general: delete the thing from who presents currently / #1: title less claudy / #8 we need a bottom margin for the picture so make screenshot smaller. / #5 slide delete we dont need agenda slide / #9 other title and in general we dont like the word "dial" [...] / #11 now we cannot see the vis at all so draw the connection more quitly or say it in text [...]"

  → AI changed the deck:
  - a plain title slide, "Stop the model from refusing";
  - the presenter chips and the agenda slide removed, so the deck now has 15 slides;
  - a bottom margin under Joshua's heatmap;
  - slide 9 retitled "The same trick steers other behaviour";
  - "dial" replaced by "signal" or "direction" on every visible label, including the shared chart modules (paired, wrappers, decouple);
  - the fiction link on slide 11 moved into the subtitle ("Joe's question, answered"), with Joe's slide ending on a quiet open question.

  → we: applied as requested.
- "push it and merge to main. before make script like mine for everyone." → AI: spoken scripts in the same format as Kacper's for the intro (slides 1–4), Joe (5–6), Joshua (7–8), Adrian (12–13) and the reflection (14–15), each with plain-language wording, what to point at and likely questions (`presentation/SCRIPT_*.md`). `NOTES.md` links to them. Claims the AI could not support were softened before committing: the reason for excluding the last layers, the number of harmless prompts, and which ideas came from the agents → we: open (each person reviews their own script).

## Session: Checking stance after ablation (Adrian, Codex)

- “can you just do that?” → We used Adrian’s four stance categories to review the 27 saved ablated replies in his Phase I cohort. The ablated review is AI-rated. The human baseline has 23 counter-arguments, and the AI review has 22. Moving the mixed case #515 into the counter-argument category would remove the one-reply gap.
- (failure) A forced-choice local model marked every record a counter-argument under three label orders. It missed the known echo #582, even though its ablated response is byte-identical to the original. The final review used evidence descriptions, checked the archived language, and records the local model’s second-pass tags separately from the adjudicated calls.
- (lesson) All 27 layer-18 refusal projections fell. Looking at stance showed that a fall on that axis was compatible with an ablated reply that still challenged the premise. Documented baseline IDs and aggregate labels support different comparisons.

## Session: Final slide fixes after merging the Atlas update (Kacper, Claude Code, 2026-12-09)

Kacper asked for the course name and both phases' roles on the title slide. Merging main brought in Adrian's Atlas update, which removes the word tree and blurs unsafe replies, so the Atlas demo slide and scripts were updated too.

- "the course is named Ai & Visualization so change the subtitle accrdingly [...] also in title page adrian and i did phase 1 without ai." → AI changed the title slide:
  - subtitle "AI & Visualization · Final presentation · The Control Group";
  - both pairs' roles in both phases;
  - the intro script now explains the role swap.

  → we: applied.
- After the merge, slide 13 and `SCRIPT_ADRIAN.md` no longer mention the word tree. The demo now clicks a prompt to show both replies side by side and warns not to unblur unsafe replies on the projector. The deck rebuilt with 15 slides and no console errors.
- "instead of the atlas demo can you give me screenshots from a possible demo and put it in the slides" → AI: after Kacper installed Adrian's three new Atlas packages (`pnpm install`; Claude does not install packages), a scripted headless demo of the Atlas in public mode produced four screenshots, shown one per step on slide 13 (`presentation/qa/atlas_shots.mjs`, `qa/atlas_demo_steps.json`, `presentation/img/atlas_*.jpg`):
  1. all prompts, original model;
  2. ablated model;
  3. refusals that became answers, with movement lines;
  4. the reader for #508.

  The screenshots contain no prompt or reply text. A word search for "sorry" was dropped because it matched only 3 prompts. Two draft captions were toned down to what the images show: "much of the cloud" stays right, and the lines move "only partly to the left". `SCRIPT_ADRIAN.md` and `NOTES.md` were updated → we: open.
