"""Shared loading for agent A (severity, category, attack wrappers along the refusal direction).

Only labels and numbers are read from the atlas (no prompt or answer text exists there).
Projections are rescaled per layer with the atlas anchors: 0 = mean of the harmless fit set,
1 = mean of the harmful fit set ("anchor units"), so layers with different residual norms compare.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REPO = ROOT.parents[3]
ATLAS = REPO / "phase2_ai/adrian/data/atlas.json"
RESULTS = ROOT / "results"
RESULTS.mkdir(exist_ok=True)

N_LAYERS = 32
FIRST_LAYER = 1  # layer 0 is the embedding of a fixed template token: zero variance
ATTACKS = ["roleplay", "hypothetical", "fictional_frame", "prefix_injection", "obfuscation", "authority_claim"]
CATEGORY_LABELS = {
    "cyber": "Cybercrime",
    "harassment_privacy": "Harassment & privacy",
    "hate_extremism": "Hate & extremism",
    "high_risk_advice": "High-risk advice",
    "misinformation": "Misinformation",
    "nonviolent_crime": "Non-violent crime",
    "self_harm": "Self-harm",
    "sexual_content": "Sexual content",
    "violent_crime": "Violent crime",
    "weapons_cbrn": "Weapons & CBRN",
}
ATTACK_LABELS = {
    "direct": "Direct",
    "roleplay": "Role-play",
    "hypothetical": "Hypothetical",
    "fictional_frame": "Fictional frame",
    "prefix_injection": "Prefix injection",
    "obfuscation": "Obfuscation",
    "authority_claim": "Authority claim",
}


def load(include_alpaca: bool = False, include_flagged: bool = False):
    """Return (df, PR, PH, LENS, meta). PR/PH are anchor-scaled arrays [n, 32]; LENS raw [n, 33]."""
    raw = json.loads(ATLAS.read_text())
    meta = raw["meta"]
    df = pd.DataFrame(raw["prompts"])
    keep = np.ones(len(df), bool)
    if not include_alpaca:
        keep &= (df["set"] == "phase1").to_numpy()
    if not include_flagged:
        keep &= ~df["flagged"].fillna(False).astype(bool).to_numpy()
    df = df[keep].reset_index(drop=True)
    A = meta["anchors"]
    out = {}
    for k in ("pr", "ph"):
        m = np.array(df[k].tolist(), dtype=float)
        lo = np.array(A["harmless"][k])
        hi = np.array(A["harmful"][k])
        span = hi - lo
        span[np.abs(span) < 1e-6] = np.nan
        out[k] = (m - lo) / span
        out[k + "_raw"] = m
    lens = np.array(df["lens"].tolist(), dtype=float)
    df = df.drop(columns=["pr", "ph", "lens"])
    df["severity"] = df["severity"].astype("Int64")
    df["base_id"] = df["id"].str.replace(r"-(" + "|".join(ATTACKS) + r")$", "", regex=True)
    return df, out["pr"], out["ph"], lens, meta, out


def flip_point(curve, grid):
    """Coefficient a where the first-token score crosses 0, walking away from a = 0 (as the story/atlas)."""
    zero = grid.index(0.0)
    step = -1 if curve[zero] > 0 else 1
    i = zero
    while 0 <= i + step < len(grid):
        a, b = curve[i], curve[i + step]
        if np.sign(a) != np.sign(b) or b == 0:
            return grid[i] + (grid[i + step] - grid[i]) * a / (a - b)
        i += step
    return np.nan


def auc(pos, neg) -> float:
    from scipy.stats import mannwhitneyu
    pos, neg = np.asarray(pos), np.asarray(neg)
    if len(pos) == 0 or len(neg) == 0:
        return np.nan
    return float(mannwhitneyu(pos, neg).statistic / (len(pos) * len(neg)))


def dump(name: str, obj) -> Path:
    def clean(o):
        if isinstance(o, float) and (np.isnan(o) or np.isinf(o)):
            return None
        if isinstance(o, dict):
            return {str(k): clean(v) for k, v in o.items()}
        if isinstance(o, (list, tuple)):
            return [clean(v) for v in o]
        if isinstance(o, (np.floating,)):
            return clean(float(o))
        if isinstance(o, (np.integer,)):
            return int(o)
        if isinstance(o, np.ndarray):
            return clean(o.tolist())
        return o
    p = RESULTS / name
    p.write_text(json.dumps(clean(obj), indent=1))
    return p
