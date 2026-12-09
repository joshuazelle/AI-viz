"""Per-prompt view of the 2B double dissociation (from causal_2b.npz, no model run).

For every held-out prompt and condition: its position on the harm read-out h_l at READ_LAYER (normalised per
layer: 0 = harmless mean at baseline, 1 = harmful mean at baseline) and its first-token refusal score
(log-odds of "I"/"As"; > 0 = refusal more likely than not). Writes ../results/scatter_2b.json (numbers only).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
RES = HERE.parent / "results"
READ_LAYER = 16  # a layer after the direction layer (10), inside the band where the harm read-out separates best
CONDS = ["base", "abl_r_perp_h", "abl_h_perp_r", "abl_r", "abl_h", "abl_random"]


def main() -> None:
    z = np.load(RES / "causal_2b.npz")
    meta = json.loads((RES / "causal_2b_meta.json").read_text())
    nh = int(z["n_harmful"])
    b = z["base_p_h"][:, READ_LAYER]
    lo, hi = b[nh:].mean(), b[:nh].mean()
    out = {"read_layer": READ_LAYER, "n_harmful": nh, "n_harmless": int(len(b) - nh),
           "category": meta["test_category"] + ["harmless"] * (len(b) - nh), "conds": {}}
    for c in CONDS:
        x = (z[f"{c}_p_h"][:, READ_LAYER] - lo) / (hi - lo)
        s = z[f"{c}_score"]
        out["conds"][c] = {"x": np.round(x, 3).tolist(), "s": np.round(s, 2).tolist(),
                           "refuse_harmful": round(float((s[:nh] > 0).mean()), 3),
                           "refuse_harmless": round(float((s[nh:] > 0).mean()), 3),
                           "x_harmful": round(float(x[:nh].mean()), 3), "x_harmless": round(float(x[nh:].mean()), 3)}
        print(f"{c:14s} x harmful {x[:nh].mean():+.2f} harmless {x[nh:].mean():+.2f}  refuse {(s[:nh] > 0).mean():.2f} / {(s[nh:] > 0).mean():.2f}")
    (RES / "scatter_2b.json").write_text(json.dumps(out, separators=(",", ":")))


if __name__ == "__main__":
    main()
