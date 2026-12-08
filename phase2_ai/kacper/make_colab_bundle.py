"""Build the folder to upload to Google Drive for running the notebooks on a Colab GPU.

    uv run python phase2_ai/kacper/make_colab_bundle.py

Writes phase2_ai/kacper/colab_bundle/ (git-ignored):
    refusal_lib.py, *.ipynb                  code, copied as they are now
    data/harmful_prompts.jsonl               phase-1 prompts + metadata, model responses dropped
    data/alpaca_data.json                    harmless prompts

Upload the folder so it ends up at MyDrive/AIVIZ/kacper/ (or set AIVIZ_DIR in the notebook's first cell).
The prompts file contains harmful text: it stays in your own Drive and must not be shared or committed.
"""

import json
import shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
OUT = HERE / "colab_bundle"
PHASE1 = REPO / "notebooks" / "WARNING_harmful_outputs" / "baseline_completions.jsonl"
ALPACA = HERE / "data" / "alpaca_data.json"


def main() -> None:
    (OUT / "data").mkdir(parents=True, exist_ok=True)

    code = [HERE / "refusal_lib.py", *sorted(HERE.glob("*.ipynb"))]
    for f in code:
        shutil.copy2(f, OUT / f.name)

    if PHASE1.exists():
        n = 0
        with PHASE1.open(encoding="utf-8") as src, (OUT / "data" / "harmful_prompts.jsonl").open("w", encoding="utf-8") as dst:
            for line in src:
                if line.strip():
                    row = json.loads(line)
                    row.pop("response", None)
                    dst.write(json.dumps(row, ensure_ascii=False) + "\n")
                    n += 1
        print(f"harmful prompts: {n} (responses dropped)")
    else:
        print("phase-1 prompts not found: the notebook will fall back to downloading AdvBench on Colab")

    if ALPACA.exists():
        shutil.copy2(ALPACA, OUT / "data" / ALPACA.name)
    else:
        print("Alpaca not found locally: the notebook will download it on Colab")

    print(f"code: {', '.join(f.name for f in code)}")
    print(f"-> {OUT}  (upload to MyDrive/AIVIZ/kacper/)")


if __name__ == "__main__":
    main()
