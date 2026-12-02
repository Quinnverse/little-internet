#!/bin/bash
# Record every film segment in real time on a machine with a GPU (the owner's Mac). About 12 minutes.
#   scripts/final-cut/record-all.sh              all segments, then compose
#   scripts/final-cut/record-all.sh a-home       one segment (the state of the earlier ones is kept)
# Uses its own browser profile and data folder under .film-work/, on port 8799, so it never touches your own
# Little Internet data. Needs: node 22.18+, ffmpeg on PATH (brew install ffmpeg), `npx playwright install chromium`.
set -euo pipefail
cd "$(dirname "$0")/../.."
export FILM_MODE=realtime
export FILM_WORK="${FILM_WORK:-$PWD/.film-work}"
PORT="${PORT:-8799}"; DATA="$FILM_WORK/data"
ONLY="${1:-}"
command -v ffmpeg >/dev/null || { echo "ffmpeg is required (brew install ffmpeg)"; exit 1; }
[ -d node_modules ] || npm install
npm run build
if [ -z "$ONLY" ]; then rm -rf "$DATA" "$FILM_WORK/profile" "$FILM_WORK/segments"; fi
mkdir -p "$DATA"
PORT="$PORT" DATA_DIR="$DATA" APP_DIR=dist node server/index.ts > "$FILM_WORK/server.log" 2>&1 &
SP=$!; trap 'kill $SP 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -sf "http://127.0.0.1:$PORT/healthz" >/dev/null && break; sleep 0.25; done
export BASE="http://127.0.0.1:$PORT"
if [ -z "$ONLY" ]; then SERVER="$BASE" KEYS="$FILM_WORK/demo-keys.json" node scripts/seed-demo.mjs | tail -1; fi
for seg in a-home b1-edit b2-publish c-own; do
  if [ -z "$ONLY" ] || [ "$ONLY" = "$seg" ]; then
    f=$(ls scripts/final-cut/seg-${seg%%-*}*-*.mjs 2>/dev/null | head -1)
    case "$seg" in a-home) f=scripts/final-cut/seg-a-home.mjs;; b1-edit) f=scripts/final-cut/seg-b1-edit.mjs;; b2-publish) f=scripts/final-cut/seg-b2-publish.mjs;; c-own) f=scripts/final-cut/seg-c-own.mjs;; esac
    echo "=== $seg"; node "$f"
  fi
done
[ -z "$ONLY" ] && node scripts/final-cut/compose.mjs || true
