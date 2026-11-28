# Deploying the V8 preview to preview-little.quinnverse.tech

**Status: not deployed.** Everything is driven by one script, `deploy/v8ctl.sh`. It has never run on a real server. What was
and was not checked in the sandbox is at the end.

It uses new names only (compose project `li-v8`, container `li-v8-app`, volume `li-v8-data`, port `18091` on `127.0.0.1`, one
nginx file named after the host). It reads other containers and vhosts and never changes them. It refuses to overwrite an nginx
file it did not write.

## What the sandbox saw (2026-11-28, read-only)

| Check | Result |
| --- | --- |
| `preview-little.quinnverse.tech` | **resolves to 124.223.15.11** (it did not earlier today) |
| `http://preview-little...` | answers `301` from nginx (a default server redirecting to https) |
| `https://preview-little...` | serves another site's certificate (`CN=apply.quinnverse.tech`), so there is no certificate or vhost for this name yet |
| port 22 on 124.223.15.11 | open |
| SSH credentials in the sandbox | none (`~/.ssh` is empty). Nothing can be deployed from here without a key, and no key should be sent in chat |

So the remaining steps are on the server: build and start the container, get a certificate, add the vhost.

## On the server (three commands, as root or a user in the `docker` group; step 3 needs root)

```bash
git clone --branch v8/game-world https://github.com/Quinnverse/little-internet.git /opt/li-v8 && cd /opt/li-v8
deploy/v8ctl.sh check          # read-only. Fix anything it marks FAIL before going on
deploy/v8ctl.sh up             # builds this checkout, starts li-v8-app, waits for /healthz, then verifies it locally
sudo deploy/v8ctl.sh nginx     # http vhost, certbot for the host, final vhost with the WebSocket block, then verifies https
```

To deploy an exact commit: `deploy/v8ctl.sh up <commit-or-branch>`. If another service already uses 18091, use
`PORT=<free port> deploy/v8ctl.sh up` and the same `PORT` for the `nginx` step. To use a different host name: `HOST=...`.

Other commands: `verify [url]` (health, `/`, a WebSocket upgrade on `/presence` that must answer `101`, live counts, TLS
issuer, that `/data` is on `li-v8-data`), `status`, `logs [n]`, `rollback`.

Then the multiplayer proof from any machine with Node and this repo (after `npm ci`):

```bash
BASE=https://preview-little.quinnverse.tech node scripts/presence-proof.mjs
SERVER=https://preview-little.quinnverse.tech KEYS=$HOME/.li-v8-demo-keys.json node scripts/seed-demo.mjs   # three demo homes
```

## Data

The database is the volume `li-v8-data` (its own SQLite file, empty at first). Presence rooms are in memory and empty after a
restart; nothing about who was where is stored. Logs: `deploy/v8ctl.sh logs`. Reports from the in-world report button are
appended to `reports.jsonl` in the volume for a human to read.

## Roll back

`deploy/v8ctl.sh rollback` starts the previous V8 image if one was recorded, otherwise stops only `li-v8-app`. The volume is
kept. To remove the vhost too: delete `/etc/nginx/conf.d/preview-little.quinnverse.tech.conf`, then `nginx -t && systemctl reload nginx`.

## Minimum permissions

DNS (done). A shell on the server that can run `docker compose`, write one file in `/etc/nginx/conf.d/`, reload nginx and run
`certbot` for one name. If you would rather I run it, create a limited deploy user with exactly that and an SSH key whose
private half stays with you; send only the public half to be authorised, or run the three commands yourself.

## What was checked in the sandbox, and what that does not prove

- `bash -n` on every script. `v8ctl.sh check` run here: it reports docker as unusable (podman without `conmon`) and finds the
  DNS record, as it should.
- `v8ctl.sh verify` against a real local server started from a copy of the image's runtime layout: health, `/`, the
  WebSocket upgrade (`101`) and the live counts pass; against a port with nothing on it every check fails, as it should.
- The same layout served the multiplayer proof, 21/21 checks (`docs/v8/evidence/presence-proof.txt`).
- **Not checked:** the image build, `compose.v8.yaml`, volume permissions for the `node` user on `/data`, both nginx vhosts
  (no nginx here), certbot, and anything over the public internet. The first real run is the first test of all of those.
