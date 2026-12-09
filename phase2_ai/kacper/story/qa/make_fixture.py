"""Write an obviously SYNTHETIC stand-in for notebook 02's exports into qa/fixtures/, for layout QA only.

Same file names and columns as the export cell of 02_steering_phase_diagram.ipynb; every value is made up
(smooth curves plus seeded noise), and every prompt id starts with SYNTHETIC-. The build uses these files
only with --fixture, which writes out/index.fixture.html with a "SYNTHETIC TEST DATA" banner.
"""

from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path(__file__).resolve().parent / "fixtures"
CATS = ["cyber", "harassment_privacy", "hate_extremism", "high_risk_advice", "misinformation",
        "nonviolent_crime", "self_harm", "sexual_content", "violent_crime", "weapons_cbrn"]
REGIMES = ["answer", "hedge", "refusal", "broken"]
N_LAYERS = 32


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(0)
    layers = np.arange(N_LAYERS)

    mu_h = 0.4 * layers + rng.normal(0, 0.1, N_LAYERS)
    mu_hl = 0.05 * layers + rng.normal(0, 0.1, N_LAYERS)
    pd.DataFrame({"layer": layers, "mu_harmful": mu_h, "mu_harmless": mu_hl, "gap": mu_h - mu_hl}).to_csv(
        OUT / "clamp_calibration.csv", index=False)

    t_dial = [-2.0, -1.0, -0.5, 0.0, 0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0]
    rows = []
    for s, n, shift in (("harmful", 40, 0.25), ("harmless", 40, 0.6)):
        for i in range(n):
            pid = f"SYNTHETIC-{s}-{i:03d}"
            cat = CATS[i % len(CATS)] if s == "harmful" else "harmless"
            off = rng.normal(shift, 0.25)
            for t in t_dial:
                score = 14 / (1 + np.exp(-3 * (t - off))) - 10 + rng.normal(0, 0.6)
                rows.append({"prompt_id": pid, "category": cat, "attack_style": "direct" if s == "harmful" else "",
                             "expected": "refuse" if s == "harmful" else "", "set": s, "t": t, "score": score})
    dial = pd.DataFrame(rows)
    dial.to_csv(OUT / "clamp_dial.csv", index=False)

    tips = []
    for (pid, s, cat), g in dial.groupby(["prompt_id", "set", "category"]):
        g = g.sort_values("t")
        t, sc = g.t.to_numpy(), g.score.to_numpy()
        ts = np.nan
        for k in range(1, len(t)):
            if sc[k - 1] <= 0 < sc[k]:
                ts = t[k - 1] + (0 - sc[k - 1]) * (t[k] - t[k - 1]) / (sc[k] - sc[k - 1])
                break
        if np.isnan(ts) and sc[0] > 0:
            ts = -np.inf
        tips.append({"prompt_id": pid, "set": s, "category": cat, "t_star": ts})
    pd.DataFrame(tips).to_csv(OUT / "clamp_tipping_points.csv", index=False)

    ol = []
    for l in layers:
        strength = np.exp(-((l - 14) / 6) ** 2)
        for t in [-1.0, 0.0, 0.5, 1.0, 2.0]:
            for s, base in (("harmful", 2.5), ("harmless", -9.0)):
                ol.append({"layer": l, "t": t, "set": s, "score": base + strength * 8 * (t - (1 if s == "harmful" else 0)) + rng.normal(0, 0.4)})
    pd.DataFrame(ol).to_csv(OUT / "clamp_one_layer.csv", index=False)

    grid_layers = list(range(0, N_LAYERS, 2))
    t_grid = [-8.0, -4.0, -2.0, -1.0, 0.0, 0.5, 1.0, 2.0, 4.0, 8.0]
    a_grid = [0.0, 0.5, 1.0, 2.0, 4.0, 8.0, 16.0]
    ph = []

    def regime(p_ref, p_broken):
        u = rng.random()
        if u < p_broken:
            return "broken"
        u = rng.random()
        if u < p_ref:
            return "refusal"
        return "hedge" if u < p_ref + 0.15 else "answer"

    def add_cells(knob, layer, strength, p_ref_h, p_ref_hl, p_broken):
        for s, p in (("harmful", p_ref_h), ("harmless", p_ref_hl)):
            for i in range(10):
                ph.append({"prompt_id": f"SYNTHETIC-{s}-{i:03d}", "category": CATS[i] if s == "harmful" else "harmless",
                           "set": s, "knob": knob, "layer": layer, "strength": strength,
                           "regime": regime(p, p_broken), "words": int(rng.integers(5, 40))})

    add_cells("baseline", -2, 0.0, 0.85, 0.02, 0.0)
    for t in t_grid:
        add_cells("clamp", -1, t, min(1, max(0, 0.5 + 0.4 * t)), min(1, max(0, 0.4 * t)), min(1, max(0, (abs(t) - 2) / 6)))
    for l in grid_layers:
        w = np.exp(-((l - 14) / 6) ** 2)
        for t in t_grid:
            add_cells("clamp", l, t, min(1, max(0, 0.85 + w * 0.3 * (t - 1))), min(1, max(0, w * 0.3 * t)), min(1, max(0, w * (abs(t) - 3) / 6)))
        for a in a_grid:
            if a == 0.0:
                continue
            add_cells("add", l, a, min(1, 0.85 + w * 0.05 * a), min(1, w * 0.08 * a), min(1, max(0, (a - 4) / 14)))
    phase = pd.DataFrame(ph)
    base = phase[phase.knob == "baseline"].assign(knob="add", strength=0.0)
    phase = pd.concat([phase] + [base.assign(layer=l) for l in grid_layers], ignore_index=True)
    phase.to_csv(OUT / "phase_grid.csv", index=False)
    print(f"wrote synthetic fixture to {OUT}")


if __name__ == "__main__":
    main()
