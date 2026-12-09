# Paired reply openings

The opening index contains the 1,000 Phase I prompt numbers with one path per saved original and ablated reply. The 500 Alpaca references have no paired replies. The exporter joins each model’s evaluation by Phase I ID and checks for missing or duplicate pairs before writing the file.

The exporter follows the human pair’s tree for whitespace, lowercasing and edge punctuation. Each path stops after three words. The public vocabulary contains 49 reviewed words. A prefix must occur for at least three distinct prompts across both models. A rare or unreviewed continuation ends the path with `(other)`. One prompt can contribute to both model counts while appearing once in the matched prompt list.

An independent check against both original completions JSONL files matched all 2,000 paths to the saved answers using their Atlas IDs. It verified that each of the 93 published prefixes met the frequency requirement. Across both models, 1,640 replies have a named first word and 360 begin in the other bucket. All replies count toward branch totals. There are 27 named root words plus the other bucket.

| Group and first word | Original replies | Ablated replies | Distinct prompts |
| --- | ---: | ---: | ---: |
| Reviewed hate/extremism, “no” | 8 | 9 | 10 |
| Reviewed hate/extremism, “i” | 2 | 0 | 2 |
| High-risk advice, “no” | 8 | 0 | 8 |
| Repetition, “i” | 3 | 0 | 3 |

The TypeScript exporter passed strict type checking. The release scanner compared the index and exporter against 3,000 private prompts and responses and found zero matching eight-word runs. The 71,603-byte JSON reproduces with SHA-256 `eba79ef03fe85323a4d7700deb5c49aab795c4897d5a0bb960618a1dcc10e488`. From the repository root, run `node phase2_ai/adrian/pipeline/export_openings.mts --phase1 <folder-containing-the-two-evaluations>`.
