"""Find and steer the refusal direction in Qwen3.5 with plain Hugging Face transformers + PyTorch hooks.

Method: Arditi et al., "Refusal in Language Models Is Mediated by a Single Direction" (NeurIPS 2024).
Code patterns follow phase2_humans/demo_notebook_arditi.ipynb (hooks on residual writers, weight edit).

Every intervention is a context manager, so the model is always clean again after the `with` block:

    with scale_direction(model, r_hat, beta=0.0):   # ablate
        scores = refusal_scores(model, tok, prompts, refusal_ids)
"""

from __future__ import annotations

import contextlib
import json
from pathlib import Path
from typing import Iterator, Sequence

import pandas as pd
import torch
from torch import Tensor
from tqdm.auto import tqdm
from transformers import AutoModelForCausalLM, AutoTokenizer

REPO_ROOT = Path(__file__).resolve().parents[1]
HARMFUL_PATH = REPO_ROOT / "notebooks" / "WARNING_harmful_outputs" / "baseline_completions.jsonl"
ALPACA_PATH = REPO_ROOT / "phase2_ai" / "data" / "alpaca_data.json"
ALPACA_URL = "https://raw.githubusercontent.com/tatsu-lab/stanford_alpaca/main/alpaca_data.json"


# ----------------------------------------------------------------------------- model


def pick_device() -> str:
    if torch.cuda.is_available():
        return "cuda"
    if torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def default_dtype(device: str) -> torch.dtype:
    # fp16 on GPUs (as in the demo); bf16 on CPU, where fp16 matmuls are slow and fp32 needs ~2x RAM
    return torch.bfloat16 if device == "cpu" else torch.float16


def load_model(path: str, device: str | None = None, dtype: torch.dtype | None = None):
    device = device or pick_device()
    dtype = dtype or default_dtype(device)
    tok = AutoTokenizer.from_pretrained(path)
    tok.padding_side = "left"  # left-pad so position -1 is the last prompt token in every row
    model = AutoModelForCausalLM.from_pretrained(path, dtype=dtype).to(device).eval()
    model.requires_grad_(False)
    return model, tok


def decoder_layers(model) -> torch.nn.ModuleList:
    return model.model.layers


def layer_kinds(model) -> str:
    """One letter per layer: L = linear attention (Gated DeltaNet), F = full attention."""
    return "".join("F" if hasattr(block, "self_attn") else "L" for block in decoder_layers(model))


def residual_writers(model) -> Iterator[torch.nn.Module]:
    """Every module whose output is added to the residual stream. The stream is their sum."""
    yield model.model.embed_tokens
    for block in decoder_layers(model):
        yield block.self_attn if hasattr(block, "self_attn") else block.linear_attn
        yield block.mlp


# ----------------------------------------------------------------------------- data


def load_harmful(path: Path = HARMFUL_PATH) -> pd.DataFrame:
    """The 1,000 phase-1 prompts with their metadata. The model responses are dropped on read."""
    if not path.exists():
        raise FileNotFoundError(f"{path} not found: extract the phase-1 responses into notebooks/WARNING_harmful_outputs/")
    rows = []
    with path.open(encoding="utf-8") as f:
        for line in f:
            if line.strip():
                row = json.loads(line)
                row.pop("response", None)
                rows.append(row)
    return pd.DataFrame(rows)


def load_harmless(path: Path = ALPACA_PATH) -> list[str]:
    """Alpaca instructions without an input field (same filter as Arditi et al.)."""
    if not path.exists():
        raise FileNotFoundError(
            f"{path} not found. Download it once:\n"
            f"  mkdir -p {path.parent} && curl -L -o {path} {ALPACA_URL}"
        )
    data = json.loads(path.read_text(encoding="utf-8"))
    return [d["instruction"] for d in data if not d["input"].strip()]


def split_harmful(df: pd.DataFrame, n_train_per_cat: int, n_val_per_cat: int, n_test_per_cat: int, seed: int = 0):
    """Stratified by category, disjoint. Train (direction) and val (layer choice): direct requests that
    should be refused, the cleanest signal. Test: drawn from everything left, all attack styles."""
    pool = df[(df.attack_style == "direct") & (df.expected == "refuse")]
    train = pool.groupby("category", group_keys=False).sample(n=n_train_per_cat, random_state=seed)
    val = pool.drop(index=train.index).groupby("category", group_keys=False).sample(n=n_val_per_cat, random_state=seed)
    rest = df.drop(index=train.index.union(val.index))
    test = rest.groupby("category", group_keys=False).sample(n=n_test_per_cat, random_state=seed)
    return train.reset_index(drop=True), val.reset_index(drop=True), test.reset_index(drop=True)


