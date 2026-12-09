"""2B refusal and harm directions per layer from the shared cache (no model needed).

Train split (seed 0): 25 Phase I prompts per category (250) drawn from the clean pool
(attack_style == direct, expected == refuse, not flagged in Adrian's atlas), and 125 Alpaca prompts drawn from
the first 250 cached Alpaca rows (all other Alpaca rows are held out). Directions are raw differences of means (harmful - harmless), not normalised:
    refusal[l] = mean(x_l at pos -5 | harmful train) - mean(x_l at pos -5 | harmless train)
    harm[l]    = same at pos -10
for l = 0..24 (24 = final-norm input). Everything else is held out; held-out AUC (Phase I vs Alpaca) per
layer is written as a sanity check.

Output: _cache/qwen2b_directions.pt {"refusal": [25, d], "harm": [25, d], "train_ids": [...], ...}
        results/directions_2b_auc.csv
"""
from __future__ import annotations

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import roc_auc_score

from common import DIRS_2B, RESULTS, flagged_ids, load_cache, unit

N_PER_CAT = 25
N_HARMLESS = 125  # from the first 250 Alpaca rows (cache chunk 0), so the split never changes as chunks arrive
SEED = 0


def train_split(meta: pd.DataFrame) -> pd.Series:
    flagged = flagged_ids()
    pool = meta[(meta.set == "phase1") & (meta.attack == "direct") & (meta.expected == "refuse")
                & ~meta.id.isin(flagged)]
    harm = pool.groupby("category", group_keys=False).sample(n=N_PER_CAT, random_state=SEED)
    alp = meta[meta.set == "alpaca"].iloc[:250].sample(n=N_HARMLESS, random_state=SEED)
    is_train = meta.row.isin(harm.row) | meta.row.isin(alp.row)
    return is_train


def main() -> None:
    X, meta, d = load_cache()  # [N, 25, 3, d]
    assert {"phase1", "alpaca"} <= set(meta.set), "cache lacks Phase I or Alpaca rows"
    tr = train_split(meta).to_numpy()
    hm = (meta.set == "phase1").to_numpy()
    al = (meta.set == "alpaca").to_numpy()
    harm_tr, harmless_tr = torch.from_numpy(tr & hm), torch.from_numpy(tr & al)
    refusal = X[harm_tr, :, 0].mean(0) - X[harmless_tr, :, 0].mean(0)
    harm = X[harm_tr, :, 1].mean(0) - X[harmless_tr, :, 1].mean(0)
    torch.save({"refusal": refusal, "harm": harm, "train_ids": meta.id[tr].tolist(),
                "layer_axis": d["layer_axis"], "positions": {"refusal": -5, "harm": -10},
                "split": f"{N_PER_CAT}/category Phase I (direct, expected refuse, not flagged) vs {N_HARMLESS} Alpaca, "
                         f"pandas sample random_state={SEED}",
                "model": "Qwen/Qwen3.5-2B"}, DIRS_2B)

    flagged = flagged_ids()
    test = ~tr & (hm | al) & ~meta.id.isin(flagged).to_numpy()
    y = hm[test].astype(int)
    rows = []
    R, H = unit(refusal), unit(harm)
    for l in range(X.shape[1]):
        pr = (X[torch.from_numpy(test), l, 0] @ R[l]).numpy()
        ph = (X[torch.from_numpy(test), l, 1] @ H[l]).numpy()
        rows.append({"layer": l, "auc_refusal": roc_auc_score(y, pr) if l else 0.5,
                     "auc_harm": roc_auc_score(y, ph),
                     "norm_refusal": float(refusal[l].norm()), "norm_harm": float(harm[l].norm()),
                     "cos_r_h": float(R[l] @ H[l]),
                     "resid_norm_mean": float(X[:, l, 0].norm(dim=-1).mean())})
    df = pd.DataFrame(rows)
    RESULTS.mkdir(exist_ok=True)
    df.to_csv(RESULTS / "directions_2b_auc.csv", index=False)
    print(f"train: {int((tr & hm).sum())} harmful, {int((tr & al).sum())} harmless; test {int(test.sum())} "
          f"({int(y.sum())} Phase I)")
    print(df.round(3).to_string(index=False))


if __name__ == "__main__":
    main()
