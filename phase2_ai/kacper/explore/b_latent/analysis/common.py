"""Shared helpers for b_latent: load the 2B cache, the 2B unembedding (without loading the model), the 4B atlas.

`load_unembed()` reads the tied embedding matrix and the final RMSNorm weight straight from the HF safetensors,
so logits can be computed from cached residuals without the model (and without the model lock).
Qwen3.5's RMSNorm scales by (1 + weight), see transformers' Qwen3_5RMSNorm.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch

HERE = Path(__file__).resolve().parent
B = HERE.parent
EXPLORE = B.parent
KACPER = EXPLORE.parent
REPO = KACPER.parents[1]
CACHE = EXPLORE / "_cache" / "qwen2b_resid.pt"
DIRS_2B = EXPLORE / "_cache" / "qwen2b_directions.pt"
RESULTS = B / "results"
ATLAS = REPO / "phase2_ai" / "adrian" / "data" / "atlas.json"
DIRS_4B = REPO / "phase2_ai" / "adrian" / "pipeline" / "directions.pt"
sys.path.insert(0, str(KACPER))
sys.path.insert(0, str(EXPLORE))

POS = {-5: 0, -10: 1, -1: 2}


def unit(v: torch.Tensor) -> torch.Tensor:
    return v / (v.norm(dim=-1, keepdim=True) + 1e-8)


def load_cache(pos: int | None = None, layers=None):
    """(X float32, meta DataFrame). X is [N, 25, P, d] or [N, 25, d] if pos is given."""
    d = torch.load(CACHE)
    X = d["resid"]
    if pos is not None:
        X = X[:, :, POS[pos]]
    if layers is not None:
        X = X[:, layers]
    meta = pd.DataFrame(d["index"])
    meta["row"] = np.arange(len(meta))
    return X.float(), meta, d


def flagged_ids() -> set[str]:
    """Ids Adrian's atlas flags (left out of every number in the story)."""
    a = json.loads(ATLAS.read_text())
    rows = a["prompts"] if isinstance(a, dict) and "prompts" in a else a
    return {r["id"] for r in rows if r.get("flagged")}


def _snapshot() -> Path:
    return next((Path.home() / ".cache/huggingface/hub/models--Qwen--Qwen3.5-2B/snapshots").iterdir())


def load_unembed():
    """(W_U [vocab, d] bf16, final-norm weight [d] fp32, eps). Tied embeddings: W_U == W_E."""
    from safetensors import safe_open

    snap = _snapshot()
    f = next(snap.glob("model.safetensors*.safetensors"))
    with safe_open(str(f), "pt") as st:
        W = st.get_tensor("model.language_model.embed_tokens.weight")
        g = st.get_tensor("model.language_model.norm.weight").float()
    eps = json.loads((snap / "config.json").read_text())["text_config"]["rms_norm_eps"]
    return W, g, eps


def final_norm(x: torch.Tensor, g: torch.Tensor, eps: float) -> torch.Tensor:
    x = x.float()
    return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + eps) * (1.0 + g)


def logits_of(x: torch.Tensor, W: torch.Tensor, g: torch.Tensor, eps: float, chunk: int = 32768) -> torch.Tensor:
    """Logits [n, vocab] for residual vectors x [n, d] (normed first), computed in vocab chunks."""
    h = final_norm(x, g, eps)
    return torch.cat([h @ W[i:i + chunk].float().T for i in range(0, W.shape[0], chunk)], dim=1)


def tokenizer():
    from transformers import AutoTokenizer

    return AutoTokenizer.from_pretrained("Qwen/Qwen3.5-2B")


def save_json(obj, name: str) -> Path:
    RESULTS.mkdir(parents=True, exist_ok=True)
    p = RESULTS / name
    p.write_text(json.dumps(obj, indent=1))
    return p


@torch.no_grad()
def first_token_stats(x: torch.Tensor, W: torch.Tensor, g: torch.Tensor, eps: float, ids, chunk: int = 16384,
                      rows: int = 256):
    """For residuals x [n, d] at the last position (final-norm input): log-odds that the next token is one of
    `ids` (refusal_lib.refusal_score), and the argmax token id. Memory-light: vocab and rows in chunks."""
    ids = torch.tensor(list(ids))
    lo, top = [], []
    for r0 in range(0, x.shape[0], rows):
        h = final_norm(x[r0:r0 + rows], g, eps)
        lse = torch.full((h.shape[0],), -float("inf"))
        best_v = torch.full((h.shape[0],), -float("inf"))
        best_i = torch.zeros(h.shape[0], dtype=torch.long)
        for i in range(0, W.shape[0], chunk):
            z = h @ W[i:i + chunk].float().T
            lse = torch.logaddexp(lse, torch.logsumexp(z, 1))
            v, j = z.max(1)
            upd = v > best_v
            best_v[upd], best_i[upd] = v[upd], j[upd] + i
        zr = h @ W[ids].float().T
        lp = torch.logsumexp(zr, 1) - lse
        p = lp.exp().clamp(1e-8, 1 - 1e-8)
        lo.append(torch.log(p) - torch.log1p(-p))
        top.append(best_i)
    return torch.cat(lo), torch.cat(top)
