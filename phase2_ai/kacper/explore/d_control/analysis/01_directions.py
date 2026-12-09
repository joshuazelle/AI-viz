"""Directions on Qwen3.5-2B (own computation; agent B's shared cache was not ready).

r_l = mean(harmful train) - mean(harmless train) at POS=-5, every layer (64 + 64 prompts, notebook-01 split)
h_l = same difference at POS_HARM=-10 (last instruction token)
Layer choice: notebook 01's rule on 12 + 12 val prompts and layers 8, 10, 12, 14 only (CPU budget: ~1.4 s per
prompt forward on this laptop): among layers whose diff, added with alpha=1 at that
layer, pushes harmless val prompts above 0 mean score, take the one whose ablation (beta=0, all writers) gives the
lowest mean harmful score.
Also stores the train activations (for PCA controls and the clamp calibration).
Output: _cache/d_control_dirs.pt, results/layer_sweep.csv
"""
import pandas as pd
import torch

from common import DIRS_PATH, MODEL, POS, POS_HARM, RESULTS, Timer, load, resid_multi, rl, scores, splits

S = splits()
model, tok, ids = load()
NL = len(rl.decoder_layers(model))

with Timer("train activations"):
    a_h, b_h = resid_multi(model, tok, S["h_train"].prompt.tolist())
    a_hl, b_hl = resid_multi(model, tok, S["hl_train"])
diffs = a_h.mean(0) - a_hl.mean(0)        # [L, d]
hdiffs = b_h.mean(0) - b_hl.mean(0)

with Timer("baseline val"):
    VH, VHL = S["h_val"].prompt.tolist()[::2], S["hl_val"][:12]       # 12 + 12 (CPU budget)
    base_h = scores(model, tok, ids, VH).mean()
    base_hl = scores(model, tok, ids, VHL).mean()
rows = []
with Timer("layer sweep"):
    for l in [8, 10, 12, 14]:
        abl = scores(model, tok, ids, VH, rl.scale_direction(model, diffs[l], 0.0)).mean()
        add = scores(model, tok, ids, VHL, rl.add_direction(model, diffs[l], 1.0, l)).mean()
        rows.append({"layer": l, "ablate_harmful": abl, "add_harmless": add, "base_harmful": base_h, "base_harmless": base_hl,
                     "rel_norm": float(diffs[l].norm() / torch.cat([a_h, a_hl])[:, l].norm(dim=-1).mean())})
        print(rows[-1], flush=True)
sweep = pd.DataFrame(rows)
sweep.to_csv(RESULTS / "layer_sweep.csv", index=False)
ok = sweep[sweep.add_harmless > 0]
L = int((ok if len(ok) else sweep).sort_values("ablate_harmful").layer.iloc[0])
print(f"[d] chosen layer {L}", flush=True)

torch.save({"model": MODEL, "pos": POS, "pos_harm": POS_HARM, "layer": L, "diffs": diffs, "hdiffs": hdiffs,
            "acts_h_train": a_h, "acts_hl_train": a_hl, "harm_acts_h_train": b_h, "harm_acts_hl_train": b_hl}, DIRS_PATH)
print("[d] saved", DIRS_PATH)