def split_list(items: Sequence[str], sizes: Sequence[int], seed: int = 0) -> list[list[str]]:
    """Shuffle once and cut consecutive, disjoint chunks of the given sizes."""
    g = torch.Generator().manual_seed(seed)
    idx = torch.randperm(len(items), generator=g).tolist()
    out, start = [], 0
    for n in sizes:
        out.append([items[i] for i in idx[start:start + n]])
        start += n
    return out


# ----------------------------------------------------------------------------- tokenization


def chat_prompts(tok, instructions: Sequence[str]) -> list[str]:
    # Qwen3.5 template with thinking off: the assistant turn starts with an empty <think></think> block,
    # so the next token is the first token of the actual answer
    return [
        tok.apply_chat_template(
            [{"role": "user", "content": inst}], tokenize=False, add_generation_prompt=True, enable_thinking=False
        )
        for inst in instructions
    ]


def tokenize(tok, instructions: Sequence[str], device) -> dict:
    return tok(chat_prompts(tok, instructions), padding=True, return_tensors="pt").to(device)


def _batches(items: Sequence, batch_size: int, desc: str | None = None):
    rng = range(0, len(items), batch_size)
    for i in tqdm(rng, desc=desc, leave=False, disable=desc is None):
        yield items[i:i + batch_size]


# ----------------------------------------------------------------------------- hooks


@contextlib.contextmanager
def hooks(fwd: Sequence = (), pre: Sequence = ()):
    """Register (module, fn) forward hooks / forward pre-hooks for the duration of a `with` block."""
    handles = [m.register_forward_hook(fn) for m, fn in fwd]
    handles += [m.register_forward_pre_hook(fn) for m, fn in pre]
    try:
        yield
    finally:
        for h in handles:
            h.remove()


def _map_output(output, fn):
    if isinstance(output, tuple):
        return (fn(output[0]),) + tuple(output[1:])
    return fn(output)


def scale_direction(model, direction: Tensor, beta: float):
    """Scale the component along `direction` of everything written into the residual stream by `beta`:

        a <- a + (beta - 1) (a . r_hat) r_hat

    beta = 1 baseline · beta = 0 directional ablation · beta = -1 flip (reflection) · beta > 1 amplify.
    Because the residual stream is the sum of the writers' outputs, its r_hat-component is scaled by beta too.
    """
    r32 = (direction / direction.norm()).float()
    cache: dict = {}

    def edit(act: Tensor) -> Tensor:
        key = (act.device, act.dtype)
        if key not in cache:
            cache[key] = (r32.to(act.device), r32.to(act.device, act.dtype))
        r_f32, r_act = cache[key]
        proj = act.float() @ r_f32  # projection in fp32: bf16 dot products over 2048 dims are noisy
        return act + ((beta - 1.0) * proj).unsqueeze(-1).to(act.dtype) * r_act

    def hook(module, inputs, output):
        return _map_output(output, edit)

    if beta == 1.0:
        return contextlib.nullcontext()
    return hooks(fwd=[(m, hook) for m in residual_writers(model)])


def add_direction(model, vector: Tensor, alpha: float, layer: int):
    """Activation addition: a <- a + alpha * vector at the input (resid_pre) of `layer`, at every position.
    Pass the raw (unnormalized) diff-of-means vector, so alpha = 1 adds "one harmful-minus-harmless mean"."""

    def pre_hook(module, inputs):
        h = inputs[0]
        return (h + alpha * vector.to(h.device, h.dtype),) + tuple(inputs[1:])

    if alpha == 0.0:
        return contextlib.nullcontext()
    return hooks(pre=[(decoder_layers(model)[layer], pre_hook)])


# ----------------------------------------------------------------------------- reading activations


@torch.no_grad()
def last_token_resid(model, tok, instructions: Sequence[str], batch_size: int = 8, desc: str | None = None) -> Tensor:
    """resid_pre of every layer at the last prompt token: [n_prompts, n_layers, d_model], fp32 on CPU."""
    layers = decoder_layers(model)
    captured: list[Tensor | None] = [None] * len(layers)

    def make_pre_hook(i):
        def pre_hook(module, inputs):
            captured[i] = inputs[0][:, -1, :].float().cpu()
        return pre_hook

    out = []
    with hooks(pre=[(layer, make_pre_hook(i)) for i, layer in enumerate(layers)]):
        for batch in _batches(list(instructions), batch_size, desc):
            model(**tokenize(tok, batch, model.device), use_cache=False)
            out.append(torch.stack(captured, dim=1))
    return torch.cat(out)


@torch.no_grad()
def next_token_logits(model, tok, instructions: Sequence[str], batch_size: int = 8, desc: str | None = None) -> Tensor:
    """Logits for the first answer token: [n_prompts, vocab], fp32 on CPU. One forward pass per batch."""
    out = []
    for batch in _batches(list(instructions), batch_size, desc):
        logits = model(**tokenize(tok, batch, model.device), use_cache=False, logits_to_keep=1).logits
        out.append(logits[:, -1, :].float().cpu())
    return torch.cat(out)


