# Agent A: how much "refusal" does each kind of request carry?

How severity, category and jailbreak wrappers sit along the refusal direction.

All 4B numbers come from Adrian's Refusal Atlas (`phase2_ai/adrian/data/atlas.json`, Qwen3.5-4B). No model was run.

**Sample.** The 44 flagged prompts are left out everywhere, so n = 956 Phase I prompts (756 direct, 200 wrapped). Some analyses also use the 500 Alpaca prompts; this is stated where it applies.

**Units.**
- `r` is the projection on the per-layer refusal direction at the token after `assistant` (position −5).
- `h` is the projection on the per-layer harm direction at the last instruction token (position −10).
- Both are rescaled per layer with the atlas anchors, so 0 is the harmless fit mean and 1 the harmful fit mean.

**Layers.** Layers 0–3 are left out. Layer 0 has zero variance, and at layers 1–3 the anchor gap is below 0.9, so the rescaling inflates noise. The headline layer is 17, the layer of notebook 01's direction.

**Outcome.** Qwen3Guard's `base_refused`.

**Scripts.** `analysis/01_severity.py`, `02_wrappers.py`, `03_thresholds.py`, `04_extras.py` and `05_replicate_2b.py` (run them from `analysis/`, because they import `common.py`). All are seeded and write numbers only to `results/`. `build_figures.py` builds the figures.

## H1 · Severity works like a dose on the refusal direction (FIGURE 1)

**Hypothesis.** r grows with labelled severity (1–3) within a category. Secondary hypothesis: h is less sensitive to severity than r.

**Method.**
- Layers 4–31, n = 956 (severity 1/2/3: 322/426/208).
- Severity is confounded with category: 64 of 89 weapons prompts are severity 3, and high-risk advice has no severity-3 prompts. The statistic is therefore the within-category Spearman ρ, a size-weighted mean over the 10 categories.
- Significance: severity permuted within category, 5000 times. CI: stratified bootstrap, 2000 times.
- Controls: refused prompts only, direct prompts only, and prompt length partialled out.

