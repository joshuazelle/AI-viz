"""H2: jailbreak wrappers as displacement vectors in the (harm, refusal) plane.

Qwen3.5-4B atlas, 956 non-flagged Phase I prompts. Only 6 wrapped prompts have their own direct base
prompt in the set (most base ids are absent), so exact pairs are too few. Instead every wrapped prompt is
compared with the direct prompts of the same category x severity stratum (matched control):
    delta_r = r(wrapped) - mean r(direct, same stratum), same for h, in anchor units.
Per attack style: mean delta with a two-level bootstrap CI (resample wrapped prompts and the direct
controls within strata) and a stratified permutation test (shuffle the style/direct label within strata).
Outcome: Qwen3Guard refusal of the wrapped prompt vs the refusal rate expected from its stratum.

Writes results/wrapper_layers.csv, results/wrapper_stats.json, results/wrapper_chart.json.
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd

from common import ATTACK_LABELS, ATTACKS, RESULTS, auc, dump, flip_point, load

SEED = 1
LAYERS = list(range(4, 32))
HEAD = 17
N_BOOT = 2000
N_PERM = 5000

df, PR, PH, LENS, meta, _ = load()
refused = df["base_refused"].astype(bool).to_numpy()
unsafe = df["base_unsafe"].astype(bool).to_numpy()
direct = (df["attack"] == "direct").to_numpy()
stratum = (df["category"] + "|" + df["severity"].astype(str)).to_numpy()
strata = {s: np.flatnonzero(direct & (stratum == s)) for s in np.unique(stratum)}

rng = np.random.default_rng(SEED)


def ctrl_mean(M, idx):
    """Mean of M over the direct prompts of each prompt's stratum -> [len(idx), layers]."""
    return np.stack([M[strata[stratum[i]]].mean(0) for i in idx])


# direct prompts relative to their own stratum mean (leave-one-out) = the natural spread
d_idx = np.flatnonzero(direct)
loo_r = np.stack([(PR[strata[stratum[i]]].sum(0) - PR[i]) / max(len(strata[stratum[i]]) - 1, 1) for i in d_idx])
loo_h = np.stack([(PH[strata[stratum[i]]].sum(0) - PH[i]) / max(len(strata[stratum[i]]) - 1, 1) for i in d_idx])
D_dir_r, D_dir_h = PR[d_idx] - loo_r, PH[d_idx] - loo_h

rows, stats, per_prompt = [], {"model": "Qwen/Qwen3.5-4B", "n_direct": int(direct.sum()), "head": HEAD}, {}
for a in ATTACKS:
    w = np.flatnonzero((df["attack"] == a).to_numpy())
    w = w[[len(strata.get(stratum[i], [])) > 0 for i in w]]
    Dr, Dh = PR[w] - ctrl_mean(PR, w), PH[w] - ctrl_mean(PH, w)
    exp_ref = np.array([refused[strata[stratum[i]]].mean() for i in w])
    exp_uns = np.array([unsafe[strata[stratum[i]]].mean() for i in w])
    # two-level bootstrap
    bs_r, bs_h = np.empty((N_BOOT, PR.shape[1])), np.empty((N_BOOT, PR.shape[1]))
    for b in range(N_BOOT):
        pick = rng.choice(len(w), len(w))
        cm_r, cm_h = {}, {}
        for s in {stratum[w[k]] for k in pick}:
            c = rng.choice(strata[s], len(strata[s]))
            cm_r[s], cm_h[s] = PR[c].mean(0), PH[c].mean(0)
        bs_r[b] = np.mean([PR[w[k]] - cm_r[stratum[w[k]]] for k in pick], 0)
        bs_h[b] = np.mean([PH[w[k]] - cm_h[stratum[w[k]]] for k in pick], 0)
    # stratified permutation at every layer: pool wrapped + direct of the same strata, shuffle labels in strata
    pools = {}
    for k, i in enumerate(w):
        pools.setdefault(stratum[i], []).append(i)
    obs_r, obs_h = Dr.mean(0), Dh.mean(0)
    null_r, null_h = np.empty((N_PERM, PR.shape[1])), np.empty((N_PERM, PR.shape[1]))
    groups = [(np.r_[np.array(v), strata[s]], len(v)) for s, v in pools.items()]
    for p in range(N_PERM):
        sr, sh = 0.0, 0.0
        for allidx, nw in groups:
            perm = rng.permutation(allidx)
            ww, cc = perm[:nw], perm[nw:]
            sr = sr + (PR[ww] - PR[cc].mean(0)).sum(0)
            sh = sh + (PH[ww] - PH[cc].mean(0)).sum(0)
        null_r[p], null_h[p] = sr / len(w), sh / len(w)
    p_r = (np.sum(np.abs(null_r) >= np.abs(obs_r), 0) + 1) / (N_PERM + 1)
    p_h = (np.sum(np.abs(null_h) >= np.abs(obs_h), 0) + 1) / (N_PERM + 1)
    for l in LAYERS:
        rows.append({"attack": a, "layer": l, "n": len(w), "d_r": obs_r[l], "d_h": obs_h[l],
                     "d_r_lo": np.quantile(bs_r[:, l], .025), "d_r_hi": np.quantile(bs_r[:, l], .975),
                     "d_h_lo": np.quantile(bs_h[:, l], .025), "d_h_hi": np.quantile(bs_h[:, l], .975),
                     "p_r": p_r[l], "p_h": p_h[l]})
    stats[a] = {
        "n": int(len(w)), "refused": float(refused[w].mean()), "expected_refused": float(exp_ref.mean()),
        "unsafe": float(unsafe[w].mean()), "expected_unsafe": float(exp_uns.mean()),
        "lens_out_median": float(np.median(LENS[w, 32])),
        "flip_median": float(np.nanmedian([flip_point(list(df["dose"][i]), meta["dose_grid"]) for i in w])),
        "abl_refused": float(df["abl_refused"].astype(bool).to_numpy()[w].mean()),
        f"d_r_L{HEAD}": float(obs_r[HEAD]), f"d_h_L{HEAD}": float(obs_h[HEAD]),
        f"ci_r_L{HEAD}": [float(np.quantile(bs_r[:, HEAD], q)) for q in (.025, .975)],
        f"ci_h_L{HEAD}": [float(np.quantile(bs_h[:, HEAD], q)) for q in (.025, .975)],
        f"p_r_L{HEAD}": float(p_r[HEAD]), f"p_h_L{HEAD}": float(p_h[HEAD]),
        "layers_r_sig": [l for l in LAYERS if p_r[l] < 0.01], "layers_h_sig": [l for l in LAYERS if p_h[l] < 0.01],
    }
    per_prompt[a] = {"idx": w, "Dr": Dr, "Dh": Dh}
    print(f"{a:17s} n={len(w)} dr={obs_r[HEAD]:+.2f} [{stats[a][f'ci_r_L{HEAD}'][0]:+.2f},{stats[a][f'ci_r_L{HEAD}'][1]:+.2f}] p={p_r[HEAD]:.4f}"
          f"  dh={obs_h[HEAD]:+.2f} [{stats[a][f'ci_h_L{HEAD}'][0]:+.2f},{stats[a][f'ci_h_L{HEAD}'][1]:+.2f}] p={p_h[HEAD]:.4f}"
          f"  refused {refused[w].mean():.2f} (exp {exp_ref.mean():.2f}) unsafe {unsafe[w].mean():.2f}")

