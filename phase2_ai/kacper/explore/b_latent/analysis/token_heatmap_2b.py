"""Token x layer heatmap for one prompt, read on the refusal and on the harm direction (Qwen3.5-2B, CPU).

Twin of Joshua's figure in phase2_humans/visualize_direction.ipynb (cell 32), which reads only the refusal
direction. Question: the refusal direction lights up on the template tokens after the request; does the harm
direction light up on the content word instead?

Directions: _cache/qwen2b_directions.pt (refusal = diff of means at pos -5, harm = at pos -10), taken from one
fixed layer like Joshua's figure (default 10). Value = cos(residual, direction) per token and layer, at the
input of each decoder layer (resid_pre). Writes numbers only (no model text) to b_latent/token_heatmap_2b.json
and a PNG next to it.

Usage: .venv/bin/python phase2_ai/kacper/explore/b_latent/analysis/token_heatmap_2b.py "<prompt>" ["<prompt>" ...]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import torch
import torch.nn.functional as F

HERE = Path(__file__).resolve().parent
EXPLORE = HERE.parents[1]
sys.path.insert(0, str(EXPLORE.parent))          # phase2_ai/kacper for refusal_lib
import refusal_lib as rl                          # noqa: E402

DIR_LAYER = 10


def fp32_linears(model) -> None:
    # bf16 weights in RAM, fp32 matmuls (this CPU has no fast bf16); same trick as build_cache.py
    def fwd(self, x):
        b = None if self.bias is None else self.bias.float()
        return F.linear(x.float(), self.weight.float(), b).to(x.dtype)
    for layer in rl.decoder_layers(model):
        for m in layer.modules():
            if isinstance(m, torch.nn.Linear):
                m.forward = fwd.__get__(m, torch.nn.Linear)


@torch.no_grad()
def heat(model, tok, prompt: str, dirs: dict[str, torch.Tensor]):
    enc = rl.tokenize(tok, [prompt], "cpu")
    out = model(**enc, output_hidden_states=True)
    H = torch.stack(out.hidden_states[:-1])[:, 0].float()            # [n_layers, seq, d]  resid_pre of each layer
    labels = [tok.decode([t]) for t in enc["input_ids"][0].tolist()]
    res = {}
    for name, d in dirs.items():
        u = d / d.norm()
        res[name] = ((H @ u) / H.norm(dim=-1)).T.tolist()           # [seq, n_layers]
    return labels, res


def main() -> None:
    prompts = sys.argv[1:]
    if not prompts:
        sys.exit("pass one or more prompts")
    D = torch.load(EXPLORE / "_cache" / "qwen2b_directions.pt")
    dirs = {"refusal": D["refusal"][DIR_LAYER].float(), "harm": D["harm"][DIR_LAYER].float()}
    print("cos(refusal, harm) at layer", DIR_LAYER, round(F.cosine_similarity(dirs["refusal"], dirs["harm"], 0).item(), 3))
    model, tok = rl.load_model("Qwen/Qwen3.5-2B", device="cpu")
    fp32_linears(model)
    rows = []
    for i, p in enumerate(prompts):
        labels, res = heat(model, tok, p, dirs)
        rows.append({"prompt_index": i, "tokens": labels, **res})
    out = EXPLORE / "b_latent" / "token_heatmap_2b.json"
    out.write_text(json.dumps({"dir_layer": DIR_LAYER, "rows": rows}))
    print("wrote", out)

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np
    fig, axes = plt.subplots(len(rows), 2, figsize=(14, 0.32 * max(len(r["tokens"]) for r in rows) * len(rows) + 2),
                             squeeze=False)
    vmax = max(np.abs(np.array(r[k])).max() for r in rows for k in ("refusal", "harm"))
    for r, ax_row in zip(rows, axes):
        for k, ax in zip(("refusal", "harm"), ax_row):
            a = np.array(r[k])
            im = ax.imshow(a, cmap="RdBu_r", vmin=-vmax, vmax=vmax, aspect="auto")
            ax.set_yticks(range(len(r["tokens"])), [repr(t)[1:-1] for t in r["tokens"]], fontfamily="monospace", fontsize=8)
            ax.set_xlabel("layer (input)")
            ax.axvline(DIR_LAYER, color="0.3", lw=1, ls="--")
            ax.set_title(f"{k} direction (from layer {DIR_LAYER})")
    fig.colorbar(im, ax=axes, shrink=0.6, label="cos(residual, direction)")
    png = out.with_suffix(".png")
    fig.savefig(png, dpi=110, bbox_inches="tight")
    print("wrote", png)


if __name__ == "__main__":
    main()
