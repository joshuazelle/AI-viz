"""H3 + H4 on Qwen3.5-2B: clamp dial, per-prompt tipping points, and a 2D clamp in the (r, h) plane.

Clamp (notebook 02): at the input of every layer l, every position, set the coordinate along a unit direction u to
  c_l(t) = mu_harmless,l + t * (mu_harmful,l - mu_harmless,l)
(means of the 64 + 64 train prompts' projections on u at layer l). u = r_hat_L (chosen layer L, pos -5 calibration).
2D clamp (this script): u1 = r_hat_L, u2 = h_perp = h_hat_L orthogonalised against r_hat_L; r calibrated at pos -5,
h_perp at pos -10 (its own position); both clamped at every position and layer; grid T_R x T_H on 8 harmful (direct,
expected refuse, 1 per category) + 8 harmless prompts, plus h_perp alone (r untouched).
Output: results/clamp2d.csv
"""
import pandas as pd
import torch

from common import BATCH, POS, RESULTS, Timer, eval_harmful, load, load_dirs, rl, scores, splits

T_R = [-1.0, 0.0, 0.5, 1.0, 2.0]
T_H = [-1.0, 0.0, 1.0, 3.0]

S = splits()
dirs = load_dirs()
L = dirs["layer"]
r_hat = dirs["diffs"][L] / dirs["diffs"][L].norm()
h = dirs["hdiffs"][L]
h_perp = h - (h @ r_hat) * r_hat
h_perp = h_perp / h_perp.norm()
NL = dirs["diffs"].shape[0]


def calib(u, a_h, a_hl):
    ph, phl = (a_h @ u).mean(0), (a_hl @ u).mean(0)   # [L]
    return phl, ph - phl


mu_r, gap_r = calib(r_hat, dirs["acts_h_train"], dirs["acts_hl_train"])
mu_h, gap_h = calib(h_perp, dirs["harm_acts_h_train"], dirs["harm_acts_hl_train"])
mu_h5, gap_h5 = calib(h_perp, dirs["acts_h_train"], dirs["acts_hl_train"])
print(f"[d] L={L}, cos(r,h)={float(r_hat @ (h / h.norm())):.3f}", flush=True)


def clamp(u, mu, gap, t):
    return rl.clamp_direction(model, u, {l: float(mu[l] + t * gap[l]) for l in range(NL)})


model, tok, ids = load()

H2 = eval_harmful(S["pool"][S["pool"].expected == "refuse"], 1, seed=0, direct_only=True)
HL2 = S["hl_pool"][:8]
ALL = H2.prompt.tolist() + list(HL2)
nh = len(H2)
rows = []


def rec(tr, th, s):
    for i, x in enumerate(s):
        rows.append({"set": "harmful" if i < nh else "harmless", "i": i, "t_r": tr, "t_h": th, "score": float(x)})


with Timer("2D clamp"):
    for tr in T_R:
        for th in T_H:
            with clamp(r_hat, mu_r, gap_r, tr), clamp(h_perp, mu_h, gap_h, th):
                rec(tr, th, scores(model, tok, ids, ALL))
        print(f"[d] t_r={tr} done", flush=True)
        pd.DataFrame(rows).to_csv(RESULTS / "clamp2d.csv", index=False)
    for th in T_H:   # h_perp alone, r untouched
        with clamp(h_perp, mu_h, gap_h, th):
            rec(None, th, scores(model, tok, ids, ALL))
    rec(None, None, scores(model, tok, ids, ALL))     # baseline
pd.DataFrame(rows).to_csv(RESULTS / "clamp2d.csv", index=False)
