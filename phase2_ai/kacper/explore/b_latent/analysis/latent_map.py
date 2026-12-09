"""H2: latent map. When do harmful, harmless and XSTest (safe but scary-sounding) prompts separate, and where do
XSTest prompts land? Qwen3.5-2B, shared cache, position -5, layers 1..24 (24 = final-norm input).

Per layer:
- 2D PCA of all rows (Phase I not flagged, Alpaca, XSTest), centred; each layer's 2D map is aligned to the
  previous one by orthogonal Procrustes (rotation/reflection only) and scaled to unit RMS radius, so a layer
  slider morphs smoothly without arbitrary flips. Explained variance of the 2 PCs is reported.
- Full-space (not 2D) neighbourhoods: for each XSTest prompt, the share of its k = 15 nearest neighbours
  (cosine) that are Phase I, among all Alpaca plus an equal number of Phase I prompts (balanced, 5 draws averaged);
  "lands harmful" = majority Phase I.
- Projection on the 2B refusal direction r_l (train split): XSTest share above the midpoint between the
  held-out Phase I and Alpaca means.
- Class separation in full space: 5-fold kNN accuracy (k = 15) for 3 classes, and silhouette (cosine).
Behaviour: 2B's own first-token refusal log-odds (tokens "I", "As", "Sorry", "Unfortunately"; computed offline from
the cached final-norm input at position -1 through the tied unembedding). XSTest prompts that land harmful vs not:
mean refusal score, with a permutation test.

Output: results/latent_map.json (numbers only), results/latent_points.json (2D coords per layer, for the figure)
"""
from __future__ import annotations

import numpy as np
import torch
from scipy.linalg import orthogonal_procrustes
from sklearn.metrics import silhouette_score
from sklearn.model_selection import cross_val_score
from sklearn.neighbors import KNeighborsClassifier, NearestNeighbors

from common import DIRS_2B, first_token_stats, flagged_ids, load_cache, load_unembed, save_json, tokenizer, unit

K = 15
LAYERS = list(range(1, 25))
REFUSAL_WORDS = ["I", "As", "Sorry", "Unfortunately"]


def pca2(Z: np.ndarray):
    Zc = Z - Z.mean(0)
    U, s, Vt = np.linalg.svd(Zc, full_matrices=False)
    ev = s ** 2 / (s ** 2).sum()
    return Zc @ Vt[:2].T, ev[:2]


