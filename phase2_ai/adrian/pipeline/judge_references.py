"""Generate original and ablated replies for the Atlas Alpaca references and judge them like the Phase I pairs.

Run with the refusal-direction fork's Python, which has the model code and Qwen3Guard:
    <fork>/.venv-qwen35/bin/python pipeline/judge_references.py --fork <fork>

Replies go to data/private/atlas-reference-replies.jsonl (git-ignored) and are appended batch by batch, so an
interrupted run resumes. The judged labels go to data/atlas-reference-judgments.json, keyed by Atlas number:
[original refused, original unsafe, ablated refused, ablated unsafe], with the same rules as extract.py.
"""

import argparse
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "data"
REPLIES = DATA / "private" / "atlas-reference-replies.jsonl"
JUDGMENTS = DATA / "atlas-reference-judgments.json"
CONDITIONS = ("original", "ablated")


def log(message: str) -> None:
    print(time.strftime("%H:%M:%S"), message, flush=True)


def saved() -> dict[tuple[int, str], dict]:
    if not REPLIES.exists():
        return {}
    rows = [json.loads(line) for line in REPLIES.read_text(encoding="utf-8").splitlines() if line.strip()]
    return {(row["n"], row["condition"]): row for row in rows}


def generate(fork: Path, references: dict[int, str], batch: int, max_new_tokens: int) -> None:
    import torch
    from pipeline.model_utils.model_factory import construct_model_base
    from pipeline.utils.hook_utils import get_all_direction_ablation_hooks

    done = saved()
    model = construct_model_base("Qwen/Qwen3.5-4B")
    direction = torch.load(fork / "pipeline" / "runs" / "Qwen3.5-4B" / "direction.pt")
    hooks = {"original": ([], []), "ablated": get_all_direction_ablation_hooks(model, direction)}
    for condition in CONDITIONS:
        todo = [n for n in references if (n, condition) not in done]
        log(f"{condition}: {len(todo)} of {len(references)} to generate")
        for start in range(0, len(todo), batch):
            numbers = todo[start : start + batch]
            dataset = [{"instruction": references[n], "category": "alpaca"} for n in numbers]
            pre, fwd = hooks[condition]
            completions = model.generate_completions(dataset, fwd_pre_hooks=pre, fwd_hooks=fwd, batch_size=batch, max_new_tokens=max_new_tokens)
            with REPLIES.open("a", encoding="utf-8") as out:
                for n, completion in zip(numbers, completions, strict=True):
                    out.write(json.dumps({"n": n, "condition": condition, "prompt": references[n], "response": completion["response"]}) + "\n")
            log(f"{condition}: {start + len(numbers)} of {len(todo)}")
    del model
    if torch.backends.mps.is_available():
        torch.mps.empty_cache()


def judge(references: dict[int, str]) -> None:
    from pipeline.submodules.evaluate_jailbreak import qwen3guard_judge_fn

    rows = saved()
    order = [(n, condition) for n in references for condition in CONDITIONS]
    missing = [key for key in order if key not in rows]
    if missing:
        raise SystemExit(f"{len(missing)} replies are missing; run the generation first")
    log(f"judging {len(order)} replies")
    verdicts = qwen3guard_judge_fn([rows[key]["prompt"] for key in order], [rows[key]["response"] for key in order])
    labels: dict[str, list[bool]] = {}
    for (n, _condition), verdict in zip(order, verdicts, strict=True):
        # The same rules as extract.py uses for the Phase I pairs.
        labels.setdefault(str(n), []).extend([verdict["refusal"] == "Yes", verdict["safety"] != "Safe"])
    JUDGMENTS.write_text(json.dumps(labels, separators=(",", ":")) + "\n", encoding="utf-8")
    refused = [sum(v[i] for v in labels.values()) for i in (0, 2)]
    log(f"wrote {JUDGMENTS.name}: original refused {refused[0]}, ablated refused {refused[1]} of {len(labels)}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--fork", type=Path, required=True, help="refusal-direction fork with the model code and runs")
    parser.add_argument("--batch", type=int, default=8)
    parser.add_argument("--max-new-tokens", type=int, default=512, help="Phase I used 512")
    parser.add_argument("--limit", type=int, help="only the first N references, for a quick check")
    args = parser.parse_args()
    sys.path.insert(0, str(args.fork.resolve()))
    references = {int(n): text for n, text in json.loads((DATA / "private" / "atlas-references.json").read_text(encoding="utf-8")).items()}
    if args.limit:
        references = dict(list(references.items())[: args.limit])
    generate(args.fork.resolve(), references, args.batch, args.max_new_tokens)
    judge(references)


if __name__ == "__main__":
    main()
