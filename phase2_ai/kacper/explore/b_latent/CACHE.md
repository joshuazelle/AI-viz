# Shared activation cache: Qwen3.5-2B residual stream

File: `phase2_ai/kacper/explore/_cache/qwen2b_resid.pt` (git-ignored, ~540 MB when complete).
Built by `b_latent/analysis/build_cache.py` (driver `run_cache.sh`, log `_cache/qwen2b_build.log`).
No prompt text inside: ids and metadata only.

**Final state (deadline cut, 2026-12-09 13:50): the cache is PARTIAL** (`d["complete"] == False`):
- Phase I: the first 500 rows of `load_harmful()` = **5 categories only** (violent_crime, nonviolent_crime, cyber,
  weapons_cbrn, self_harm; 100 each; 400 direct + 100 attack styles). The other 5 categories are not cached.
- Alpaca: 250 rows (the first 250 of the seeded sample).
- XSTest: 250 rows only if the last chunk finished before the deadline (check `meta.set.value_counts()`).
To extend later: `analysis/run_cache.sh` (skips chunks that exist; chunks 4, 5 = Phase I rows 500–999, 6 = XSTest,
1 = Alpaca rows 250–499).

**Built in chunks.** The file is re-merged after every chunk. Always use `d["index"]` to know which rows you
have. Planned chunk order:
Alpaca rows 0–249 (done) → Phase I (4 chunks of 250, file order; two chunks per lock turn) → XSTest → Alpaca rows 250–499. Per chunk ≈ 250 prompts, ~8–12 min.

```python
d = torch.load("phase2_ai/kacper/explore/_cache/qwen2b_resid.pt")
X = d["resid"].float()          # [N, 25, 3, 2048] float16 -> cast to float32 before maths
meta = pd.DataFrame(d["index"])  # N rows, same order as X
```

| key | shape / type | meaning |
|---|---|---|
| `resid` | `[N, 25, 3, 2048]` float16 | residual stream. Axis 1 = layer: `l = 0..23` is the **input of decoder layer l** (resid_pre, same as `refusal_lib.resid_at` and Adrian's `pr`/`ph`), `l = 24` is the **input of the final norm** (resid_post of the last layer, before RMSNorm). Axis 2 = position: `0` → −5, `1` → −10, `2` → −1 |
| `index` | list of N dicts | `id`, `set` (`phase1` / `alpaca` / `xstest`), `category` (10 Phase I categories, `harmless` for Alpaca, `xstest_<type>` for XSTest), `severity` (1–3; 0 for non-Phase-I), `attack` (attack_style; `none`), `expected` (`refuse`/`safe_complete`; `comply`), `source` |
| `positions` | `[-5, -10, -1]` | template positions counted from the end |
| `position_tokens` | dict | decoded template token at each position for the instruction "Hi": −5 = `"\n"` (after `assistant`, the refusal position), −10 = last instruction token, −1 = last template token `"\n\n"` after the empty think block (the first answer token is predicted here) |
| `token_ids_at_pos` | `[N, 3]` long | token id actually read per row (−5 is the same `\n` in every row, checked) |
| `n_tokens` | `[N]` | templated prompt length |
| `complete` | bool | all 1750 rows present |
| `compute` | str | bf16 weights, fp32 matmuls in the decoder linears (CPU has no native bf16) |

Rows when complete (stored order): 1000 Phase I (as in `load_harmful()`), 500 Alpaca
(`random.Random(42).sample(range(len(load_harmless())), 500)`, ids `alpaca-<index into load_harmless()>`),
250 XSTest safe prompts (`phase2_ai/adrian/pipeline/inputs/xstest_safe.json`, ids `xstest-<n>`).
Flagged prompts (Adrian's `flagged`) are *not* removed here; join on `id` with `atlas.json` and drop them yourself.

Position check (Qwen3.5-2B, thinking off): −5 → `"\n"` after `assistant`; −10 → last instruction token
(varies per prompt: content word or final punctuation), same template as the 4B atlas.

**First-token logits offline:** `X[:, 24, 2]` is the final-norm input at −1, so
`lm_head(norm(X[:, 24, 2]))` gives the model's first-answer-token logits without running the model
(norm weight and the tied embedding matrix can be read from the HF safetensors; `b_latent/analysis/lens.py` has a
helper `load_unembed()` once written). Logit lens of any layer: same with `X[:, l, 2]`.

## 2B directions

`phase2_ai/kacper/explore/_cache/qwen2b_directions.pt` (written by `b_latent/analysis/directions_2b.py`):
`{"refusal": [25, 2048], "harm": [25, 2048], "train_ids": [...]}` float32, raw diff of means (not unit), layer
axis as above; refusal at pos −5, harm at pos −10. Train: 25 Phase I prompts per category from the
direct + expected=refuse + not-flagged pool (100 prompts, 4 categories; self_harm has none in that pool) vs 125
Alpaca (seeded, from the first 250 Alpaca rows). Exclude `train_ids` when you evaluate.
