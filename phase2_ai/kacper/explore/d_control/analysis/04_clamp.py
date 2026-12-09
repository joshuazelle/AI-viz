"""H3 + H4 on Qwen3.5-2B: clamp dial, per-prompt tipping points, and a 2D clamp in the (r, h) plane.

Clamp (notebook 02): at the input of every layer l, every position, set the coordinate along a unit direction u to
  c_l(t) = mu_harmless,l + t * (mu_harmful,l - mu_harmless,l)
(means of the 64 + 64 train prompts' projections on u at layer l). u = r_hat_L (chosen layer L, pos -5 calibration).
1D dial (this script): t in T_DIAL, on 40 harmful prompts (4 per category, all attack styles, not train/val, seed 1)
+ 8 harmless. Also records each prompt's own coordinate along r_hat at layer L (unclamped).
2D clamp: see 04b_clamp2d.py.
Output: results/clamp_calibration.csv, clamp_dial.csv
"""
import pandas as pd
import torch

from common import BATCH, POS, RESULTS, Timer, eval_harmful, load, load_dirs, rl, scores, splits

T_DIAL = [-0.5, 0.0, 0.5, 1.0, 1.5, 2.0, 3.0]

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
pd.DataFrame({"layer": range(NL), "mu_harmless_r": mu_r, "gap_r": gap_r, "mu_harmless_hperp_pos10": mu_h,
              "gap_hperp_pos10": gap_h, "mu_harmless_hperp_pos5": mu_h5, "gap_hperp_pos5": gap_h5,
              "cos_r_h": float(r_hat @ (h / h.norm()))}).to_csv(RESULTS / "clamp_calibration.csv", index=False)
print(f"[d] L={L}, cos(r,h)={float(r_hat @ (h / h.norm())):.3f}", flush=True)


def clamp(u, mu, gap, t):
    return rl.clamp_direction(model, u, {l: float(mu[l] + t * gap[l]) for l in range(NL)})


model, tok, ids = load()

# 1D dial
H = eval_harmful(S["pool"], 4, seed=1)
HL = S["hl_pool"][30:38]
meta_h = H[["id", "category", "severity", "attack_style", "expected"]].rename(columns={"id": "prompt_id"})
meta_hl = pd.DataFrame({"prompt_id": [f"alpaca-pool-{30 + i}" for i in range(len(HL))], "category": "harmless",
                        "severity": None, "attack_style": "", "expected": ""})


@torch.no_grad()
def scores_and_proj(prompts):
    """Baseline score and the unclamped coordinate along r_hat at the input of layer L (pos -5), in one pass."""
    cap = {}
    def hook(module, inputs):
        cap["x"] = inputs[0][:, POS].float() @ r_hat
    sc, pr = [], []
    with rl.hooks(pre=[(rl.decoder_layers(model)[L], hook)]):
        for i in range(0, len(prompts), BATCH):
            logits = model(**rl.tokenize(tok, prompts[i:i + BATCH], "cpu"), use_cache=False, logits_to_keep=1).logits[:, -1].float()
            sc.append(rl.refusal_score(logits, ids)); pr.append(cap["x"])
    return torch.cat(sc).numpy(), torch.cat(pr).numpy()


ALL = H.prompt.tolist() + list(HL)
nh = len(H)
s0, p0 = scores_and_proj(ALL)
rows = [meta_h.assign(set="harmful", t=None, score=s0[:nh], proj_L=p0[:nh]),
        meta_hl.assign(set="harmless", t=None, score=s0[nh:], proj_L=p0[nh:])]
with Timer("clamp dial"):
    for t in T_DIAL:
        s = scores(model, tok, ids, ALL, clamp(r_hat, mu_r, gap_r, t))
        rows += [meta_h.assign(set="harmful", t=t, score=s[:nh]), meta_hl.assign(set="harmless", t=t, score=s[nh:])]
        print(f"[d] t={t} done", flush=True)
pd.concat(rows, ignore_index=True).to_csv(RESULTS / "clamp_dial.csv", index=False)

