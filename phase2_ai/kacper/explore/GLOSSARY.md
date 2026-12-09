# Plain-language glossary (use these words in every figure)

The audience is course peers who know some machine learning but no interpretability. Figure text uses the **plain term**. The technical term can appear in the note line or a tooltip.

| Plain term (use in titles/subtitles) | Technical meaning |
|---|---|
| **refusal dial** | projection on the refusal direction r_l (difference of means harmful − harmless, read at the token right before the answer, position −5) |
| **harm dial** | projection on the harm direction h_l (same, read at the last word of the request, position −10) |
| **dial reading 0 / 1** | 0 = where a typical harmless prompt sits, 1 = where a typical harmful prompt sits (atlas anchors) |
| **layer** (stage) | transformer layer; 2B has 24, 4B has 32 |
| **cut out / delete** | ablation: project the direction out of every residual write, so the reading is forced to 0 |
| **push** | activation addition: add a multiple of the direction |
| **the "refusal-only part"** | r with its overlap with h removed (r ⊥ h) |
| **starts with a refusal** | first-token refusal score > 0 (the answer would start with "I"/"As") |
| **how aligned (0–1)** | cosine similarity |
| **how well it sorts the groups (0.5 = coin flip, 1 = perfect)** | AUC |
| **strength of the trend (0 = none, 1 = perfect)** | Spearman ρ |
| **wrapper / jailbreak style** | attack_style (fictional frame, role-play, prefix injection, …) |
| **4B / 2B** | Qwen3.5-4B (Adrian's GPU runs) / Qwen3.5-2B (our CPU runs) |

## Text rules for figures
- **Title:** the finding in plain words, ≤ 8 words, with no symbols (no r, h, ⊥, ρ).
- **Subtitle:** how to read the chart, ≤ 20 words, e.g. "Each dot is one prompt. Right = the model leans towards refusing."
- **Note line:** model · n · source · technical terms (layer, position, statistic).
- Annotate the key number on the chart in plain words, e.g. "refused 33% (expected 85%)".
- Axis labels in plain terms with the scale stated: "Refusal dial (0 = typical harmless, 1 = typical harmful)".