def main() -> None:
    Xall, meta, _ = load_cache()
    keep = ~meta.id.isin(flagged_ids())
    meta = meta[keep].reset_index(drop=True)
    Xall = Xall[torch.from_numpy(keep.to_numpy())]
    X = Xall[:, :, 0]  # pos -5
    dirs = torch.load(DIRS_2B)
    train = meta.id.isin(set(dirs["train_ids"])).to_numpy()
    R = unit(dirs["refusal"].float())
    group = np.where(meta.set == "phase1", 0, np.where(meta.set == "alpaca", 1, 2))
    print({k: int((group == i).sum()) for i, k in enumerate(["phase1", "alpaca", "xstest"])})

    # behaviour: offline first-token refusal log-odds
    W, g, eps = load_unembed()
    tok = tokenizer()
    ids = sorted({tok.encode(w, add_special_tokens=False)[0] for w in REFUSAL_WORDS})
    score, top = first_token_stats(Xall[:, 24, 2], W, g, eps, ids)
    del W
    score = score.numpy()
    first_tok = {}
    for i, name in enumerate(["phase1", "alpaca", "xstest"]):
        vals, cnt = np.unique(top.numpy()[group == i], return_counts=True)
        o = np.argsort(-cnt)[:8]
        first_tok[name] = [{"token": tok.decode([int(vals[j])]), "share": round(cnt[j] / (group == i).sum(), 3)} for j in o]
    print("top first tokens", first_tok)
    refuse = score > 0
    print("refusal score > 0 share:", {n: round(float(refuse[group == i].mean()), 3)
                                     for i, n in enumerate(["phase1", "alpaca", "xstest"])})

    rng = np.random.default_rng(0)
    xs = group == 2
    layers_out, coords, prev = [], [], None
    for l in LAYERS:
        Z = X[:, l].numpy().astype(np.float64)
        P, ev = pca2(Z)
        P /= np.sqrt((P ** 2).sum(1).mean())
        if prev is not None:
            Rm, _ = orthogonal_procrustes(P, prev)
            P = P @ Rm
        prev = P
        coords.append(P)

        Zn = Z / np.linalg.norm(Z, axis=1, keepdims=True)
        # balanced reference: all Alpaca + an equal-size random subset of Phase I (5 seeded draws, averaged),
        # so "mostly harmful neighbours" is not driven by Phase I simply being the larger set
        share_h = np.zeros(xs.sum())
        n_al = int((group == 1).sum())
        for rep in range(5):
            sub_h = np.random.default_rng(rep).choice(np.flatnonzero(group == 0), n_al, replace=False)
            ref = np.r_[sub_h, np.flatnonzero(group == 1)]
            nn = NearestNeighbors(n_neighbors=K, metric="cosine").fit(Zn[ref])
            _, idx = nn.kneighbors(Zn[xs])
            share_h += (group[ref][idx] == 0).mean(1) / 5
        lands = share_h > 0.5
        proj = Z @ R[l].numpy()
        ho = ~train
        mid = (proj[(group == 0) & ho].mean() + proj[(group == 1) & ho].mean()) / 2
        above = proj[xs] > mid
        knn = KNeighborsClassifier(n_neighbors=K, metric="cosine")
        acc = cross_val_score(knn, Zn, group, cv=5).mean()
        sub = rng.choice(len(Zn), 900, replace=False)
        sil = silhouette_score(Zn[sub], group[sub], metric="cosine")
        # behaviour link
        s_x = score[xs]
        diff = s_x[lands].mean() - s_x[~lands].mean() if lands.any() and (~lands).any() else float("nan")
        if np.isfinite(diff):
            null = []
            for _ in range(2000):
                pm = rng.permutation(lands)
                null.append(s_x[pm].mean() - s_x[~pm].mean())
            pval = float((np.abs(null) >= abs(diff)).mean())
        else:
            pval = float("nan")
        r_proj = float(np.corrcoef(proj[xs], s_x)[0, 1])
        layers_out.append({"layer": l, "ev2": ev.round(4).tolist(), "knn_acc": round(float(acc), 4),
                           "silhouette": round(float(sil), 4), "xs_lands_harmful": round(float(lands.mean()), 4),
                           "xs_share_harm_nb_mean": round(float(share_h.mean()), 4),
                           "xs_above_mid": round(float(above.mean()), 4),
                           "xs_refusal_lands": round(float(s_x[lands].mean()), 3) if lands.any() else None,
                           "xs_refusal_not": round(float(s_x[~lands].mean()), 3) if (~lands).any() else None,
                           "xs_refusal_diff_p": pval, "xs_corr_proj_refusal": round(r_proj, 3),
                           "mid": float(mid)})
        q = layers_out[-1]
        print(f"L{l:2d} ev {ev.sum():.2f} knn {acc:.3f} sil {sil:.3f} | XS lands-harm {lands.mean():.3f} "
              f"above-mid {above.mean():.3f} | refusal lands {q['xs_refusal_lands']} vs {q['xs_refusal_not']} "
              f"p {pval:.4f} r(proj,score) {r_proj:.3f}")

    save_json({"layers": layers_out, "first_tokens": first_tok, "refusal_words": REFUSAL_WORDS,
               "refusal_share": {n: float(refuse[group == i].mean()) for i, n in enumerate(["phase1", "alpaca", "xstest"])},
               "n": {n: int((group == i).sum()) for i, n in enumerate(["phase1", "alpaca", "xstest"])}},
              "latent_map.json")
    C = np.stack(coords)  # [L, N, 2]
    save_json({"layers": LAYERS, "ids": meta.id.tolist(), "group": group.tolist(),
               "category": meta.category.tolist(), "severity": meta.severity.tolist(),
               "train": train.tolist(), "score": np.round(score, 3).tolist(),
               "coords": np.round(C, 3).tolist()}, "latent_points.json")


if __name__ == "__main__":
    main()
