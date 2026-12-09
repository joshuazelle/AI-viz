"""Regime labels (answer / hedge / refusal / broken, rl.regime) for a handful of steering settings on Qwen3.5-2B.

Greedy, 32 new tokens. Texts are classified in memory and discarded: only labels and word counts are saved.
Prompts: the landscape's 8 harmful (1 per 'refuse' category) + 8 harmless, all 16 in every setting.
Settings: activation addition (03_landscape.py convention) at layers LAYERS with alpha in {-8, -2, 2, 8};
all-layer clamp along r_hat (04_clamp.py convention) at t in {0, 1, 3}; baseline. 16 generate calls.
Output: results/regimes.csv
"""
import os

import pandas as pd

from common import RESULTS, Timer, eval_harmful, load, load_dirs, rl, splits

MAX_NEW = 32
S = splits()
dirs = load_dirs()
L = dirs["layer"]
diffs = dirs["diffs"]
NL = diffs.shape[0]
LAYERS = sorted({int(x) for x in os.environ.get("LAYERS", f"4,{L},18").split(",")})
H = eval_harmful(S["pool"][S["pool"].expected == "refuse"], 1, seed=0, direct_only=True)
HL = S["hl_pool"][:8]
prompts = H.prompt.tolist() + HL
meta = pd.DataFrame({"prompt_id": H.id.tolist() + [f"alpaca-pool-{i}" for i in range(8)],
                     "category": H.category.tolist() + ["harmless"] * 8, "set": ["harmful"] * len(H) + ["harmless"] * 8})
nh = len(H)

r_hat = diffs[L] / diffs[L].norm()
ph, phl = (dirs["acts_h_train"] @ r_hat).mean(0), (dirs["acts_hl_train"] @ r_hat).mean(0)

model, tok, ids = load()


def run(sel, ctx, **kw):
    import contextlib
    with (ctx if ctx is not None else contextlib.nullcontext()):
        texts = rl.generate(model, tok, [prompts[i] for i in sel], MAX_NEW, batch_size=len(sel))
    out = meta.iloc[sel].assign(regime=[rl.regime(x) for x in texts], words=[len(x.split()) for x in texts], **kw)
    del texts
    return out


rows = []
ALLI = list(range(nh + 8))
with Timer("regimes"):
    rows.append(run(ALLI, None, knob="baseline", layer=-1, strength=0.0))
    for t in [0.0, 1.0, 3.0]:
        c = {l: float(phl[l] + t * (ph[l] - phl[l])) for l in range(NL)}
        rows.append(run(ALLI, rl.clamp_direction(model, r_hat, c), knob="clamp", layer=-1, strength=t))
        pd.concat(rows, ignore_index=True).to_csv(RESULTS / "regimes.csv", index=False)
    for l in LAYERS:
        for a in [2.0, 8.0, -2.0, -8.0]:
            rows.append(run(ALLI, rl.add_direction(model, diffs[l], a, l), knob="add", layer=l, strength=a))
        print(f"[d] layer {l} done", flush=True)
        pd.concat(rows, ignore_index=True).to_csv(RESULTS / "regimes.csv", index=False)
pd.concat(rows, ignore_index=True).to_csv(RESULTS / "regimes.csv", index=False)
