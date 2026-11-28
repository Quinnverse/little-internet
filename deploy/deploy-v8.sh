#!/usr/bin/env bash
# Builds the V8 preview image from this checkout and starts it. Touches only li-v8-* names.
#   PUBLIC_BASE_URL=https://preview.example deploy/deploy-v8.sh      (on the server, inside the repo checkout)
# Roll back: deploy/rollback-v8.sh (stops this container only; v3 and everything else keep running).
set -euo pipefail
cd "$(dirname "$0")/.."
: "${PUBLIC_BASE_URL:?set PUBLIC_BASE_URL to the https address of the preview}"
TAG="$(git rev-parse --short HEAD)"
PREV="$(docker inspect --format '{{.Config.Image}}' li-v8-app 2>/dev/null || true)"
[ -n "$PREV" ] && echo "$PREV" > deploy/.previous-image-v8
TAG="$TAG" docker compose -f deploy/compose.v8.yaml build
TAG="$TAG" docker compose -f deploy/compose.v8.yaml up -d
for _ in $(seq 40); do curl -fsS "http://127.0.0.1:${PORT:-18091}/healthz" && echo && exit 0; sleep 1; done
echo "health check failed; run deploy/rollback-v8.sh" >&2
exit 1
