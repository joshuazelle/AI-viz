# Atlas text search

I checked every exported prompt and both replies against the separate completion archives. All 1,000 pairs matched exactly by prompt ID and Atlas number. The local search includes those 1,000 paired responses and, when available, the 500 Alpaca prompt texts. References can match a prompt search and have no replies.

For six queries I compared the actual sets of Atlas numbers with an independent scan of the completion archives and reference file. All 24 scope results agreed. One phrase matched 837 original replies and 36 ablated replies across 837 distinct prompts. A different word matched 71 original replies and 11 ablated replies across 80 distinct prompts. The union counts a matching prompt once even when both replies contain the words.

Synthetic examples covered exact word boundaries, adjacent words, case, punctuation, curly apostrophes, and equivalent composed and decomposed Unicode text. Phrases cannot cross between replies. Reordering source records preserved the matches. A duplicate record or stale prompt ID made the loader use the public openings. Missing reference data left the 1,000 local pairs searchable.

In a production compilation, loading the index made zero private requests. Search covered the two models’ approved opening words for 1,000 prompts. The tree’s catch-all label was excluded. The private file is ignored by Git and readable only by the local file owner. Queries are matched in the browser.

To rebuild the private index from the archived evaluations, run the following from the repository root, replacing the last argument with the directory containing both evaluation JSON files.

```sh
node phase2_ai/adrian/pipeline/export_private_text.mts --phase1 /path/to/evaluations
```
