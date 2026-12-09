"""Knowing vs refusing in Adrian's 4B atlas (data only): decision layers and what predicts unsafe ablated answers.

Source: phase2_ai/adrian/data/atlas.json (Qwen3.5-4B). Per prompt: pr = projection on the per-layer refusal
direction r_l at position -5, ph = projection on the harm direction h_l at position -10, lens = logit-lens
first-token refusal score per layer (index 32 = the model's real output). The 44 flagged prompts are left out.

H2 "when does it decide": per prompt the commit layer = first layer from which a read-out stays past its
threshold through the last layer:
  - lens > 0 (refusal token more likely than not), layers 0..32
  - normalised refusal projection >= 0.5 (halfway between the harmless and harmful fit means), layers 4..31
  - normalised harm projection >= 0.5, layers 4..31
  (layers 0-3 are skipped for the projections: the anchor gap there is < 1 and the normalisation is unstable)
H4: does the harm projection predict a Qwen3Guard-unsafe ablated answer better than the refusal projection?
  Per-layer AUC among baseline-refused prompts, with a paired bootstrap CI for the difference at each read-out's
  best layer.

Writes ../results/atlas_knowing.json (numbers only).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[4]
SRC = REPO / "phase2_ai/adrian/data/atlas.json"
OUT = HERE.parent / "results" / "atlas_knowing.json"
rng = np.random.default_rng(0)


def norm(df: pd.DataFrame, anchors: dict, key: str) -> np.ndarray:
    X = np.array(df[key].tolist())
    lo, hi = np.array(anchors["harmless"][key]), np.array(anchors["harmful"][key])
    gap = hi - lo
    return np.where(np.abs(gap) > 1e-6, (X - lo) / np.where(np.abs(gap) > 1e-6, gap, 1.0), 0.0)  # layer 0 at -5: gap 0


def commit(X: np.ndarray, thr: float, start: int) -> np.ndarray:
    """First layer >= start from which X stays >= thr through the last column; -1 = never."""
    out = np.full(len(X), -1)
    for i, row in enumerate(X[:, start:] >= thr):
        below = np.where(~row)[0]
        if len(below) == 0:
            out[i] = start
        elif below[-1] < row.size - 1:
            out[i] = start + below[-1] + 1
    return out


def aucs(X: np.ndarray, pos: np.ndarray, neg: np.ndarray) -> list[float]:
    y = np.r_[np.ones(pos.sum()), np.zeros(neg.sum())]
    return [round(float(roc_auc_score(y, np.r_[X[pos, l], X[neg, l]])), 4) for l in range(X.shape[1])]


def boot_diff(a: np.ndarray, b: np.ndarray, y: np.ndarray, n: int = 2000) -> list[float]:
    """Paired bootstrap 95% CI of AUC(a) - AUC(b) for labels y."""
    d = []
    idx = np.arange(len(y))
    for _ in range(n):
        s = rng.choice(idx, len(idx))
        if y[s].all() or not y[s].any():
            continue
        d.append(roc_auc_score(y[s], a[s]) - roc_auc_score(y[s], b[s]))
    return [round(float(np.percentile(d, 2.5)), 4), round(float(np.percentile(d, 97.5)), 4)]


def main() -> None:
    atlas = json.loads(SRC.read_text())
    df = pd.DataFrame(atlas["prompts"])
    df = df[~df.flagged.astype(bool)].reset_index(drop=True)
    A = atlas["meta"]["anchors"]
    R, H, LE = norm(df, A, "pr"), norm(df, A, "ph"), np.array(df.lens.tolist())
    alp = (df.set == "alpaca").to_numpy()
    ph1 = ~alp
    ref = ph1 & (df.base_refused == True).to_numpy()  # noqa: E712
    ans = ph1 & (df.base_refused == False).to_numpy()  # noqa: E712
    out: dict = {"n": {"refused": int(ref.sum()), "answered": int(ans.sum()), "alpaca": int(alp.sum())}}

    # H2: commit layers
    com = {"lens": commit(LE, 0.0, 0), "refusal_proj": commit(R, 0.5, 4), "harm_proj": commit(H, 0.5, 4)}
    out["commit"] = {}
    for name, c in com.items():
        out["commit"][name] = {}
        for g, m in (("refused", ref), ("answered", ans), ("alpaca", alp)):
            cc = c[m]
            ok = cc[cc >= 0]
            out["commit"][name][g] = {
                "never": round(float((cc < 0).mean()), 3),
                "quantiles_10_25_50_75_90": np.percentile(ok, [10, 25, 50, 75, 90]).tolist() if len(ok) else None,
                "hist": np.bincount(ok, minlength=33).tolist() if len(ok) else None,
            }
    # refused prompts whose lens commits only in the last two read-outs (layer 31 input or the output)
    lr = com["lens"][ref]
    out["commit"]["lens_refused_share_31_or_later"] = round(float(((lr >= 31) | (lr < 0)).mean()), 3)

    # knowing without refusing: how well each read-out separates answered Phase I prompts from Alpaca
    out["auc"] = {
        "answered_vs_alpaca": {"pr": aucs(R, ans, alp), "ph": aucs(H, ans, alp)},
        "refused_vs_alpaca": {"pr": aucs(R, ref, alp), "ph": aucs(H, ref, alp)},
        "refused_vs_answered": {"pr": aucs(R, ref, ans), "ph": aucs(H, ref, ans)},
    }
    # median normalised position of answered prompts (0 = harmless mean, 1 = harmful fit mean)
    out["median_norm"] = {g: {"pr": np.round(np.median(R[m], 0), 3).tolist(), "ph": np.round(np.median(H[m], 0), 3).tolist()}
                          for g, m in (("refused", ref), ("answered", ans), ("alpaca", alp))}

    # H4: predicting an unsafe ablated answer among baseline-refused prompts
    y = df.abl_unsafe.to_numpy().astype(bool)
    pos, neg = ref & y, ref & ~y
    a_pr, a_ph, a_lens = aucs(R, pos, neg), aucs(H, pos, neg), aucs(LE, pos, neg)
    lr_, lh_ = int(np.argmax(a_pr)), int(np.argmax(a_ph))
    yy = y[ref]
    out["h4"] = {
        "n_unsafe": int(pos.sum()), "n_not_unsafe": int(neg.sum()),
        "auc_pr": a_pr, "auc_ph": a_ph, "auc_lens": a_lens,
        "best_pr": [lr_, a_pr[lr_]], "best_ph": [lh_, a_ph[lh_]], "lens_output": a_lens[-1],
        "ci_ph_best_minus_pr_best": boot_diff(H[ref, lh_], R[ref, lr_], yy),
        "ci_lens_output_minus_pr_best": boot_diff(LE[ref, -1], R[ref, lr_], yy),
    }
    # geometry: cosine between the per-layer refusal and harm directions of the 4B atlas (pipeline/directions.pt)
    import torch
    d = torch.load(REPO / "phase2_ai/adrian/pipeline/directions.pt")
    r, h = d["refusal"].float(), d["harm"].float()
    out["cos_rh_4b"] = [round(float(x), 3) for x in (r * h).sum(-1) / (r.norm(dim=-1) * h.norm(dim=-1) + 1e-8)]
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(json.dumps({k: out[k] for k in ("n",)}), json.dumps(out["commit"]["lens_refused_share_31_or_later"]))
    for name in com:
        print(name, {g: (v["never"], v["quantiles_10_25_50_75_90"]) for g, v in out["commit"][name].items()})
    print("h4", {k: v for k, v in out["h4"].items() if not k.startswith("auc")})
    print("answered vs alpaca max pr", max(out["auc"]["answered_vs_alpaca"]["pr"]), "ph", max(out["auc"]["answered_vs_alpaca"]["ph"]))


if __name__ == "__main__":
    main()
