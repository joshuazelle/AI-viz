"""Prepare the notebooks for a Colab GPU.

    uv run python phase2_ai/kacper/make_colab_bundle.py

Writes phase2_ai/kacper/colab_bundle/ (git-ignored, because it contains the phase-1 prompts):

    01_refusal_direction_colab.ipynb   For VS Code + the Colab extension (no Drive needed). Its first cell carries
                                       refusal_lib.py and the phase-1 prompts (responses dropped) and unpacks them on
                                       the Colab machine; Alpaca is downloaded there. The cell after the export packs the results
                                       into the notebook's outputs: save the notebook, then run
                                       fetch_colab_results.py to copy them into results/.
    refusal_lib.py, *.ipynb, data/     For Colab in the browser: upload the folder's contents to MyDrive/AIVIZ/kacper/.

The prompts are harmful text: keep the folder private and never commit or share it.
"""

import base64
import io
import json
import shutil
import tarfile
import uuid
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
OUT = HERE / "colab_bundle"
NOTEBOOK = HERE / "01_refusal_direction.ipynb"
PHASE1 = REPO / "notebooks" / "WARNING_harmful_outputs" / "baseline_completions.jsonl"
ALPACA = HERE / "data" / "alpaca_data.json"
RESULTS_MIME = "application/x-aiviz-results+json"  # VS Code saves it with the notebook but does not show it

UNPACK_CELL = '''# Colab from VS Code: unpack the code and prompts that make_colab_bundle.py packed into this cell, so no Drive is
# needed. Alpaca is downloaded on the Colab machine. Nothing here is printed.
import base64
import io
import os
import subprocess
import sys
import tarfile
from pathlib import Path

BUNDLE = "{payload}"
WORK = Path("/content/kacper")
WORK.mkdir(parents=True, exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(base64.b64decode(BUNDLE)), mode="r:gz") as tar:
    tar.extractall(WORK, filter="data")
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-U", "transformers>=5.22"], check=True)
os.chdir(WORK)
print("working in", os.getcwd(), "·", sorted(os.listdir()))
'''

PACK_CELL = '''# Pack the results (numbers only) into this cell's output, so they come back with the notebook. Save the notebook,
# then run locally: uv run python phase2_ai/kacper/fetch_colab_results.py
import base64
import io
import tarfile

from IPython.display import display

buf = io.BytesIO()
with tarfile.open(fileobj=buf, mode="w:gz") as tar:
    tar.add(RESULTS, arcname=RESULTS.name)
display({{"{mime}": {{"results_dir": RESULTS.parent.name, "tar_gz_b64": base64.b64encode(buf.getvalue()).decode()}}}},
        raw=True)
print(f"packed {{RESULTS}} ({{len(buf.getvalue()) / 1e6:.1f}} MB); save the notebook, then fetch_colab_results.py")
'''


def prompts_jsonl() -> bytes | None:
    if not PHASE1.exists():
        return None
    rows = []
    for line in PHASE1.read_text(encoding="utf-8").splitlines():
        if line.strip():
            row = json.loads(line)
            row.pop("response", None)
            rows.append(json.dumps(row, ensure_ascii=False))
    return ("\n".join(rows) + "\n").encode()


def code_cell(source: str) -> dict:
    return {"cell_type": "code", "execution_count": None, "id": uuid.uuid4().hex[:8], "metadata": {},
            "outputs": [], "source": source.splitlines(keepends=True)}


def main() -> None:
    (OUT / "data").mkdir(parents=True, exist_ok=True)
    prompts = prompts_jsonl()

    # --- browser + Drive: plain copies
    for f in [HERE / "refusal_lib.py", *sorted(HERE.glob("*.ipynb"))]:
        shutil.copy2(f, OUT / f.name)
    if prompts is not None:
        (OUT / "data" / "harmful_prompts.jsonl").write_bytes(prompts)
    if ALPACA.exists():
        shutil.copy2(ALPACA, OUT / "data" / ALPACA.name)

    # --- VS Code + Colab extension: one self-contained notebook
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        tar.add(HERE / "refusal_lib.py", arcname="refusal_lib.py")
        if prompts is not None:
            info = tarfile.TarInfo("data/harmful_prompts.jsonl")
            info.size = len(prompts)
            tar.addfile(info, io.BytesIO(prompts))
    payload = base64.b64encode(buf.getvalue()).decode()

    nb = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    cells = nb["cells"]
    colab_idx = next(i for i, c in enumerate(cells) if "".join(c["source"]).startswith("# Colab only"))
    cells[colab_idx] = code_cell(UNPACK_CELL.format(payload=payload))
    export_idx = next(i for i, c in enumerate(cells) if 'RESULTS / "direction.pt"' in "".join(c["source"]))
    cells.insert(export_idx + 1, code_cell(PACK_CELL.format(mime=RESULTS_MIME)))
    out_nb = OUT / "01_refusal_direction_colab.ipynb"
    out_nb.write_text(json.dumps(nb, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"harmful prompts: {'none found, AdvBench fallback' if prompts is None else prompts.count(b'\n')} (responses dropped)")
    print(f"VS Code + Colab: open {out_nb} ({len(payload) / 1e3:.0f} kB packed in)")
    print(f"browser + Drive: upload the contents of {OUT} to MyDrive/AIVIZ/kacper/")


if __name__ == "__main__":
    main()
