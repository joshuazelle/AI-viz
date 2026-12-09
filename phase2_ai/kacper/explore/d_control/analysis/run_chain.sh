#!/usr/bin/env bash
# Run agent D's model jobs one after another, each under the shared model lock (01_directions.py is started first).
set -u
cd "$(dirname "$0")"
LOCK=/tmp/claude-1000/-home-kacperzaleski-Documents-UNI-2026WS-AIVIZ-AI-viz/3b1b410a-5a25-4d8d-8c6d-94be13e1edcc/scratchpad/model.lock
PY=/home/kacperzaleski/Documents/UNI/2026WS/AIVIZ/AI-viz/.venv/bin/python
until [ -f ../../_cache/d_control_dirs.pt ]; do sleep 10; done
for s in ${SCRIPTS:-02_specificity 03_landscape 04_clamp 04b_clamp2d 05_regimes}; do
  echo "[chain] start $s $(date +%T)"
  flock "$LOCK" "$PY" "$s.py" > "../results/log_$s.txt" 2>&1 && echo "[chain] done $s $(date +%T)" || echo "[chain] FAILED $s $(date +%T)"
done
echo "[chain] ALL_DONE"
