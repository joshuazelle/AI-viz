"""Copy the results of a Colab run (VS Code + Colab extension) from the saved notebook into results/.

    uv run python phase2_ai/kacper/fetch_colab_results.py [notebook]

The cell after the export in colab_bundle/01_refusal_direction_colab.ipynb packs results/<model>/ (numbers only) into its
output; save the notebook in VS Code first, then run this.
"""

import base64
import io
import json
import sys
import tarfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
MIME = "application/x-aiviz-results+json"


def main() -> None:
    nb_path = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "colab_bundle" / "01_refusal_direction_colab.ipynb"
    nb = json.loads(nb_path.read_text(encoding="utf-8"))
    packed = [o["data"][MIME] for c in nb["cells"] for o in c.get("outputs", []) if MIME in o.get("data", {})]
    if not packed:
        sys.exit(f"no packed results in {nb_path}: run the notebook to the end on Colab and save it")
    res = packed[-1]
    dest = HERE / res["results_dir"]  # results/ or results_smoke/
    with tarfile.open(fileobj=io.BytesIO(base64.b64decode(res["tar_gz_b64"])), mode="r:gz") as tar:
        names = tar.getnames()
        tar.extractall(dest, filter="data")
    print(f"-> {dest}: {', '.join(sorted(names))}")


if __name__ == "__main__":
    main()