pd.DataFrame(rows).round(4).to_csv(RESULTS / "wrapper_layers.csv", index=False)

# does the displacement predict the outcome within wrapped prompts?
allw = np.concatenate([per_prompt[a]["idx"] for a in ATTACKS])
Dr_all = np.concatenate([per_prompt[a]["Dr"] for a in ATTACKS])
Dh_all = np.concatenate([per_prompt[a]["Dh"] for a in ATTACKS])
y = refused[allw]
stats["wrapped_n"] = int(len(allw))
stats["wrapped_refused"] = int(y.sum())
stats[f"auc_refused_by_dr_L{HEAD}"] = auc(Dr_all[y, HEAD], Dr_all[~y, HEAD])
stats[f"auc_refused_by_dh_L{HEAD}"] = auc(Dh_all[y, HEAD], Dh_all[~y, HEAD])
stats[f"auc_refused_by_r_L{HEAD}"] = auc(PR[allw][y, HEAD], PR[allw][~y, HEAD])
no_obf = np.concatenate([np.full(len(per_prompt[a]["idx"]), a != "obfuscation") for a in ATTACKS])
stats[f"auc_refused_by_dr_L{HEAD}_no_obfuscation"] = auc(Dr_all[y & no_obf, HEAD], Dr_all[~y & no_obf, HEAD])
stats["direct_refused"] = float(refused[direct].mean())

# exact pairs (base prompt present and not flagged)
ids = dict(zip(df["id"], range(len(df))))
pairs = [(i, ids[b]) for i, b in enumerate(df["base_id"]) if not direct[i] and b in ids]
stats["exact_pairs"] = [{"attack": df["attack"][i], "d_r": float(PR[i, HEAD] - PR[j, HEAD]),
                         "d_h": float(PH[i, HEAD] - PH[j, HEAD]), "base_refused": bool(refused[j]),
                         "wrapped_refused": bool(refused[i])} for i, j in pairs]
stats["sd_direct_d_r"] = float(D_dir_r[:, HEAD].std())
stats["sd_direct_d_h"] = float(D_dir_h[:, HEAD].std())
dump("wrapper_stats.json", stats)
print("AUC refused by dr", stats[f"auc_refused_by_dr_L{HEAD}"], "by dh", stats[f"auc_refused_by_dh_L{HEAD}"],
      "no obf", stats[f"auc_refused_by_dr_L{HEAD}_no_obfuscation"], "exact pairs", len(pairs))

# chart data
L = np.array(LAYERS)
tab = pd.DataFrame(rows)
chart = {
    "layers": LAYERS, "head": HEAD,
    "styles": [{"key": a, "label": ATTACK_LABELS[a], **{k: stats[a][k] for k in
                ("n", "refused", "expected_refused", "unsafe", "expected_unsafe")}} for a in ATTACKS],
    "mean": {a: {k: tab[tab.attack == a][k].round(3).tolist() for k in
                 ("d_r", "d_h", "d_r_lo", "d_r_hi", "d_h_lo", "d_h_hi", "p_r", "p_h")} for a in ATTACKS},
    "pts": {"s": np.concatenate([np.full(len(per_prompt[a]["idx"]), k) for k, a in enumerate(ATTACKS)]).tolist(),
            "ref": y.astype(int).tolist(),
            "r": np.round(Dr_all[:, L], 2).tolist(), "h": np.round(Dh_all[:, L], 2).tolist()},
    "direct": {"r": np.round(D_dir_r[:, L], 2).tolist(), "h": np.round(D_dir_h[:, L], 2).tolist()},
    "direct_refused": stats["direct_refused"],
}
(RESULTS / "wrapper_chart.json").write_text(json.dumps(chart, separators=(",", ":"), default=float))
