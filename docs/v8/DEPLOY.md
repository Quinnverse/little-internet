# Deploying the V8 preview

**Status: written, never run.** The sandbox this was prepared in has no container runtime and no server. The scripts
parse (`bash -n`); nothing else about them has been exercised. Expect to fix small details on the first run.

It uses new names only (`li-v8` project, `li-v8-app` container, `li-v8-data` volume, port `18091` on `127.0.0.1`),
so it cannot touch v3 (`li-v3-*`, port 18090), the older `little-internet` project, or production.

## What I need from the owner (the minimum)

1. A server with Docker and nginx, and shell access for the deploy commands below (or someone to run them).
2. A hostname pointing at it for the preview, for example `v8.<your domain>`. HTTPS is required: camera, service worker
   and microphone only work on a secure origin.
3. Permission to add one nginx vhost file and to run `certbot` for that hostname.

Nothing else: no existing container, volume, vhost or certificate is read or changed by these steps.

## Steps

```bash
# 0. read only: confirm the port is free and note what already runs
ss -ltn | grep -E ':18091\b' || echo "port 18091 free"
docker ps --format '{{.Names}} {{.Ports}}'

# 1. start the app (HTTP on 127.0.0.1 only)
git clone --branch v8/game-world https://github.com/Quinnverse/little-internet.git /opt/li-v8
cd /opt/li-v8
PUBLIC_BASE_URL=https://v8.example.org deploy/deploy-v8.sh
curl -fsS http://127.0.0.1:18091/healthz

# 2. nginx + HTTPS: copy the v3 vhost, change two things (server_name, and the proxy port 18090 -> 18091)
sed -e 's/little.quinnverse.tech/v8.example.org/g' -e 's/18090/18091/g' deploy/nginx-little-http.conf \
  > /etc/nginx/conf.d/v8.example.org.conf && nginx -t && systemctl reload nginx
certbot certonly --webroot -w /var/www/certbot -d v8.example.org
sed -e 's/little.quinnverse.tech/v8.example.org/g' -e 's/18090/18091/g' deploy/nginx-little.conf \
  > /etc/nginx/conf.d/v8.example.org.conf && nginx -t && systemctl reload nginx

# 3. three demo homes (any machine with Node 22.18+ and this repo, after npm ci)
SERVER=https://v8.example.org KEYS=$HOME/.li-v8-demo-keys.json node scripts/seed-demo.mjs

# 4. check from outside
BASE=https://v8.example.org node scripts/live-check.mjs
```

The Brotli and `immutable` cache headers for the vision files come from `server/index.ts`, not from nginx, so nginx must
pass `Accept-Encoding` and the response headers through unchanged (the v3 vhost already does).

## Roll back

```bash
cd /opt/li-v8 && deploy/rollback-v8.sh
```

Stops only `li-v8-app` (or returns to the previous V8 image if one was recorded). The data volume is kept. To remove the
vhost as well: delete `/etc/nginx/conf.d/v8.example.org.conf`, then `nginx -t && systemctl reload nginx`.

## Not covered

A separate test database is the `li-v8-data` volume (its own SQLite file, empty at first). Two independent clients for
the multiplayer proof need the multiplayer feature, which does not exist yet.
