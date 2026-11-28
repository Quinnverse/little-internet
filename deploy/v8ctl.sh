#!/usr/bin/env bash
# One entry point for the V8 preview. Touches only li-v8 names (project li-v8, container li-v8-app, volume li-v8-data,
# 127.0.0.1:18091, one nginx file). It reads, and never changes, any other container, volume, port or vhost.
#
#   deploy/v8ctl.sh check              read-only: is this server ready? (run first)
#   deploy/v8ctl.sh up [git-ref]       fetch the ref (default: what is checked out), build, start, wait for health
#   deploy/v8ctl.sh nginx              install the vhost (HTTP first, certbot, then HTTPS + WebSocket). Needs root.
#   deploy/v8ctl.sh verify [base-url]  health, HTTPS, WebSocket upgrade on /presence, live counts, volume mount
#   deploy/v8ctl.sh status | logs [n] | rollback
#
# Settings (environment): HOST (default preview-little.quinnverse.tech), PORT (18091), REPO_URL.
# Not run on a real server yet: the first run is the first test. Every step prints what it did.
set -uo pipefail
cd "$(dirname "$0")/.."

HOST="${HOST:-preview-little.quinnverse.tech}"
PORT="${PORT:-18091}"
REPO_URL="${REPO_URL:-https://github.com/Quinnverse/little-internet.git}"
BRANCH="${BRANCH:-v8/game-world}"
CONTAINER=li-v8-app
VOLUME=li-v8-data
COMPOSE=(docker compose -f deploy/compose.v8.yaml)
CONF="/etc/nginx/conf.d/${HOST}.conf"
MARK="# managed by deploy/v8ctl.sh (li-v8)"

fails=0
pass() { printf 'PASS  %s\n' "$*"; }
warn() { printf 'WARN  %s\n' "$*"; }
fail() { printf 'FAIL  %s\n' "$*"; fails=$((fails + 1)); }
need() { command -v "$1" >/dev/null 2>&1; }

cmd_check() {
  echo "== read-only checks for ${HOST} on port ${PORT}"
  if need docker; then pass "docker: $(docker --version 2>&1 | head -1)"; else fail "docker is not installed"; fi
  if need docker && docker compose version >/dev/null 2>&1; then pass "docker compose plugin present"; else fail "docker compose plugin missing"; fi
  if need docker && docker info >/dev/null 2>&1; then pass "docker daemon reachable by this user"; else fail "docker daemon not reachable (run as a user in the docker group, or root)"; fi
  need git && pass "git present" || fail "git missing"
  need curl && pass "curl present" || fail "curl missing"

  # Port: free, or already ours.
  local holder
  holder="$(ss -ltnH 2>/dev/null | awk -v p=":${PORT}" '$4 ~ p"$" {print $4}' | head -1)"
  if [ -z "$holder" ]; then pass "port ${PORT} is free"
  elif need docker && docker ps --format '{{.Names}} {{.Ports}}' 2>/dev/null | grep -q "^${CONTAINER} .*:${PORT}->"; then pass "port ${PORT} is held by ${CONTAINER} (an earlier V8 run)"
  else fail "port ${PORT} is held by something that is not ${CONTAINER}: ${holder}. Set PORT=<free port> and use the same PORT in the nginx step"; fi

  # DNS: the name must exist and point at this machine's public address.
  local dns pub
  dns="$(getent hosts "$HOST" 2>/dev/null | awk '{print $1}' | head -1)"
  pub="$(curl -fsS -m 5 https://api.ipify.org 2>/dev/null || true)"
  if [ -z "$dns" ]; then fail "no DNS record for ${HOST}. Add: A ${HOST} -> <this server's public IP>"
  elif [ -n "$pub" ] && [ "$dns" != "$pub" ]; then warn "${HOST} resolves to ${dns} but this machine's public address looks like ${pub} (a proxy or CDN in front is fine)"
  else pass "${HOST} resolves to ${dns}"; fi

  # nginx and an existing vhost for this name.
  if need nginx; then pass "nginx present"; else warn "nginx not on PATH (fine if it runs in a container; then adapt the vhost step)"; fi
  if [ -e "$CONF" ]; then
    grep -qF "$MARK" "$CONF" && pass "vhost ${CONF} exists and is ours" || fail "${CONF} exists and was not written by this script; it will not be overwritten"
  else pass "no vhost for ${HOST} yet"; fi
  if need nginx && nginx -T 2>/dev/null | grep -E "server_name[^;]*[ \t]${HOST//./\\.}[ \t;]" | grep -vq "^$"; then
    [ -e "$CONF" ] || warn "another nginx file already names ${HOST}; check it before installing"
  fi

  # What else runs (information only).
  if need docker && docker ps >/dev/null 2>&1; then
    echo "-- other containers (read only, not touched):"; docker ps --format '   {{.Names}}  {{.Ports}}' | grep -v "^   ${CONTAINER} " || true
  fi
  local free
  free="$(df -Pm . 2>/dev/null | awk 'NR==2 {print $4}')"
  [ -n "$free" ] && { [ "$free" -ge 3000 ] && pass "disk: ${free} MB free" || warn "disk: only ${free} MB free (the image build needs about 2 GB)"; }
  [ "$fails" -eq 0 ] && echo "ready" || { echo "${fails} blocking problem(s) above"; return 1; }
}

