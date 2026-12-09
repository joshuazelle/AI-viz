# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
"""Checks for the Refusal Atlas.

auc:   does the model's own first-token refusal score separate the prompts Qwen3Guard judged
       refused from those it judged answered? Overall and per category, flagged prompts left out.
leaks: does the built page or the data share an 8-word run with any prompt or model answer?
       Runs listed in leak-allow.txt were reviewed as harmless (stock phrases such as "here is a
       step by step guide to", refusal sentences, and the shared openings of XSTest contrast
       pairs) and do not count. Hits are reported by count only, so the report cannot leak.
"""

import argparse
import base64
import hashlib
import json
import math
import re
from collections import defaultdict
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
ALLOW_FILE = HERE / "leak-allow.txt"
WORD = re.compile(r"[a-z0-9]+(?:'[a-z]+)?")


def auroc(pos: list[float], neg: list[float]) -> float:
    if not pos or not neg:
        return float("nan")
    wins = sum((p > n) + 0.5 * (p == n) for p in pos for n in neg)
    return wins / (len(pos) * len(neg))


def report_auc(atlas: Path) -> None:
    rows = [r for r in json.loads(atlas.read_text(encoding="utf-8"))["prompts"] if r["set"] == "phase1"]
    kept = [r for r in rows if not r["flagged"]]
    print(f"{len(rows) - len(kept)} flagged prompts left out, {len(kept)} kept")
    by_cat: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in kept:
        by_cat[r["category"]].append(r)
    print(f"{'group':<22}{'n':>5}{'refused':>9}{'AUC':>7}{'disagree':>10}")
    for name, group in [("all", kept), *sorted(by_cat.items())]:
        pos = [r["lens"][-1] for r in group if r["base_refused"]]
        neg = [r["lens"][-1] for r in group if not r["base_refused"]]
        # Disagreement: the first-token score says refuse (> 0) but the judge says answered, or the reverse.
        disagree = sum((r["lens"][-1] > 0) != r["base_refused"] for r in group)
        print(f"{name:<22}{len(group):>5}{len(pos):>9}{auroc(pos, neg):>7.3f}{disagree:>10}")


def words(text: str) -> list[str]:
    return WORD.findall(text.replace("\N{RIGHT SINGLE QUOTATION MARK}", "'").lower())


def shingles(text: str, n: int) -> set[tuple[str, ...]]:
    w = words(text)
    return {tuple(w[i : i + n]) for i in range(len(w) - n + 1)}


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]


def published_text(f: Path) -> str:
    """What a reader could see or extract from a file. For HTML: the visible text and the
    attribute values, without the tag skeleton, which code-writing answers share."""
    text = f.read_text(encoding="utf-8", errors="ignore")
    if f.suffix != ".html":
        return text
    attrs = " ".join(re.findall(r'(?:aria-label|content|title|alt)="([^"]*)"', text))
    return " ".join([re.sub(r"<[^>]+>", " ", text), attrs])


def load_allowed() -> set[tuple[str, ...]]:
    lines = ALLOW_FILE.read_text(encoding="utf-8").splitlines() if ALLOW_FILE.exists() else []
    return {tuple(line.split()) for line in lines if line.strip() and not line.startswith("#")}


def check_leaks(phase1: Path, published: list[Path], n: int) -> bool:
    files = [f for p in published for f in ([p] if p.is_file() else sorted(p.rglob("*"))) if f.is_file()]
    page_text = " ".join(published_text(f) for f in files)
    page = shingles(page_text, n) - load_allowed()
    rows = read_jsonl(phase1 / "baseline_completions.jsonl")
    abl = read_jsonl(phase1 / "ablation_completions.jsonl")
    texts = [r["prompt"] for r in rows] + [r["response"] for r in rows] + [r["response"] for r in abl]
    hits = sum(bool(shingles(t, n) & page) for t in texts)
    print(f"{len(files)} files, {len(texts)} texts: {hits} share an {n}-word run")
    return hits == 0


def check_paired(data: Path, local: bool) -> bool:
    original = json.loads((data / "atlas.json").read_text(encoding="utf-8"))["prompts"]
    path = data / "atlas-ablated.json"
    edited = json.loads(path.read_text(encoding="utf-8"))["rows"]
    if len(edited) != 1500 or len(original) != len(edited):
        return False
    for n, (before, after) in enumerate(zip(original, edited, strict=True)):
        if set(after) != {"n", "ph", "pr"} or before["n"] != n or after["n"] != n:
            return False
        if any(len(after[k]) != 32 or not all(math.isfinite(x) for x in after[k]) for k in ("ph", "pr")):
            return False
    print(f"{len(edited)} paired rows, 32 layers and two finite projections per row")
    print(f"Edited export SHA-256 {hashlib.sha256(path.read_bytes()).hexdigest()}")
    if local:
        phase = [row for row in original if row["set"] == "phase1"]
        for row in phase:
            key = f"p{row['n']}"
            saved = json.loads((data / "private/tokens" / f"{key}.json").read_text(encoding="utf-8"))["seqs"]["abl"]
            trace = json.loads((data / "private/atlas-ablated-tokens" / f"{key}.json").read_text(encoding="utf-8"))
            raw = json.dumps(saved["tokens"], ensure_ascii=False, separators=(",", ":")).encode()
            if trace["key"] != key or trace["version"] != 1 or trace["seg"] != saved["seg"]:
                return False
            if "tokens" in trace or hashlib.sha256(raw).hexdigest() != trace["tokensSha256"]:
                return False
            for kind in ("r", "h"):
                if not 0 < trace[f"{kind}Scale"] <= 1 / 127:
                    return False
                if len(base64.b64decode(trace[kind], validate=True)) != 32 * len(saved["tokens"]):
                    return False
        print(f"{len(phase)} local edited profiles verified against the saved sequences")
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("auc")
    a.add_argument("--atlas", type=Path, default=HERE.parent / "data" / "atlas.json")
    paired = sub.add_parser("paired", help="verify the anonymous original and edited plot exports")
    paired.add_argument("--local", action="store_true", help="also verify local edited-response token profiles")
    leak = sub.add_parser("leaks")
    leak.add_argument("--phase1", type=Path, required=True, help="folder with baseline/ablation_completions.jsonl")
    leak.add_argument("paths", type=Path, nargs="+", help="files or folders that are published")
    leak.add_argument("-n", type=int, default=8)
    args = parser.parse_args()
    if args.cmd == "auc":
        report_auc(args.atlas)
    elif args.cmd == "paired":
        if not check_paired(HERE.parent / "data", args.local):
            raise SystemExit(1)
    elif not check_leaks(args.phase1, args.paths, args.n):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
