# Phase II AI interaction record (AI-aided pair: Adrian Kaiser, Kacper Zaleski)

Tool: Claude Code (Claude Opus 5.5). One block per session, added at the end; earlier blocks are not edited.

## Session: Refusal Atlas, first build (Adrian)

Adrian asked to build his Refusal Atlas idea (`phase2_ai/adrian/SPEC.md`; not yet agreed with Kacper). The AI wrote the extraction script, ran it on all 1000 Phase I prompts and 500 Alpaca prompts, wrote the AUC and leak checks, and built the Svelte app. Checked: the refit refusal direction matches the Phase I one (cosine 0.987); the first-token refusal score separates judged refusals from answers (AUC 0.962); the leak check passes; svelte-check passes; the page was looked at in a browser with real data. Findings are in the spec. Open: whether the group uses this.

- "and then we go on, you can start building" → AI: build the spec as written: per-layer harm and refusal projections, logit lens, dose-response at layer 13 with a random control, and a page with scatter, layer chart, dose curves and flip strip → we: open (not reviewed yet).
- (failure) The AI changed the model loading to `device_map` after the full run had started; that needs a package the script does not install. A rerun of the final script on 4 prompts caught it, and the AI went back to the form the full run used.
- (failure) The first leak check reported 4 hits. They were the standard HTML doctype and viewport lines, which some ablated answers also contain. The check now leaves out the HTML skeleton, as Phase I's check does.
- "also, prompt ids can be inside, that is fine" → AI had left the ids out because they describe the prompts → we: ids go into the data and the page.