cmd_up() {
  local ref="${1:-}"
  if [ -n "$ref" ]; then
    git fetch --quiet origin "$ref" 2>/dev/null || git fetch --quiet origin
    git checkout --quiet "$ref" 2>/dev/null || git checkout --quiet FETCH_HEAD || { echo "cannot check out ${ref}" >&2; return 1; }
  fi
  local tag; tag="$(git rev-parse --short HEAD)"
  echo "== deploying commit ${tag} ($(git log -1 --format=%s | cut -c1-70))"
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then warn "the checkout has local changes; the image will include them"; fi
  local prev; prev="$(docker inspect --format '{{.Config.Image}}' "$CONTAINER" 2>/dev/null || true)"
  [ -n "$prev" ] && { echo "$prev" > deploy/.previous-image-v8; echo "previous image recorded: ${prev}"; }
  export PUBLIC_BASE_URL="${PUBLIC_BASE_URL:-https://${HOST}}" TAG="$tag" PORT
  "${COMPOSE[@]}" build || { echo "build failed; nothing was started or stopped" >&2; return 1; }
  "${COMPOSE[@]}" up -d || return 1
  local i
  for i in $(seq 60); do
    if curl -fsS -m 3 "http://127.0.0.1:${PORT}/healthz" >/dev/null 2>&1; then echo "healthy after ${i}s: $(curl -fsS "http://127.0.0.1:${PORT}/healthz")"; cmd_verify "http://127.0.0.1:${PORT}"; return $?; fi
    sleep 1
  done
  echo "not healthy after 60 s. Logs:" >&2; docker logs --tail 40 "$CONTAINER" >&2
  echo "roll back with: deploy/v8ctl.sh rollback" >&2
  return 1
}

# A WebSocket upgrade without any WebSocket client: ask for one and read the status line. 101 = the server (and any proxy
# in between) agreed to switch protocols.
ws_status() {
  local url="$1"
  curl -sS -m 4 -o /dev/null -D - --http1.1 -N \
    -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
    "$url" 2>/dev/null | head -1 | tr -d '\r'
}

