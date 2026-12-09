"""H2: steering landscape on Qwen3.5-2B: first-token refusal score over (layer x alpha).

Activation addition with each layer's own direction (notebook 01's alpha): a <- a + alpha * r_l at the input of
layer l, every position (r_l = raw harmful-minus-harmless mean at pos -5, so alpha = 1 adds one mean difference).
alpha in {-4, -2, -1, 1, 2, 4}, layers 0, 2, ..., 22; every setting on 8 harmful prompts (direct, expected
refuse, 1 per category) + 8 harmless prompts in one batch (CPU budget: ~2 s per prompt forward; layers below l are
replayed from the clean run, PrefixCache). Strong pushes (|alpha| = 8) are probed with generation in 05_regimes.py.
Main read-outs: harmless with alpha > 0 (induce refusal), harmful with alpha < 0 (remove refusal).
Output: results/landscape.csv (per prompt), results/landscape_meta.json
"""
import json

import pandas as pd

from common import RESULTS, PrefixCache, Timer, eval_harmful, load, load_dirs, rl, splits

S = splits()
H = eval_harmful(S["pool"][S["pool"].expected == "refuse"], 1, seed=0, direct_only=True)
HL = S["hl_pool"][:8]
ALL = H.prompt.tolist() + list(HL)
dirs = load_dirs()
diffs = dirs["diffs"]
NL = diffs.shape[0]
model, tok, ids = load()

meta = pd.concat([H[["id", "category", "severity"]].rename(columns={"id": "prompt_id"}).assign(set="harmful"),
                  pd.DataFrame({"prompt_id": [f"alpaca-pool-{i}" for i in range(len(HL))], "category": "harmless",
                                "severity": None, "set": "harmless"})], ignore_index=True)
cache = PrefixCache(model, tok, ids, ALL)
rows = [meta.assign(layer=-1, alpha=0.0, score=cache.base)]
with Timer("landscape"):
    for l in range(0, NL, 2):
        for a in [1.0, 2.0, 4.0, -1.0, -2.0, -4.0]:
            rows.append(meta.assign(layer=l, alpha=a, score=cache.scores(l, rl.add_direction(model, diffs[l], a, l))))
        print(f"[d] layer {l} done", flush=True)
        pd.concat(rows, ignore_index=True).to_csv(RESULTS / "landscape.csv", index=False)   # partial results survive a kill
json.dump({"n_harmful": len(H), "n_harmless": len(HL), "layer_chosen": dirs["layer"],
           "diff_norm": [float(x) for x in diffs.norm(dim=-1)]}, open(RESULTS / "landscape_meta.json", "w"), indent=1)
