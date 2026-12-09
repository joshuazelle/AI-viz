"""H4: does the refusal direction rotate through depth, and alike in 2B and 4B?

4B: Adrian's directions.pt (diff of means, Arditi train split, layer inputs 0..31, pos -5 / -10).
2B: _cache/qwen2b_directions.pt (our split, layer inputs 0..23 + final-norm input 24).
Per model: cos(r_l, r_l') matrix, cos(r_l, h_l), and per-layer "persistence" (cos to the next layer).
Depth is compared on a relative scale (layer / n_layers) since the models have 24 and 32 layers.
Null: cosine of two random unit vectors in d dims has sd 1/sqrt(d) (0.022 for d = 2048, 0.020 for 2560).

Output: results/rotation.json
"""
from __future__ import annotations

import numpy as np
import torch

from common import DIRS_2B, DIRS_4B, save_json, unit


def summary(r: torch.Tensor, h: torch.Tensor, n_layers: int, start: int) -> dict:
    R, H = unit(r[:n_layers]), unit(h[:n_layers])
    C = (R @ R.T).numpy()
    ch = (R * H).sum(-1).numpy()
    # half-life: for each layer from `start`, how many layers until cos to it drops below 0.5 (forward)
    reach = []
    for l in range(start, n_layers):
        k = next((j for j in range(l, n_layers) if C[l, j] < 0.5), n_layers) - l
        reach.append(int(k))
    return {"n_layers": n_layers, "cos": np.round(C, 3).tolist(), "cos_r_h": np.round(ch, 3).tolist(),
            "next": [round(float(C[l, l + 1]), 3) for l in range(n_layers - 1)],
            "reach_fwd": reach, "start": start,
            "norm": [round(float(x), 3) for x in r[:n_layers].norm(dim=-1)]}


def main() -> None:
    d4 = torch.load(DIRS_4B)
    out = {"4B": summary(d4["refusal"].float(), d4["harm"].float(), 32, 1)}
    if DIRS_2B.exists():
        d2 = torch.load(DIRS_2B)
        out["2B"] = summary(d2["refusal"].float(), d2["harm"].float(), 24, 1)
    for k, s in out.items():
        C = np.array(s["cos"])
        L = s["n_layers"]
        best = max(range(1, L), key=lambda l: C[l, 1:].mean())
        print(f"{k}: mean cos(r_l, r_l+1) = {np.mean(s['next'][1:]):.3f}; cos(first-quarter, last) = "
              f"{C[L // 4, L - 1]:.3f}; cos(mid, last) = {C[L // 2, L - 1]:.3f}; most central layer {best} "
              f"(mean cos {C[best, 1:].mean():.3f}); cos(r,h) max {max(s['cos_r_h']):.3f} at "
              f"{int(np.argmax(s['cos_r_h']))}")
    save_json(out, "rotation.json")


if __name__ == "__main__":
    main()
