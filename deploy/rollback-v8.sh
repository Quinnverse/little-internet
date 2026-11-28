#!/usr/bin/env bash
# Stops the V8 preview. If a previous V8 image was recorded, starts that one instead. The data volume is kept.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -s deploy/.previous-image-v8 ]; then
  PREV="$(cat deploy/.previous-image-v8)"
  TAG="${PREV##*:}" docker compose -f deploy/compose.v8.yaml up -d --no-build
  echo "back on $PREV"
else
  docker compose -f deploy/compose.v8.yaml down
  echo "V8 preview stopped; the volume li-v8-data was kept (remove it yourself with: docker volume rm li-v8-data)"
fi
