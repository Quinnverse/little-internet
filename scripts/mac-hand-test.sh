#!/bin/bash
# Real-hand test on a Mac (or any laptop with a webcam). Nothing here is simulated:
#   it builds the app, starts the real server, and opens Star Hill. You bring the hand.
# Usage:  ./scripts/mac-hand-test.sh          (then follow docs/final-cut/HAND_TEST.md)
set -euo pipefail
cd "$(dirname "$0")/.."

NODE_MAJOR=$(node --version | sed 's/v\([0-9]*\).*/\1/')
if [ "$NODE_MAJOR" -lt 22 ]; then echo "Node 22.18+ is required (found $(node --version))"; exit 1; fi

[ -d node_modules ] || npm install
npm run build

PORT="${PORT:-8799}"
DATA="${DATA_DIR:-$(mktemp -d)}"
echo "Data for this test lives in: $DATA (delete it afterwards)"
PORT="$PORT" DATA_DIR="$DATA" APP_DIR=dist node server/index.ts &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT
for _ in $(seq 1 40); do curl -sf "http://localhost:$PORT/healthz" >/dev/null && break; sleep 0.25; done

cat <<MSG

  Little Internet is running at  http://localhost:$PORT
  (localhost counts as a secure context, so the browser will offer the camera.)

  1. Enter a name, open the door, World > Star hill.
  2. Press "Paint with your hands" and allow the camera.
  3. The pill under the title must read "Input: camera hand · <number>". If it reads
     "Input: mouse" you are not testing the camera.
  4. Record your screen and your hand in the same shot, then follow docs/final-cut/HAND_TEST.md.

  Ctrl-C stops the server.
MSG
command -v open >/dev/null && open "http://localhost:$PORT" || true
wait $SERVER_PID
