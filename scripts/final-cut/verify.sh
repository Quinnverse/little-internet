#!/bin/bash
# Real-time verification of the whole submission flow against a fresh local server. See verify-flow.mjs.
#   npm run build && scripts/final-cut/verify.sh        (HEADED=1 to watch it on a machine with a display)
set -euo pipefail
cd "$(dirname "$0")/../.."
PORT="${PORT:-8787}"; WORK="${FILM_WORK:-$PWD/.film-work}"; DATA="$WORK/verify-data"
rm -rf "$DATA"; mkdir -p "$DATA"
PORT="$PORT" DATA_DIR="$DATA" APP_DIR=dist node server/index.ts > "$WORK/verify-server.log" 2>&1 &
SP=$!; trap 'kill $SP 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -sf "http://127.0.0.1:$PORT/healthz" >/dev/null && break; sleep 0.25; done
SERVER="http://127.0.0.1:$PORT" KEYS="$WORK/verify-demo-keys.json" node scripts/seed-demo.mjs | tail -1
BASE="http://127.0.0.1:$PORT" node scripts/final-cut/verify-flow.mjs
