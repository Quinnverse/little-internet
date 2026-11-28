# Deploying the V8 preview to preview-little.quinnverse.tech

**Status: not deployed.** The scripts and the vhost have never run against a real Docker or nginx. What was checked in the
sandbox is listed at the end, with what it does not prove.

It uses new names only (`li-v8` project, `li-v8-app` container, `li-v8-data` volume, port `18091` on `127.0.0.1`), so it
cannot touch v3 (`li-v3-*`, port 18090), the older `little-internet` project, or production.

## Why I did not deploy it myself (checked 2026-11-28 from the sandbox)

| Check | Result |
| --- | --- |
| `quinnverse.tech`, `resurrection.quinnverse.tech` | resolve to 124.223.15.11, `/healthz` returns 200 |
| `preview-little.quinnverse.tech`, `little.quinnverse.tech` | **no DNS record** |
| port 22 on 124.223.15.11 | open |
| SSH credentials in the sandbox | **none** (`~/.ssh` is empty) |
| GitHub Actions secrets / workflows | not readable (403), no workflows in the repo |

So the blocker is credentials, plus one DNS record. I did not look for another way in.

## Minimum permissions needed (nothing else is read or changed)

1. One DNS record: `A  preview-little.quinnverse.tech  ->  124.223.15.11`.
2. A shell on the server as a user that can run `docker compose`, write one file in `/etc/nginx/conf.d/`, reload nginx,
   and run `certbot` for that one hostname. Either give that user an SSH key for the sandbox, or run the block below.

## Copy-paste block (run on the server)

```bash
# 0. read only: confirm the port is free and see what already runs
ss -ltn | grep -E ':18091\b' || echo "port 18091 free"
docker ps --format '{{.Names}} {{.Ports}}'

# 1. start the app (HTTP on 127.0.0.1 only)
git clone --branch v8/game-world https://github.com/Quinnverse/little-internet.git /opt/li-v8
cd /opt/li-v8
PUBLIC_BASE_URL=https://preview-little.quinnverse.tech deploy/deploy-v8.sh
curl -fsS http://127.0.0.1:18091/healthz

# 2a. HTTP-only vhost so certbot can answer the challenge
sed -e 's/little.quinnverse.tech/preview-little.quinnverse.tech/g' -e 's/18090/18091/g' deploy/nginx-little-http.conf \
  > /etc/nginx/conf.d/preview-little.quinnverse.tech.conf && nginx -t && systemctl reload nginx
certbot certonly --webroot -w /var/www/certbot -d preview-little.quinnverse.tech

# 2b. final vhost. Unlike the v3 one it passes WebSocket upgrades on /presence, which multiplayer needs.
cp deploy/nginx-v8.conf /etc/nginx/conf.d/preview-little.quinnverse.tech.conf && nginx -t && systemctl reload nginx

# 3. three demo homes (any machine with Node 22.18+ and this repo, after npm ci)
SERVER=https://preview-little.quinnverse.tech KEYS=$HOME/.li-v8-demo-keys.json node scripts/seed-demo.mjs

# 4. check from outside
BASE=https://preview-little.quinnverse.tech node scripts/live-check.mjs
BASE=https://preview-little.quinnverse.tech node scripts/presence-proof.mjs   # proves the proxy passes WebSocket upgrades
```

If step 2a's `sed` produces a file whose `server_name` does not read `preview-little.quinnverse.tech`, stop and look at it
before reloading nginx. Check that `/etc/nginx/conf.d/` does not already hold a file for this hostname.

The Brotli and `immutable` cache headers for the vision files come from `server/index.ts`, not from nginx, so nginx must
pass `Accept-Encoding` and the response headers through unchanged (both vhosts do).

## Roll back

```bash
cd /opt/li-v8 && deploy/rollback-v8.sh
```

Stops only `li-v8-app` (or returns to the previous V8 image if one was recorded). The data volume is kept. To remove the
vhost as well: delete `/etc/nginx/conf.d/preview-little.quinnverse.tech.conf`, then `nginx -t && systemctl reload nginx`.

## What was checked in the sandbox, and what that does not prove

- `bash -n` on the deploy scripts. Nothing more.
- A production build, plus a copy of the Docker runtime stage's file layout (`npm ci --omit=dev`, only `server/`,
  `src/core`, `src/runtime`, `dist/`), started with the image's environment variables. `/healthz` is OK and the
  `/presence` WebSocket works: `scripts/presence-proof.mjs`, 21/21 checks (`docs/v8/evidence/presence-proof.txt`).
- **Not checked:** the image build itself (podman here has no `conmon`, so no container runs), `compose.v8.yaml`, the
  volume permissions for the `node` user on `/data`, either nginx vhost (`nginx` is not installed here), certbot, and
  anything over the public internet. The first real run is the first test of all of those.
