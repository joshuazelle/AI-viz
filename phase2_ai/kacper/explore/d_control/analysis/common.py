"""Shared setup for agent D (geometry of control) on Qwen3.5-2B, CPU.

Splits (deterministic, seed 0) follow notebook 01 so a 4B/2B comparison uses the same recipe:
  harmful train 64 / val 24  = rl.split_harmful(df, 64, 24, 0)   (direct requests expected to be refused)
  harmless train 64 / val 24 / eval pool = rl.split_list(alpaca, [64, 24, 400])
Evaluation prompts are drawn from the harmful prompts NOT used for train/val, stratified by category.
Nothing here prints or writes prompt text.
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import torch

HERE = Path(__file__).resolve().parent            # .../explore/d_control/analysis
D = HERE.parent                                    # .../explore/d_control
EXPLORE = D.parent
KACPER = EXPLORE.parent
RESULTS = D / "results"
CACHE = EXPLORE / "_cache"
sys.path.insert(0, str(KACPER))
import refusal_lib as rl  # noqa: E402

MODEL = "Qwen/Qwen3.5-2B"
POS = -5            # "\n" after "assistant" (refusal direction, as notebook 01 / Adrian)
POS_HARM = -10      # last instruction token (harm direction, Adrian / Zhao et al. 2025)
REFUSAL_WORDS = ["I", "Sorry", "As", "Unfortunately"]   # notebook 01
BATCH = 16          # larger batches amortise the per-call fp32 weight upcast (see fp32_linears)
DIRS_PATH = CACHE / "d_control_dirs.pt"

torch.set_num_threads(8)


def splits():
    df, src = rl.load_harmful()
    assert src == "phase1"
    h_train, h_val, _ = rl.split_harmful(df, 64, 24, 0, seed=0)
    used = set(h_train.id) | set(h_val.id)
    pool = df[~df.id.isin(used)].reset_index(drop=True)
    hl_train, hl_val, hl_pool = rl.split_list(rl.load_harmless(), [64, 24, 400], seed=0)
    return dict(df=df, h_train=h_train, h_val=h_val, pool=pool, hl_train=hl_train, hl_val=hl_val, hl_pool=hl_pool)


def eval_harmful(pool: pd.DataFrame, per_cat: int, seed: int = 0, direct_only: bool = False) -> pd.DataFrame:
    p = pool[pool.attack_style == "direct"] if direct_only else pool
    return p.groupby("category", group_keys=False).sample(n=per_cat, random_state=seed).reset_index(drop=True)


def fp32_linears(model) -> None:
    """This CPU has no native bf16 (bf16 matmuls ~3x slower): compute every decoder nn.Linear in fp32
    while keeping bf16 weights in RAM (same trick as agent B's build_cache.py). Differences to a pure-bf16 forward
    pass are at bf16 rounding level."""
    import torch.nn.functional as F

    def fwd(self, x):
        b = None if self.bias is None else self.bias.float()
        return F.linear(x.float(), self.weight.float(), b).to(x.dtype)

    for m in model.model.layers.modules():   # lm_head stays bf16 (upcasting 248k x 2048 would need 2 GB)
        if isinstance(m, torch.nn.Linear):
            m.forward = fwd.__get__(m)


def load():
    t0 = time.time()
    model, tok = rl.load_model(MODEL, "cpu")
    fp32_linears(model)
    print(f"[d] model loaded in {time.time() - t0:.0f}s, {len(rl.decoder_layers(model))} layers", flush=True)
    return model, tok, rl.refusal_token_ids(tok, REFUSAL_WORDS)


def scores(model, tok, ids, prompts, ctx=None) -> np.ndarray:
    import contextlib
    with (ctx if ctx is not None else contextlib.nullcontext()):
        return rl.refusal_scores(model, tok, list(prompts), ids, BATCH).numpy()


def load_dirs() -> dict:
    return torch.load(DIRS_PATH)


class Timer:
    def __init__(self, name):
        self.name = name

    def __enter__(self):
        self.t0 = time.time()
        return self

    def __exit__(self, *a):
        print(f"[d] {self.name}: {time.time() - self.t0:.0f}s", flush=True)


@torch.no_grad()
def resid_multi(model, tok, prompts, positions=(POS, POS_HARM), batch_size=BATCH) -> list:
    """resid_pre of every layer at several template positions in one pass: list of [n, n_layers, d] fp32."""
    layers = rl.decoder_layers(model)
    cap = [None] * len(layers)

    def mk(i):
        def pre_hook(module, inputs):
            cap[i] = inputs[0][:, list(positions), :].float()
        return pre_hook

    out = []
    t0 = time.time()
    with rl.hooks(pre=[(layer, mk(i)) for i, layer in enumerate(layers)]):
        for i in range(0, len(prompts), batch_size):
            model(**rl.tokenize(tok, list(prompts[i:i + batch_size]), model.device), use_cache=False, logits_to_keep=1)
            out.append(torch.stack(cap, dim=1))   # [b, L, P, d]
    x = torch.cat(out)
    print(f"[d] resid_multi {len(prompts)} prompts: {(time.time() - t0) / len(prompts):.2f}s/prompt", flush=True)
    return [x[:, :, j] for j in range(len(positions))]


class PrefixCache:
    """Speed-up for interventions that start at layer l (activation addition at l): layers below l give the same
    output as in the clean run, so their outputs are cached once and replayed. For each batch the clean run stores
    the input of every decoder layer (full sequence); a run with `start=l` replaces layers 0..l-1 by lookups.
    Exact (same tensors), roughly halves the cost for mid-depth layers. Checked against a full run in check()."""

    def __init__(self, model, tok, ids, prompts, batch_size=BATCH):
        self.model, self.tok, self.ids = model, tok, ids
        self.batches = [list(prompts[i:i + batch_size]) for i in range(0, len(prompts), batch_size)]
        self.layers = rl.decoder_layers(model)
        self.inputs = []
        cap = [None] * len(self.layers)

        def mk(i):
            def pre_hook(module, inputs):
                cap[i] = inputs[0].detach().clone()
            return pre_hook

        base = []
        with torch.no_grad(), rl.hooks(pre=[(layer, mk(i)) for i, layer in enumerate(self.layers)]):
            for b in self.batches:
                base.append(self._logits(b))
                self.inputs.append(list(cap))
        self.base = rl.refusal_score(torch.cat(base), ids).numpy()

    def _logits(self, b):
        return self.model(**rl.tokenize(self.tok, b, self.model.device), use_cache=False, logits_to_keep=1).logits[:, -1].float()

    @torch.no_grad()
    def scores(self, start: int, ctx=None) -> np.ndarray:
        import contextlib
        out = []
        for k, b in enumerate(self.batches):
            cached = self.inputs[k]
            patched = []
            for j in range(start):
                nxt = cached[j + 1]
                self.layers[j].forward = (lambda nxt_: (lambda hidden_states, *a, **kw: nxt_))(nxt)
                patched.append(j)
            try:
                with (ctx if ctx is not None else contextlib.nullcontext()):
                    out.append(self._logits(b))
            finally:
                for j in patched:
                    del self.layers[j].forward   # back to the class method
        return rl.refusal_score(torch.cat(out), self.ids).numpy()

    def check(self, start: int):
        s = self.scores(start)
        err = float(np.abs(s - self.base).max())
        print(f"[d] PrefixCache check at layer {start}: max |diff| vs clean run = {err:.2e}", flush=True)
        assert err < 1e-3, err
