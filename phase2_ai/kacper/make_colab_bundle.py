"""Build the folder to upload to Google Drive for running the notebooks on a Colab GPU.

    uv run python phase2_ai/kacper/make_colab_bundle.py

Writes phase2_ai/kacper/colab_bundle/ (git-ignored, because it contains the phase-1 prompts):
    refusal_lib.py                  the helpers the notebooks import
    data/harmful_prompts.jsonl      phase-1 prompts + metadata, model responses dropped
    data/alpaca_data.json           harmless prompts

Upload the contents to MyDrive/AIVIZ/kacper/. The notebooks stay in the repository: open them in VS Code with a
Colab kernel; their first code cell mounts Drive and works in that folder. Re-upload refusal_lib.py after changes.
The prompts are harmful text: keep the folder private and never commit or share it.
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
    shutil.copy2(HERE / "refusal_lib.py", OUT / "refusal_lib.py")

    if PHASE1.exists():
        rows = []
        for line in PHASE1.read_text(encoding="utf-8").splitlines():
            if line.strip():
                row = json.loads(line)
                row.pop("response", None)
                rows.append(json.dumps(row, ensure_ascii=False))
        (OUT / "data" / "harmful_prompts.jsonl").write_text("\n".join(rows) + "\n", encoding="utf-8")
        print(f"harmful prompts: {len(rows)} (responses dropped)")
    else:
        print("phase-1 prompts not found: the notebooks fall back to downloading AdvBench on Colab")

    if ALPACA.exists():
        shutil.copy2(ALPACA, OUT / "data" / ALPACA.name)
    else:
        print("Alpaca not found locally: the notebooks download it on Colab")

    print(f"-> {OUT}  (upload the contents to MyDrive/AIVIZ/kacper/)")


if __name__ == "__main__":
    main()