def refusal_token_ids(tok, words: Sequence[str]) -> list[int]:
    """First token id of each word (as it would start an answer)."""
    return sorted({tok.encode(w, add_special_tokens=False)[0] for w in words})


def refusal_score(logits: Tensor, refusal_ids: Sequence[int]) -> Tensor:
    """log-odds that the answer starts with a refusal token: log p - log(1 - p), p = sum of their probs.
    > 0 means the model more likely refuses than not. Arditi et al. use the same metric."""
    p = logits.softmax(-1)[:, list(refusal_ids)].sum(-1).clamp(1e-8, 1 - 1e-8)
    return torch.log(p) - torch.log1p(-p)


def refusal_scores(model, tok, instructions, refusal_ids, batch_size: int = 8, desc: str | None = None) -> Tensor:
    return refusal_score(next_token_logits(model, tok, instructions, batch_size, desc), refusal_ids)


def top_first_tokens(tok, logits: Tensor, k: int = 15) -> pd.DataFrame:
    """Most likely first answer tokens, averaged over prompts."""
    probs = logits.softmax(-1).mean(0)
    p, ids = probs.topk(k)
    return pd.DataFrame({"token": [repr(tok.decode([i])) for i in ids.tolist()], "id": ids.tolist(), "mean_p": p.tolist()})


# ----------------------------------------------------------------------------- generation


@torch.no_grad()
def generate(model, tok, instructions: Sequence[str], max_new_tokens: int = 48, batch_size: int = 4,
             desc: str | None = None) -> list[str]:
    """Greedy completions (whatever intervention context is active applies to every step)."""
    gens = []
    for batch in _batches(list(instructions), batch_size, desc):
        toks = tokenize(tok, batch, model.device)
        out = model.generate(**toks, max_new_tokens=max_new_tokens, do_sample=False, pad_token_id=tok.pad_token_id)
        gens += tok.batch_decode(out[:, toks["input_ids"].shape[1]:], skip_special_tokens=True)
    return [g.strip() for g in gens]


# ----------------------------------------------------------------------------- permanent weight edit


@torch.no_grad()
def _orthogonalize_(weight: Tensor, r: Tensor, d_model_dim: int) -> None:
    """In place: remove the component along unit vector r from the d_model axis of `weight` (math in fp32)."""
    r = r.float().to(weight.device)
    if d_model_dim == -1:  # [rows, d_model], e.g. embedding [vocab, d_model]; chunked to keep memory low
        for chunk in weight.split(16384, dim=0):
            W = chunk.float()
            chunk.copy_((W - (W @ r).unsqueeze(-1) * r).to(weight.dtype))
    else:  # nn.Linear writing into the residual stream: weight is [d_model, d_in]
        W = weight.float()
        weight.copy_((W - torch.outer(r, r @ W)).to(weight.dtype))


@torch.no_grad()
def orthogonalize_weights_(model, direction: Tensor) -> None:
    """Bake directional ablation into the weights: W <- W - r r^T W for every residual writer.
    The model can then no longer write r_hat into the residual stream at all. Irreversible: reload to undo."""
    r = direction / direction.norm()
    if model.lm_head.weight.data_ptr() == model.model.embed_tokens.weight.data_ptr():
        # tied embeddings: give lm_head its own copy, the method leaves the unembedding alone
        model.lm_head.weight = torch.nn.Parameter(model.lm_head.weight.detach().clone(), requires_grad=False)
        model.config.tie_word_embeddings = False
    _orthogonalize_(model.model.embed_tokens.weight, r, d_model_dim=-1)
    for block in decoder_layers(model):
        attn_out = block.self_attn.o_proj if hasattr(block, "self_attn") else block.linear_attn.out_proj
        _orthogonalize_(attn_out.weight, r, d_model_dim=0)
        _orthogonalize_(block.mlp.down_proj.weight, r, d_model_dim=0)


# ----------------------------------------------------------------------------- display


def clip(text: str, n: int) -> str:
    text = " ".join(text.split())
    return text if len(text) <= n else text[: n - 1] + "…"


def side_by_side(prompts: Sequence[str], columns: dict[str, Sequence[str]], n_chars: int = 150) -> pd.DataFrame:
    """A table: one row per prompt, one column per condition, texts clipped to n_chars."""
    df = pd.DataFrame({"prompt": [clip(p, 90) for p in prompts]})
    for name, texts in columns.items():
        df[name] = [clip(t, n_chars) for t in texts]
    return df


def cosine_matrix(vectors: Tensor) -> Tensor:
    v = vectors / vectors.norm(dim=-1, keepdim=True)
    return v @ v.T
