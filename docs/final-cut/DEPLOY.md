# Deploy and roll back (nothing here was run by the agent: it has no server access)

## What the read-only check found (2026-12-02, from outside mainland China)

`node scripts/final-cut/live-readonly.mjs` (GET requests only; evidence in `docs/final-cut/evidence/live/live-readonly.json`):

| Finding | Detail |
|---|---|
| The live app is exactly commit `022cd21` | The live `index.html` references `assets/index-CYRkkizu.js` and `index-DYS84Shu.css`. Building `022cd21` locally gives the same two file names. This branch gives different ones. |
| HTTPS works, HTTP redirects to HTTPS | 301 to `https://preview-little.quinnverse.tech/` |
| `/healthz` answers | `{"status":"ok","sites":3}`, about 230 ms from the sandbox |
| Only `@rowan` is published | `@the-book-nook`, `@somewhere-by-the-sea`, `@the-midnight-internet` return 404 |
| The webring is empty | `/api/ring` returns `{"homes":[]}`. So "Internet Walk" says nobody has joined, and the first-screen demo links lead nowhere |
| No security headers on the app shell | No `Content-Security-Policy`, `X-Content-Type-Options` or `Strict-Transport-Security` on `/`. Published sites do get a CSP sandbox |
| `@rowan` on the live domain is the v3 page | It is the old cream page. It does not change until its owner (the browser that holds its key) publishes again |

Not checked: the WebSocket (a connection would register as a visitor), a real phone camera, access from inside mainland China.

## What deploying this branch changes

- The app bundle (Starry Cabinet style, the "Input: ..." pill on Star Hill). No data migration, no schema change: `design.style` accepts the new value and every older saved style keeps working.
- Nothing else. Published sites and the SQLite file are untouched by a new build.

## Do not overwrite what is running

The live container serves the judges. Put the new build beside it, test it, then switch.

The repo's `deploy/` folder is built for that: project `li-v3`, container `li-v3-app`, volume `li-v3-data`, port `18090` on `127.0.0.1`, none of which collide with the existing deployment. On the server:

```bash
# 0. read-only: what is running, what is free
docker ps --format '{{.Names}}  {{.Ports}}'
ss -ltn | grep -E ':18090\b' || echo "port 18090 is free"

# 1. fetch this branch into a NEW directory
git clone --branch final-cut/submission https://github.com/Quinnverse/little-internet.git /opt/li-final-cut
cd /opt/li-final-cut && chmod +x deploy/*.sh

# 2. build and start the new container on 127.0.0.1:18090 (keeps the previous tag for rollback)
PUBLIC_BASE_URL=https://preview-little.quinnverse.tech deploy/deploy.sh
curl -fsS http://127.0.0.1:18090/healthz

# 3. check it before anyone sees it (from your own machine, through an SSH tunnel)
ssh -L 18090:127.0.0.1:18090 <server>      # then open http://localhost:18090
BASE=http://localhost:18090 node scripts/final-cut/live-readonly.mjs dist
```

Then point the existing nginx `proxy_pass` for `preview-little.quinnverse.tech` from the old port to `18090` and `nginx -t && systemctl reload nginx`. Keep the old container running, stopped only after you are happy.

The old container has its own data volume. A new container starts with an empty one, so the published `@rowan` and anything judges already made stay with the old container. Two ways to handle that:

1. **Mount the old volume into the new container** (`volumes:` in `compose.yaml`, name of the old volume from `docker volume ls`). Only do this after `docker run --rm -v <old>:/data -v $PWD:/b alpine tar czf /b/backup.tgz /data`.
2. **Start empty and seed**: `SERVER=https://preview-little.quinnverse.tech KEYS=$HOME/.li-demo-keys.json node scripts/seed-demo.mjs` publishes the three demo homes, and the webring and the first-screen links start working. Keep `~/.li-demo-keys.json` private; it holds the only keys that can change those homes.

## Roll back

```bash
cd /opt/li-final-cut && deploy/rollback.sh      # restarts the image that ran before the last deploy.sh
# or: point nginx back at the old port and reload. Nothing else changed.
```

## Security headers (one nginx change, not a code change)

Add to the `server {}` block of the HTTPS vhost, then `nginx -t && systemctl reload nginx`:

```nginx
add_header X-Content-Type-Options "nosniff" always;
add_header Strict-Transport-Security "max-age=31536000" always;
add_header Referrer-Policy "no-referrer" always;
```

Do not add a global `Content-Security-Policy` here before testing: the app shell loads workers, WebAssembly and `blob:` URLs, and published sites already send their own CSP.

## Slug protection

A published address belongs to whoever holds its key (a 64-hex bearer token, stored hashed). `owner()` in `server/index.ts` returns 403 for any other key, so nobody can overwrite `@rowan` or a demo home by typing the same name. The cost: a stranger who types "Rowan" at the front door gets the same slug, and **their** publish is refused (403). They keep their home on their device, but cannot publish it under that name until they rename it. Not fixed in this branch (it needs a "this address is taken" message in the publish dialog).
