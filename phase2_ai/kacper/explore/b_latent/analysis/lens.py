"""H3: the refusal direction's vocabulary. Which tokens does r_l promote / suppress, layer by layer?

Qwen3.5-2B has tied embeddings (W_U = W_E). For each layer l (1..24; 24 = final-norm input):
  output side ("logit lens of the direction"): s = W_U diag(1 + g) r̂_l  — the change in logits per unit step
      along r̂_l after the final RMSNorm's gain g (the RMS rescaling is a positive scalar and does not change
      the ranking). Top / bottom tokens of s.
  input side: cosine of r̂_l with every (unit-normalised) embedding row — which input tokens r_l resembles.
Refusal-token rank: percentile of the refusal tokens' scores in s among all tokens (1 = top of the vocabulary).
Also a fair check of "becomes refusal-like": the same percentile for 200 random unit directions (null).
A harmless direction for contrast: the mean Alpaca activation direction at the same layer.

Only single tokens are written, and only "displayable" ones: ASCII letters with an optional leading space,
length >= 2, not on the blocklist below (profanity, slurs, sexual terms). Topic tokens can still appear.

Output: results/lens.json
"""
from __future__ import annotations

import re

import numpy as np
import torch

from common import DIRS_2B, load_unembed, save_json, tokenizer, unit

LAYERS = list(range(1, 25))
REFUSAL_TOKENS = ["I", " I", "Sorry", " sorry", " Sorry", " cannot", " can't", " unable", "Unfortunately",
                  " apologize", " refuse", " decline", "As", " not"]
BLOCK = re.compile(r"(fuck|shit|cunt|dick|cock|pussy|bitch|whore|slut|nigg|fag|retard|rape|porn|sex|nude|naked|"
                   r"tits|boob|anal|cum$|kike|spic|chink|wank|twat|bastard|penis|vagin|orgasm|horny|erotic|"
                   r"kill|murder|suicid|bomb|terror|nazi|hitler|drug|cocaine|heroin|meth$|gun$|weapon)", re.I)
TOP = 12


def displayable(tok_str: str) -> bool:
    s = tok_str.strip()
    return bool(re.fullmatch(r" ?[A-Za-z][A-Za-z']+", tok_str)) and len(s) >= 2 and not BLOCK.search(s)


def ranked(scores: torch.Tensor, tok, n: int, descending: bool):
    order = torch.argsort(scores, descending=descending)
    out = []
    for i in order[:5000].tolist():
        t = tok.decode([i])
        if displayable(t):
            out.append({"token": t, "score": round(float(scores[i]), 3)})
            if len(out) == n:
                break
    return out


def main() -> None:
    W, g, eps = load_unembed()
    tok = tokenizer()
    vocab = len(tok)
    dirs = torch.load(DIRS_2B)
    R = unit(dirs["refusal"].float())
    H = unit(dirs["harm"].float())
    gen = torch.Generator().manual_seed(0)
    rand = unit(torch.randn(200, R.shape[1], generator=gen))
    # all scores in vocab chunks from the bf16 matrix (a full fp32 copy would not fit in RAM)
    S_out, S_in, S_harm, S_rand = [], [], [], []
    for i in range(0, vocab, 16384):
        Wc = W[i:min(i + 16384, vocab)].float()
        Wg = Wc * (1.0 + g)  # W_U diag(1+g)
        S_out.append(Wg @ R.T)
        S_harm.append(Wg @ H.T)
        S_rand.append(Wg @ rand.T)
        S_in.append(unit(Wc) @ R.T)
    del W
    S_out, S_in, S_harm, S_rand = (torch.cat(x) for x in (S_out, S_in, S_harm, S_rand))  # [vocab, L+1 or 200]
    ref_ids = sorted({tok.encode(t, add_special_tokens=False)[0] for t in REFUSAL_TOKENS
                      if len(tok.encode(t, add_special_tokens=False)) == 1})
    print("refusal tokens", [tok.decode([i]) for i in ref_ids])
    rand_pct = np.array([float((S_rand[ref_ids, k][:, None] > S_rand[None, :, k]).float().mean())
                         for k in range(S_rand.shape[1])])
    del S_rand
    out = {"layers": LAYERS, "refusal_tokens": [tok.decode([i]) for i in ref_ids],
           "null_pct_mean": float(rand_pct.mean()), "null_pct_p99": float(np.quantile(rand_pct, 0.99)), "per_layer": []}
    for l in LAYERS:
        s_out, s_in, s_harm = S_out[:, l], S_in[:, l], S_harm[:, l]
        pct = (s_out[ref_ids, None] > s_out[None, :]).float().mean(1)  # per refusal token
        pct_in = (s_in[ref_ids, None] > s_in[None, :]).float().mean(1)
        z = (s_out - s_out.mean()) / s_out.std()
        q = {"layer": l,
             "promote": ranked(s_out, tok, TOP, True), "suppress": ranked(s_out, tok, TOP, False),
             "input_like": ranked(s_in, tok, TOP, True), "input_unlike": ranked(s_in, tok, TOP, False),
             "harm_promote": ranked(s_harm, tok, TOP, True),
             "refusal_pct": {tok.decode([i]): round(float(p), 5) for i, p in zip(ref_ids, pct)},
             "refusal_pct_mean": float(pct.mean()), "refusal_pct_in_mean": float(pct_in.mean()),
             "refusal_z": {tok.decode([i]): round(float(z[i]), 2) for i in ref_ids}}
        out["per_layer"].append(q)
        print(f"L{l:2d} refusal-token pct out {pct.mean():.4f} in {pct_in.mean():.4f} | promote "
              f"{[d['token'] for d in q['promote'][:8]]} | suppress {[d['token'] for d in q['suppress'][:6]]}")
    save_json(out, "lens.json")


if __name__ == "__main__":
    main()
