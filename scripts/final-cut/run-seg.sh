#!/bin/bash
# Record one film segment against a local server, with restorable state.
#   scripts/final-cut/run-seg.sh <segment.mjs> [--from <label>] [--save <label>] [--seed]
# State = the browser profile (IndexedDB: the home) + the server data dir (published sites).
# `--from a` starts from the state saved as `a`; `--save b` stores the state after the run as `b`.
# Without --from the state is whatever the last run left. Needs: ffmpeg (FFMPEG), a built dist/.
set -euo pipefail
cd "$(dirname "$0")/../.."
SEG="$1"; shift
FROM=""; SAVE=""; SEED=0; FRESH=0
while [ $# -gt 0 ]; do case "$1" in --from) FROM="$2"; shift 2;; --save) SAVE="$2"; shift 2;; --seed) SEED=1; shift;; --fresh) FRESH=1; shift;; *) echo "unknown $1"; exit 2;; esac; done
WORK="${FILM_WORK:-$PWD/.film-work}"; export FILM_WORK="$WORK"
PORT="${PORT:-8787}"; DATA="$WORK/data"; mkdir -p "$WORK/state"
if [ "$FRESH" = 1 ]; then rm -rf "$WORK/profile" "$DATA"; mkdir -p "$DATA"; fi
if [ -n "$FROM" ]; then
  [ -d "$WORK/state/$FROM" ] || { echo "no saved state '$FROM'"; exit 1; }
  rm -rf "$WORK/profile" "$DATA"; cp -r "$WORK/state/$FROM/profile" "$WORK/profile"; cp -r "$WORK/state/$FROM/data" "$DATA"
elif [ ! -d "$DATA" ]; then mkdir -p "$DATA"; fi
PORT="$PORT" DATA_DIR="$DATA" APP_DIR=dist node server/index.ts > "$WORK/server.log" 2>&1 &
SP=$!; trap 'kill $SP 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -sf "http://127.0.0.1:$PORT/healthz" >/dev/null && break; sleep 0.25; done
if [ "$SEED" = 1 ]; then SERVER="http://127.0.0.1:$PORT" KEYS="$WORK/demo-keys.json" node scripts/seed-demo.mjs | tail -1; fi
BASE="http://127.0.0.1:$PORT" node "$SEG"
if [ -n "$SAVE" ]; then
  kill $SP 2>/dev/null || true; wait $SP 2>/dev/null || true; sleep 0.5
  rm -rf "$WORK/state/$SAVE"; mkdir -p "$WORK/state/$SAVE"; cp -r "$WORK/profile" "$WORK/state/$SAVE/profile"; cp -r "$DATA" "$WORK/state/$SAVE/data"
  echo "saved state '$SAVE'"
fi
