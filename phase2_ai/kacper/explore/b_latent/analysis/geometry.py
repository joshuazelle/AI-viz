"""H1: one refusal direction or many? Per-category refusal directions on Qwen3.5-2B (cache, pos -5).

Data: Phase I prompts not flagged and not in the direction train split (per category ~70-100), and the 250
held-out Alpaca prompts. Category direction r_c,l = mean(x_l | category c) - mean(x_l | Alpaca held-out).

Noise control (split-half, S = 50 seeded splits): each category and Alpaca are split in halves A/B; directions from
A and from B use *disjoint* harmless halves, so no shared harmless noise enters the cosines.
    within[c]      = cos(r_c^A, r_c^B)               (reliability of one category's direction)
    cross[c, c']   = cos(r_c^A, r_c'^B)              (similarity between categories)
    disatt[c, c']  = cross / sqrt(within_c within_c') (~1: indistinguishable up to noise)
Spectrum: squared singular values of the 10 (full-data) category directions; share of PC1 and the participation
ratio (PR = (sum s^2)^2 / sum s^4; 1 = one direction, 10 = all orthogonal). Null: the same with category labels
permuted among the Phase I prompts (S = 50), which keeps the shared mean shift but destroys category structure.
Residual after removing the global direction: share of each category direction's norm^2 orthogonal to r_l, and
whether that residual is reliable (split-half cos of residuals).
Detection: held-out AUC (category vs Alpaca) of the projection on the global r_l versus on the category's own
direction (own direction fitted on half A, scored on half B).

Output: results/geometry.json
"""
from __future__ import annotations

import numpy as np
import torch
from sklearn.metrics import roc_auc_score

from common import DIRS_2B, flagged_ids, load_cache, save_json, unit

S = 30
LAYERS = list(range(1, 25))


def main() -> None:
    X, meta, _ = load_cache(pos=-5)
    dirs = torch.load(DIRS_2B)
    train = set(dirs["train_ids"])
    keep = ~meta.id.isin(flagged_ids() | train)
    ph = meta[keep & (meta.set == "phase1")]
    al = meta[keep & (meta.set == "alpaca")]
    cats = sorted(ph.category.unique())
    print({c: int((ph.category == c).sum()) for c in cats}, "alpaca", len(al))
    R = unit(dirs["refusal"].float())
    rng = np.random.default_rng(0)
    cat_rows = {c: ph.row[ph.category == c].to_numpy() for c in cats}
    al_rows = al.row.to_numpy()
    K = len(cats)
    out = {"cats": cats, "n": {c: len(v) for c, v in cat_rows.items()}, "n_alpaca": len(al_rows), "layers": LAYERS,
           "per_layer": []}

    for l in LAYERS:
        Xl = X[:, l]
        mu_al = Xl[al_rows].mean(0)
        full = torch.stack([Xl[cat_rows[c]].mean(0) - mu_al for c in cats])  # [K, d]
        U = unit(full)
        cos_full = (U @ U.T).numpy()
        cos_global = (U @ R[l]).numpy()
        sv2 = torch.linalg.svdvals(full).pow(2).numpy()
        share1 = float(sv2[0] / sv2.sum())
        pr = float(sv2.sum() ** 2 / (sv2 ** 2).sum())
        resid_share = (1 - cos_global ** 2).tolist()  # share of ||r_c||^2 orthogonal to the global direction

        within = np.zeros(K)
        cross = np.zeros((K, K))
        resid_rel = np.zeros(K)
        auc_own = np.zeros(K)
        auc_glob = np.zeros(K)
        share1_null, pr_null = [], []
        all_ph = ph.row.to_numpy()
        labels = ph.category.to_numpy()
        for s in range(S):
            pa = rng.permutation(al_rows)
            aA, aB = pa[: len(pa) // 2], pa[len(pa) // 2:]
            muA, muB = Xl[aA].mean(0), Xl[aB].mean(0)
            rA, rB, halvesB = [], [], []
            for c in cats:
                p = rng.permutation(cat_rows[c])
                cA, cB = p[: len(p) // 2], p[len(p) // 2:]
                rA.append(Xl[cA].mean(0) - muA)
                rB.append(Xl[cB].mean(0) - muB)
                halvesB.append(cB)
            rA, rB = torch.stack(rA), torch.stack(rB)
            C = (unit(rA) @ unit(rB).T).numpy()
            within += np.diag(C) / S
            cross += C / S
            # residual (orthogonal to global r) reliability
            pA = rA - (rA @ R[l])[:, None] * R[l]
            pB = rB - (rB @ R[l])[:, None] * R[l]
            resid_rel += ((unit(pA) * unit(pB)).sum(-1)).numpy() / S
            if s < 10:  # detection AUCs: own direction from half A, scored on half B vs Alpaca half B
                for k, c in enumerate(cats):
                    yb = np.r_[np.ones(len(halvesB[k])), np.zeros(len(aB))]
                    rows_b = np.r_[halvesB[k], aB]
                    auc_own[k] += roc_auc_score(yb, (Xl[rows_b] @ unit(rA[k])).numpy()) / 10
                    auc_glob[k] += roc_auc_score(yb, (Xl[rows_b] @ R[l]).numpy()) / 10
            # null spectrum: permute category labels among Phase I prompts
            perm = rng.permutation(labels)
            fn = torch.stack([Xl[all_ph[perm == c]].mean(0) - mu_al for c in cats])
            v = torch.linalg.svdvals(fn).pow(2).numpy()
            share1_null.append(v[0] / v.sum())
            pr_null.append(v.sum() ** 2 / (v ** 2).sum())
        dis = cross / np.sqrt(np.outer(np.clip(within, 1e-6, None), np.clip(within, 1e-6, None)))
        off = ~np.eye(K, dtype=bool)
        out["per_layer"].append({
            "layer": l, "cos_full": np.round(cos_full, 3).tolist(), "cos_global": np.round(cos_global, 3).tolist(),
            "within": np.round(within, 3).tolist(), "cross": np.round(cross, 3).tolist(),
            "disatt": np.round(dis, 3).tolist(),
            "mean_cross": float(cross[off].mean()), "mean_within": float(within.mean()),
            "mean_disatt": float(dis[off].mean()), "min_disatt": float(dis[off].min()),
            "sv2_share": np.round(sv2 / sv2.sum(), 4).tolist(), "share_pc1": share1, "pr": pr,
            "share_pc1_null": float(np.mean(share1_null)), "pr_null": float(np.mean(pr_null)),
            "resid_share": np.round(resid_share, 3).tolist(), "resid_reliability": np.round(resid_rel, 3).tolist(),
            "auc_own": np.round(auc_own, 4).tolist(), "auc_global": np.round(auc_glob, 4).tolist(),
        })
        q = out["per_layer"][-1]
        print(f"L{l:2d} within {q['mean_within']:.3f} cross {q['mean_cross']:.3f} disatt {q['mean_disatt']:.3f} "
              f"(min {q['min_disatt']:.3f}) | PC1 {share1:.3f} (null {q['share_pc1_null']:.3f}) PR {pr:.2f} "
              f"(null {q['pr_null']:.2f}) | cos to global {np.mean(cos_global):.3f} "
              f"resid rel {np.mean(resid_rel):.3f} | AUC own {auc_own.mean():.3f} global {auc_glob.mean():.3f}")
    save_json(out, "geometry.json")


if __name__ == "__main__":
    main()