cmd_verify() {
  local base="${1:-https://${HOST}}"; base="${base%/}"
  echo "== verify ${base}"
  local h; h="$(curl -fsS -m 8 "${base}/healthz" 2>&1)" && pass "healthz: ${h}" || fail "healthz did not answer: ${h}"
  local code; code="$(curl -sS -m 8 -o /dev/null -w '%{http_code}' "${base}/" 2>/dev/null)"
  [ "$code" = 200 ] && pass "the app answers on /" || fail "GET / returned ${code}"
  local ws; ws="$(ws_status "${base}/presence")"
  case "$ws" in *" 101 "*) pass "WebSocket upgrade on /presence: ${ws}" ;; *) fail "WebSocket upgrade on /presence did not switch protocols (got: '${ws:-no answer}'). Behind nginx this means the /presence block with Upgrade headers is missing" ;; esac
  local p; p="$(curl -fsS -m 8 "${base}/api/presence" 2>&1)" && pass "live counts: ${p}" || fail "/api/presence: ${p}"
  case "$base" in
    https://*) local issuer; issuer="$(curl -sS -m 8 -v -o /dev/null "${base}/" 2>&1 | grep -i 'issuer:' | head -1 | sed 's/^[* ]*//')"
      [ -n "$issuer" ] && pass "TLS: ${issuer}" || warn "could not read the certificate issuer" ;;
  esac
  if need docker && docker inspect "$CONTAINER" >/dev/null 2>&1; then
    local mount; mount="$(docker inspect --format '{{range .Mounts}}{{.Name}}:{{.Destination}} {{end}}' "$CONTAINER" 2>/dev/null)"
    case "$mount" in *"${VOLUME}:/data"*) pass "data is on the volume ${VOLUME} (${mount})" ;; *) fail "/data is not on ${VOLUME} (mounts: ${mount})" ;; esac
  fi
  [ "$fails" -eq 0 ] && echo "verified" || { echo "${fails} check(s) failed"; return 1; }
}

cmd_nginx() {
  [ "$(id -u)" -eq 0 ] || { echo "run as root (it writes ${CONF} and reloads nginx)" >&2; return 1; }
  need nginx || { echo "nginx not found" >&2; return 1; }
  if [ -e "$CONF" ] && ! grep -qF "$MARK" "$CONF"; then echo "${CONF} exists and is not ours; refusing to overwrite" >&2; return 1; fi
  local bak=""; [ -e "$CONF" ] && { bak="$(mktemp)"; cp "$CONF" "$bak"; }
  apply() { # $1 = source file, rendered with this HOST and PORT; roll the file back if nginx rejects it
    { echo "$MARK"; sed -e "s/preview-little\.quinnverse\.tech/${HOST}/g" -e "s/18091/${PORT}/g" "$1"; } > "$CONF"
    if nginx -t 2>&1; then systemctl reload nginx 2>/dev/null || nginx -s reload; return 0; fi
    if [ -n "$bak" ]; then cp "$bak" "$CONF"; else rm -f "$CONF"; fi
    echo "nginx rejected the config; the file was restored and nothing was reloaded" >&2; return 1
  }
  local http; http="$(mktemp)"
  cat > "$http" <<EOF
server {
    listen 80;
    server_name preview-little.quinnverse.tech;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { proxy_pass http://127.0.0.1:18091; proxy_set_header Host \$host; }
}
EOF
  if [ ! -e "/etc/letsencrypt/live/${HOST}/fullchain.pem" ]; then
    apply "$http" || return 1
    mkdir -p /var/www/certbot
    certbot certonly --webroot -w /var/www/certbot -d "$HOST" || { echo "certbot failed (is the DNS record in place and port 80 open?)" >&2; return 1; }
  fi
  apply deploy/nginx-v8.conf || return 1
  echo "vhost installed: ${CONF}"
  cmd_verify "https://${HOST}"
}

case "${1:-}" in
  check) cmd_check ;;
  up) shift; cmd_up "${1:-}" ;;
  nginx) cmd_nginx ;;
  verify) shift; cmd_verify "${1:-}" ;;
  status) docker ps -a --filter "name=${CONTAINER}" --format '{{.Names}}  {{.Image}}  {{.Status}}  {{.Ports}}'; docker volume ls --filter "name=${VOLUME}" --format 'volume {{.Name}}' ;;
  logs) docker logs --tail "${2:-100}" "$CONTAINER" 2>&1 ;;
  rollback) exec deploy/rollback-v8.sh ;;
  *) sed -n 2,13p "$0"; exit 2 ;;
esac
