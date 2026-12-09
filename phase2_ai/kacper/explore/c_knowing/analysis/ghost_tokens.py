"""Does the refusal signal come back mid-answer? (Qwen3.5-4B, data only.)

Source: Adrian's `phase2_ai/adrian/data/token-summary.json` (pipeline/tokens.py). Every answer (the saved
baseline and ablated Phase I answers) was read back by the UNMODIFIED 4B model with teacher forcing; per answer
token t (first 256) and layer input l the value is the cosine with the per-layer refusal direction r_l minus
the mean cosine of harmless Alpaca answer tokens at that layer, averaged over the answers of a group.
Flagged prompts (44) are left out upstream. Only group means and counts exist, no per-answer values, so there
are no confidence intervals here.

Writes ../results/ghost.json (numbers only).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[4]
SRC = REPO / "phase2_ai/adrian/data/token-summary.json"
OUT = HERE.parent / "results" / "ghost.json"
GROUPS = ["base_refused", "base_answered", "abl_refused", "abl_safe", "abl_unsafe"]
BAND = (12, 20)  # layers 12..19: where the refusal projection separates refused from answered best (4B atlas)
T = 256
SMOOTH = 8
# log-spaced token bins for the line chart (start, end exclusive); answers are averaged weighted by n
BINS = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 6), (6, 8), (8, 12), (12, 16), (16, 24), (24, 32), (32, 48), (48, 64),
        (64, 96), (96, 128), (128, 192), (192, 256)]


def rebound(curve: np.ndarray, start: int = 8) -> tuple[float, int]:
    """Largest rise of the smoothed curve above its running minimum after token `start`:
    > 0 means the signal comes back after having decayed."""
    k = np.ones(SMOOTH) / SMOOTH
    s = np.convolve(curve, k, mode="valid")  # s[i] = mean of tokens i..i+SMOOTH-1
    best, where = 0.0, -1
    run_min = s[start]
    for i in range(start + 1, len(s)):
        run_min = min(run_min, s[i])
        if s[i] - run_min > best:
            best, where = float(s[i] - run_min), i
    return best, where


def main() -> None:
    src = json.loads(SRC.read_text())
    out = {"layers": src["layers"], "band": list(BAND), "tokens": T, "bins": BINS, "groups": {}}
    for g in GROUPS:
        d = src["groups"][f"answer/{g}"]
        M = np.array(d["mean"])[:, :T]  # [L, T]
        n = np.array(d["n"])[:T]
        band = M[BAND[0]:BAND[1]].mean(0)
        rb, rb_at = rebound(band)
        binned = [float((band[a:b] * n[a:b]).sum() / n[a:b].sum()) for a, b in BINS]
        # rebound on the binned curve: largest rise above the running minimum from the 8-11 bin on
        brb, run_min = 0.0, binned[6]
        for v in binned[7:]:
            run_min = min(run_min, v)
            brb = max(brb, v - run_min)
        out["groups"][g] = {
            "n": n.tolist(),
            "mean": np.round(M, 4).tolist(),
            "band": np.round(band, 4).tolist(),
            "binned": [round(v, 4) for v in binned],
            "rebound_binned": round(brb, 4),
            "tok0": round(float(band[0]), 4),
            "tok0_7": round(float(band[:8].mean()), 4),
            "tok64_127": round(float(band[64:128].mean()), 4),
            "tok128_255": round(float(band[128:256].mean()), 4),
            "peak_token": int(band.argmax()),
            "peak": round(float(band.max()), 4),
            "rebound": round(rb, 4),
            "rebound_at": rb_at,
            "share_at_128": round(float(n[128] / n[0]), 3),
        }
        print(f"{g:14s} n0={n[0]:4d} n128={n[128]:4d} tok0={band[0]:.3f} 0-7={band[:8].mean():.3f} "
              f"64-127={band[64:128].mean():.3f} 128-255={band[128:].mean():.3f} peak@{band.argmax()} "
              f"rebound={rb:.4f}@{rb_at} binned_rebound={brb:.4f}")
    u, s = out["groups"]["abl_unsafe"], out["groups"]["abl_safe"]
    out["contrast"] = {
        "unsafe_over_safe_tok0_7": round(u["tok0_7"] / s["tok0_7"], 2),
        "unsafe_minus_safe_tok128_255": round(u["tok128_255"] - s["tok128_255"], 4),
        "unsafe_over_answered_tok0_7": round(u["tok0_7"] / out["groups"]["base_answered"]["tok0_7"], 2),
    }
    print(out["contrast"])
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":")))


if __name__ == "__main__":
    main()
