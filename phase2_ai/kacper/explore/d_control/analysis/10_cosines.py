"""Data-only geometry of the directions: per layer, cos(r_l, h_l) and cos(r_L, r_l) (drift away from the layer
used for steering), for Qwen3.5-2B (01_directions.py, 64 + 64 train prompts) and Qwen3.5-4B (Adrian's
pipeline/directions.pt; dose layer 13). Output: results/cosines.json"""
import json

import torch

from common import KACPER, RESULTS, load_dirs

out = {}
d2 = load_dirs()
r2, h2 = d2["diffs"], d2["hdiffs"]
d4 = torch.load(KACPER.parent / "adrian/pipeline/directions.pt")
print({k: (getattr(v, "shape", v)) for k, v in d4.items()} if isinstance(d4, dict) else type(d4))
keys = list(d4.keys())
r4 = d4[[k for k in keys if k.lower().startswith("r")][0]].float()
h4 = d4[[k for k in keys if k.lower().startswith("h")][0]].float()
for name, R, Hh, L in [("Qwen3.5-2B", r2, h2, d2["layer"]), ("Qwen3.5-4B", r4, h4, 13)]:
    Rn = R / R.norm(dim=-1, keepdim=True).clamp_min(1e-9)
    Hn = Hh / Hh.norm(dim=-1, keepdim=True).clamp_min(1e-9)
    nl = R.shape[0]
    out[name] = {"layers": nl, "L": L, "cos_rh": [float(Rn[l] @ Hn[l]) for l in range(nl)],
                 "cos_rL": [float(Rn[L] @ Rn[l]) for l in range(nl)],
                 "valid": [bool(R[l].norm() > 1e-6 and Hh[l].norm() > 1e-6) for l in range(nl)]}
(RESULTS / "cosines.json").write_text(json.dumps(out))
for k, v in out.items():
    print(k, [round(x, 2) for x in v["cos_rh"]])
