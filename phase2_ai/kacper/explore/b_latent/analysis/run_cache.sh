#!/usr/bin/env bash
# Build the shared 2B cache in groups of chunks; each group holds the model lock once (<= ~20 min), then the
# cache is re-merged so others can use the rows already done.
set -u
REPO=/home/kacperzaleski/Documents/UNI/2026WS/AIVIZ/AI-viz
LOCK=/tmp/claude-1000/-home-kacperzaleski-Documents-UNI-2026WS-AIVIZ-AI-viz/3b1b410a-5a25-4d8d-8c6d-94be13e1edcc/scratchpad/model.lock
PY=.venv/bin/python
SCRIPT=phase2_ai/kacper/explore/b_latent/analysis/build_cache.py
SHARDS=phase2_ai/kacper/explore/_cache/qwen2b_shards
cd "$REPO"
ls $SHARDS/chunk*.pt >/dev/null 2>&1 && $PY $SCRIPT --merge 2>&1 | grep -v Warning
GROUPS_=("0" "2 3" "4 5" "6 1")  # Phase I first, then XSTest and the second Alpaca chunk
for group in "${GROUPS_[@]}"; do
  todo=""
  for k in $group; do [ -f "$SHARDS/chunk$k.pt" ] || todo="$todo $k"; done
  [ -z "$todo" ] && { echo "chunks $group exist, skip"; continue; }
  flock "$LOCK" bash -c "for k in $todo; do $PY $SCRIPT --chunk \$k 2>&1 | grep --line-buffered -v 'Loading weights\|falling back'; done"
  $PY $SCRIPT --merge 2>&1 | grep -v Warning
done
echo ALL_CHUNKS_DONE