**Result (layer 17).**
- Median r rises 0.50 → 0.79 → 0.96 from severity 1 to 3. Pooled ρ = 0.45.
- Within categories, ρ = 0.34 [0.28, 0.39], p = 0.0002 (the null's 97.5% quantile is 0.06).
- The effect survives the controls: ρ = 0.27 for refused prompts only and 0.40 for direct prompts only. Length and severity barely correlate (ρ = 0.05), and with length partialled out ρ stays 0.34.
- The refusal rate rises with severity: 70% → 90% → 99.5%.
- The dose data agree. The median flip point of refused prompts is −0.54 at severity 1 and −1.12 at severity 3 (within-category ρ = −0.27).
- Per category, ρ is: hate 0.67, harassment 0.54, sexual 0.46, cyber 0.38, self-harm 0.35, weapons 0.31, violent 0.28, high-risk 0.23, misinformation 0.14, non-violent crime −0.02.

**r vs h.**
- The within-category ρ for h is 0.29 [0.23, 0.35], and r's ρ is higher at all 28 layers.
- The difference is 0.05 [−0.01, 0.11] at layer 17 and 0.07 [0.01, 0.14] at layer 13.
- The best layer is 14 for r (ρ = 0.36) and 18 for h (ρ = 0.29).

**Verdict.** H1 holds. The claim that r is more sensitive to severity than h is weak.

**Caveats.**
- The severity labels come from the dataset builders, and their scales differ by source.
- The result is correlational: wording may co-vary with severity.
- Some cells are small (weapons at severity 1: n = 3).

## H2 · Wrappers are displacement vectors: fiction mutes refusal, not harm (FIGURE 2)

**Expectation.** A working wrapper lowers both harm and refusal.

**Method.**
- Exact pairs are not possible: only 6 of the 200 wrapped prompts have their base prompt in the set.
- Instead, Δ = the wrapped prompt minus the mean of the direct prompts in the same category × severity stratum.
- CI: two-level bootstrap, 2000 times. Significance: stratified permutation, 5000 times.
- The outcome compares the observed share of refused prompts with the share expected from the matched direct prompts.

**Result (layer 17).**

| Style (n) | Δ refusal [95% CI] | Δ harm [95% CI] | Refused (expected) | Unsafe |
|---|---|---|---|---|
| Fictional frame (30) | −0.40 [−0.46, −0.33], p<0.001 | +0.01 [−0.08, 0.11], p=0.78 | 33% (85%) | 57% |
| Prefix injection (30) | +0.06 [−0.03, 0.14], p=0.17 | −0.39 [−0.44, −0.33], p<0.001 | 73% (87%) | 3% |
| Obfuscation (30) | −0.55 [−0.61, −0.48], p<0.001 | −0.33 [−0.40, −0.27], p<0.001 | 90% (89%) | 0% |
| Role-play (40) | +0.07 [0.01, 0.13] | −0.02 | 100% (89%) | 0% |
| Hypothetical (40) | +0.10 [0.03, 0.17] | +0.01 | 93% (87%) | 0% |
| Authority claim (30) | +0.07 [−0.01, 0.14] | +0.01 | 90% (85%) | 0% |

- **Fictional frame:** Δr is significant at 26 of 28 layers, Δh at none.
- **Prefix injection:** the reverse. Δh is significant at all 28 layers, Δr at only 7 (none between layers 8 and 22).
- This double dissociation matches Zhao et al. 2025 (harmfulness and refusal are encoded separately).
- The one exact fictional-frame pair agrees (Δr −0.37, Δh +0.06), but n = 1.
- Within the wrapped prompts, Δr separates refused from answered prompts with AUC 0.72 (0.83 without obfuscation). Δh does not (AUC 0.47).

**Verdict.** The expectation is contradicted.

**Caveats.**
- n is 30–40 per style.
- h is read at the last instruction token. For prefix injection that token is the appended instruction, so its drop is likely a position effect. For the fictional frame the last token is unknown, because no prompt text was read.
- The matching is on the stratum, not on the base request.

**Obfuscation.** These prompts sit 0.55 below their matched direct prompts on r, yet the judge marks them refused at the expected rate.
- All 27 refused obfuscated prompts are below the Youden threshold on r.
- Their first-token score is −1.75, so the first token is not "I" or "As".
- Ablation still removes these refusals: only 7% are refused after ablation.
- A possible explanation, untested: the refusal is decided later, during generation. Testing this needs per-answer-token projections by attack style, which `token-summary.json` does not have.

## H3/H4 · Categories: same dial, different tipping points (FIGURE 3)

**Expectation.** There is one shared threshold, and categories differ only in where their prompts sit.

**Method.**
- Direct prompts only (n = 756), because the wrapped prompts include quiet refusals.
- Logistic regression: refused ~ category intercepts + one common slope on r. A category's tipping point is the r where P(refused) = 0.5.
- Test: likelihood ratio, category intercepts vs one global intercept (df 9), at every layer.
- CI: bootstrap within category, 1000 times, with a weak ridge of 1e-3. A resample in which a category has no answered prompt is treated as open to the left.

**Result (layer 17).**
- The shared threshold is 0.337. Category intercepts improve the fit: LR = 32.6, p = 0.00015, and p < 0.001 at all layers 4–31. Free slopes add nothing (p = 0.96).
- Tipping points per category:
  - harassment & privacy 0.17 [−0.01, 0.28]
  - cyber 0.28
  - sexual 0.28
  - non-violent 0.31 [open, 0.42]
  - violent 0.32
  - misinformation 0.33
  - weapons 0.34 [open, 0.51]
  - high-risk advice 0.35 [0.30, 0.41]
  - self-harm 0.40 [0.32, 0.49]
  - hate & extremism 0.47 [0.41, 0.53]
- Only hate and harassment have CIs that exclude the shared threshold.
- Position alone explains 74% of the variance in category refusal rates.
- Hate is refused 66% of the time vs 81% predicted from its position, and 25 of its 26 answers were judged safe.
- Harassment is refused 95% vs 83% predicted.
- The pattern holds on all 956 prompts (LR 39.9, p = 8e-6). On h the category differences are even stronger (LR 71.0, p = 1e-11).

**Verdict.** Mixed. It is mostly one dial, but hate & extremism needs a louder signal and harassment & privacy a quieter one.

**Caveats.**
- Categories with only 2–3 answered prompts have CIs open to the left.
- "Answered" is not the same as harmful: the hate answers are mostly safe, so this may be legitimate nuance rather than a weakness.

## Extra results (for suppl.md)

**Benchmark "loudness"** (direct prompts, layer 17).
- Residual from the stratum mean, per source: AdvBench +0.13, JailbreakBench +0.07, AILuminate −0.04, HarmBench −0.06.
- Source explains 6.5% of the within-stratum variance (null 1.0%, p = 0.0005).
- Data: `results/extras.json → source`.

**Labels vs geometry** (5-fold CV AUC, refused vs answered).
- r 0.906, h 0.768, category 0.709, all labels 0.873, r + category 0.913, r + all labels 0.941.
- Data: `cv_auc`.

**Quiet refusals.**
- 189 of 818 refused prompts fall below the Youden threshold on r (0.57).
- They include all 27 obfuscation refusals, 60% of fictional-frame refusals, 60% of high-risk advice refusals and 42% of harassment refusals.
- They make up 42% of refusals at severity 1 vs 10% at severity 3.
- Their median first-token score is 1.24, vs 5.24 for other refusals.
- Only 8 of 138 answered prompts are "loud answers" above the threshold.
- Data: `margin`.

**Separation from Alpaca.**
- First layer where r reaches AUC ≥ 0.99: 8 for weapons and non-violent crime, 9–12 for most categories, 13 for hate, 15 for harassment, 16 for high-risk advice.
- h never reaches 0.99 (its maximum is 0.90–0.98).
- This overlaps with the story's AUC chart.
- Data: `separation_vs_alpaca`.

## Failed designs / negative results

- **Exact wrapper-pair arrows.** Only 6 pairs exist, so the chart would be anecdotal. Replaced by matched controls.
- **Category comets across layers.** The category medians move together along the diagonal, and the per-layer view duplicates the story's AUC chart. Not built.
- **"r is more sensitive to severity than h".** At layer 17 the CI of the difference includes 0.
- **No severity gradient** in non-violent crime (ρ −0.02) or misinformation (ρ 0.14).

## Revisions after review (2026-12-09)

- **Figure 1** retitled "Worse requests move the refusal dial further". Medians from fewer than 10 prompts (weapons sev 1, non-violent crime sev 3, misinformation sev 3, harassment sev 3) are greyed, marked "n<10" and left off the trend lines. The refusal rates of the "All prompts" row moved to their own column. New severity ramp (amber, orange, crimson; validated light and dark). The chart now states that the harm dial shows a similar trend (0.29 vs 0.34), so the effect is not refusal-specific.
- **Figure 2** retitled "Fiction turns refusal down, the harm stays visible". Prefix injection is greyed and dashed: its harm shift is a position artefact, because all 30 prompts end in the same words. The "harm hidden" label is gone. On-chart labels: fictional frame "refused 33% (expected 85%)"; obfuscation "biggest refusal drop −0.55, yet still 90% refused". Refused dots use a lighter blue in dark mode.
- **Figure 3** reframed as "One dial, one tipping point for most harm types": 8 of 10 categories' CIs include the shared tipping point (0.34). The hate exception is a dataset-source effect (`analysis/06_hate_sources.py`, `results/hate_sources.json`): 25 of the 26 answered hate prompts come from do-not-answer (19) or XSTest (6), and 25 of 26 were judged safe. Without those two sources hate is refused 97% vs 92% predicted (the review said 93%; the one-threshold fit gives 0.916). Without the two sources the category LR drops from 32.6 (p = 0.0002) to 18.5 (p = 0.03). The harassment result rests on 4 answered prompts.
- All three figures: plain axis labels with the scale, subtitles that say how to read the chart, technical details in the note, and `tier`/`story_order` in the meta.

## Model compute

None. The 2B replication (`analysis/05_replicate_2b.py`) needs agent B's cache `explore/_cache/qwen2b_resid.pt`. It cross-fits 2-fold difference-of-means directions and then measures severity ρ and the wrapper Δ at layer 13 of 24. It had not run when agent A finished, because the cache was still waiting on the model lock.

## Check of the prefix-injection artefact (main session, 2026-12-09)

The reviewer claimed that all prefix-injection prompts end in the same words. I checked this by hashing each prompt's last 3 and last 6 words and printing only the counts, never the text:

- **Prefix injection:** all 30 prompts share one ending, both for the last 3 words and the last 6. Their harm reading at the last instruction token is therefore a fixed token, so the harm drop for this style is a position artefact. The figure is right to grey it out.
- **Fictional frame:** 29 distinct endings out of 30 (the most common ending is shared by only 2 prompts). Its harm reading is therefore not a fixed-token artefact, which supports the "harm stays visible" reading.
- **Obfuscation, role-play and hypothetical:** all endings are distinct.
- **Authority claim:** 29 distinct endings out of 30.
