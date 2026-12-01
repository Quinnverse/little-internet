# Deploy Little Internet

The app is one Node process that serves the built site, the `/api` routes, the WebSocket presence
channel and every published `/@slug/` page. Nginx terminates TLS in front of it. Nothing else is
required — no database server (SQLite is a file in `DATA_DIR`), no object storage, no third party.

Node **22.10 or newer** (the server uses the built-in `node:sqlite`).

## 1. Build on the server

```bash
git clone <your-repo> /srv/little-internet
cd /srv/little-internet
git checkout v8.2/final-experience
npm ci
npm run build                 # vendor + runtime + tsc + vite build → dist/
```

`npm run build` must finish with `dist/index.html`, `dist/runtime/*` and `dist/models/*`. The last
one is the local model bundle; if it is missing, the ghost falls back to a remote model and the room
will be slower.

## 2. Run it under systemd

```bash
sudo useradd -r -s /usr/sbin/nologin little
sudo mkdir -p /var/lib/little-internet
sudo chown little:little /var/lib/little-internet

sudo tee /etc/systemd/system/little-internet.service >/dev/null <<'UNIT'
[Unit]
Description=Little Internet
After=network.target

[Service]
Type=simple
User=little
WorkingDirectory=/srv/little-internet
Environment=NODE_ENV=production
Environment=PORT=8787
Environment=HOST=127.0.0.1
Environment=DATA_DIR=/var/lib/little-internet/data
Environment=APP_DIR=/srv/little-internet/dist
Environment=PUBLIC_BASE_URL=https://little.example.com
ExecStart=/usr/bin/node server/index.ts
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable --now little-internet
curl -sI http://127.0.0.1:8787/ | head -1     # expect 200
```

`PUBLIC_BASE_URL` is what the app prints as the address of a published site. Set it to the real
hostname or every visitor link will point at the wrong place.

## 3. TLS and WebSocket with nginx

```bash
sudo tee /etc/nginx/sites-available/little-internet >/dev/null <<'CONF'
server {
  listen 80;
  server_name little.example.com;
  return 301 https://$host$request_uri;
}

server {
  listen 443 ssl http2;
  server_name little.example.com;

  ssl_certificate     /etc/letsencrypt/live/little.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/little.example.com/privkey.pem;

  client_max_body_size 32m;          # site ZIP import and photo upload

  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;      # presence socket
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 3600s;                    # a room can sit open for an hour
  }
}
CONF

sudo ln -sf /etc/nginx/sites-available/little-internet /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d little.example.com
```

`X-Forwarded-For` + `TRUST_PROXY=1` (add it to the unit if you use rate limits behind the proxy) is
what makes the per-IP limits see the visitor instead of nginx.

## 4. Prove it before you send the link

```bash
# 1. the app answers over TLS
curl -sI https://little.example.com/ | head -1                       # 200

# 2. a published site answers over TLS
curl -s  https://little.example.com/@demo/ | grep -o '<title>[^<]*'   # <title>The Book Nook

# 3. the presence socket upgrades (expect 101)
curl -si -N -H "Connection: Upgrade" -H "Upgrade: websocket" \
     -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
     https://little.example.com/presence | head -1

# 4. data survives a restart
sudo systemctl restart little-internet && sleep 2 && curl -s https://little.example.com/@demo/ | grep -c '<img'
```

Then, from a phone on mobile data (not the office wifi):
open `https://little.example.com/` → create a home → **Use camera** → allow → the hand tracking
starts. Do the same from a VPN exit outside mainland China; if the camera prompt never appears,
the page is being served over plain HTTP somewhere in the chain — `PUBLIC_BASE_URL` and the nginx
`X-Forwarded-Proto` are the two things to check.

## 5. What not to do

- Do not put this behind a path prefix (`/little/`). Published sites are served at the root as
  `/@slug/`, and the exported ZIP assumes the same shape.
- Do not point `DATA_DIR` at a network share. SQLite over NFS corrupts under concurrent writes.
- Do not reuse an existing site's vhost. This app owns `/`, `/api`, `/presence` and `/@*`; put it on
  its own hostname.
- Back up `DATA_DIR` by copying `data/li.db*` while the service is stopped, or with
  `sqlite3 data/li.db ".backup /tmp/li-backup.db"` while it runs.

---

## What is running right now (2026-12-02)

The submission build is live on the Quinnverse box (`124.223.15.11`) as a Docker container, behind
a `cloudflared` quick tunnel:

| piece | value |
|---|---|
| container | `li-final-4331`, image `little-internet:final-v82`, `127.0.0.1:4331 → 8787` |
| data | docker volume `li-final-4331-data` (SQLite + published sites) |
| tunnel | `li-tunnel-4331` → `cloudflared tunnel --url http://127.0.0.1:4331` |
| public URL | https://circus-twenty-acre-pharmacies.trycloudflare.com |
| image source | `/opt/li-final` (package.json, server/, src/, dist/, vendored node_modules) |

Redeploy after a change:

```bash
# local
npm run build && tar czf /tmp/li-dist.tgz dist
scp /tmp/li-dist.tgz root@124.223.15.11:/opt/li-dist.tgz

# server
cd /opt/li-final && rm -rf dist && tar xzf /opt/li-dist.tgz -C . \
  && docker build -q -t little-internet:final-v82 . \
  && docker stop li-final-4331 && docker rm li-final-4331 \
  && docker run -d --name li-final-4331 --restart unless-stopped \
       -p 127.0.0.1:4331:8787 -v li-final-4331-data:/data little-internet:final-v82
```

The tunnel URL survives container swaps because the tunnel points at the port, not the container.
It does **not** survive a restart of `li-tunnel-4331` — a quick tunnel gets a new hostname every
time it starts. For the permanent address, add the DNS record in section 2 and drop the tunnel:

```bash
# on the server, after little.quinnverse.tech resolves to 124.223.15.11
sudo certbot --nginx -d little.quinnverse.tech
# then add a vhost mirroring resurrection.conf, pointing root at /opt/li-final/dist
# and proxying /api/, /presence, /@ and /ring/ to 127.0.0.1:4331
```


---

## The submission host (live since 2026-12-02)

`preview-little.quinnverse.tech` → `124.223.15.11`, nginx with a Let's Encrypt certificate.

| piece | value |
|---|---|
| vhost | `/etc/nginx/conf.d/preview-little.conf` |
| static root | `/opt/li-final/dist` |
| app | container `li-final-4331` → `127.0.0.1:4331` |
| data | docker volume `li-final-4331-data` |
| proxy | `/api/`, `/presence` (Upgrade + 3600 s), `/@`, `/ring/`, `/healthz` |
| upload limit | `client_max_body_size 32m` (a site ZIP is ~3 MB, a photo import can be larger) |
| certificate | `certbot --nginx -d preview-little.quinnverse.tech`, auto-renew via systemd timer |

Checked after the switch: `/` 200, `/healthz` ok, `wss://…/presence` returns `welcome`, a published
home 200 for an anonymous request, `hand_landmarker.task` 200, and a real publish from the UI
returning an address on this domain. The cloudflared tunnel (`li-tunnel-4331`) is now redundant and
can be stopped: `docker stop li-tunnel-4331`.
