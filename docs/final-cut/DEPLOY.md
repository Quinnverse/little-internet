# Production deploy and rollback (executed 2026-12-02)

This file now records what actually happened. The earlier version said the agent had no server access; that is no
longer true. The deploy below was performed from the owner's Mac over SSH with the owner's `id_ed25519` key, after
the owner gave full authorisation.

## Live state

| | |
|---|---|
| URL | https://preview-little.quinnverse.tech |
| Server | `124.223.15.11` (Tencent Cloud), hostname `VM-24-10-ubuntu` |
| App image | `little-internet:submission-5263eac`, image `sha256:90fb00e45c18710a567b168860f7d6b66e8835e1555d0e80eb0e91e3dbc4568d` |
| Container | `li-submission`, `127.0.0.1:18092 -> 8787`, `--restart unless-stopped` |
| Data volume | `li-submission-data` (`/data`, uid 1000) |
| Env | `PUBLIC_BASE_URL=https://preview-little.quinnverse.tech`, `TRUST_PROXY=1` |
| Health | `{"status":"ok","sites":6}` |
| Webring | 3 homes: The Book Nook, Somewhere by the Sea, The Midnight Internet |
| Demo sites | `/@the-book-nook/`, `/@somewhere-by-the-sea/`, `/@the-midnight-internet/` all 200 |
| Rowan | `/@rowan/` is the Starry Cabinet page; old page kept at `/@rowan-classic/` and in the volume archive |
| HTTPS | Let's Encrypt certificate, HTTP 301 to HTTPS |
| WebSocket | `wss://preview-little.quinnverse.tech/presence` returned `welcome` and `pong` |

The previous container `li-final-4331` and its volume `li-final-4331-data` are still running and untouched.
Nginx now points at the new container, so rollback is one config restore away.

## Build fixes required for a clean container

Two real Dockerfile faults were found and fixed in this round. Without them a clean `docker build` failed before
the app could start:

1. `npm ci` runs `postinstall` (`scripts/copy-vision.mjs`) before the rest of the source is copied. The file is
   now copied before `npm ci`.
2. The final stage copied only `server` and `src/core`, but the server imports `src/growth/schema.ts` through
   `src/core/schema.ts`. The final stage now copies `src` and then overlays the built `src/runtime`.

The fixes are in `Dockerfile` on the branch. The app code itself is still `5263eac`; the container commit is the
next commit, which contains only these build fixes and the verification-tool fixes.

## What was copied, and what was preserved

The old volume was backed up before anything was written:

```
/root/little-internet-backups/li-final-4331-data-20261202-191326.tgz   7.0 MB
/etc/nginx/conf.d/preview-little.conf.bak-20261202-191326             2.0 KB
```

The old volume was copied into `li-submission-data`, so the existing `@rowan` and the two
`my-the-book-nook-*` rows survived. The three demo homes were then published through the real API with
`scripts/seed-demo.mjs`.

Rowan was replaced deliberately, not deleted:

- the old directory is at `/data/archive/rowan-before-starry-20261202` inside the new volume;
- the old row is now `rowan-classic` (same owner key hash, not in the webring);
- the new `rowan` row is the Starry Cabinet export produced by the real app in the final film, with a new owner
  key.

Owner-only keys (never committed):

| File | Holds |
|---|---|
| `~/.li-submission-demo-keys.json` (Mac, mode 600) | the three demo homes |
| `~/.li-rowan-key` (Mac, mode 600) and `/root/.li-rowan-key` (server, mode 600) | the new Rowan |

## Nginx

The HTTPS vhost now proxies everything to `127.0.0.1:18092`, including `/presence` with the WebSocket upgrade. It
adds `X-Content-Type-Options: nosniff`, `Strict-Transport-Security` and `Referrer-Policy: no-referrer`. No global
CSP was added: the app shell needs workers, WebAssembly and `blob:` URLs, and every published page already carries
its own CSP sandbox.

## Verification after the switch (all GET unless noted)

`BASE=https://preview-little.quinnverse.tech node scripts/final-cut/live-readonly.mjs dist`:

```
13 passed, 0 failed
```

It checked the certificate, the HTTP 301, `/healthz`, the app shell and its exact bundle names, the 3D models and
vision files, `no-cache`, the webring (3 homes), all three demo pages inside a CSP sandbox, a path-traversal
refusal, and the security headers. The WebSocket check was run separately and received:

```
{"t":"welcome","you":"accept01","room":"hill","cap":24,"peers":[],"lanterns":[false,...]}
{"t":"pong"}
```

Live screenshots are in `docs/final-cut/screens/live2/` (English locale, reduced motion so the marquee is readable):
home at 1440 and 390, the three demo front doors, the Rowan starry page at 1440 and 390, and the first-run panel
listing all three demos.

## Rollback

The old container never stopped. To roll back:

```bash
ssh root@124.223.15.11
cp /etc/nginx/conf.d/preview-little.conf.bak-20261202-191326 /etc/nginx/conf.d/preview-little.conf
nginx -t && systemctl reload nginx
# optional: docker stop li-submission
```

That returns the domain to `li-final-4331` on port 4331 and its old volume. No data is rolled back because the old
volume was never modified. To restore the old Rowan directory inside the new volume, copy
`/data/archive/rowan-before-starry-20261202` back to `/data/sites/rowan` and undo the `rowan`/`rowan-classic` rename
in SQLite if that is ever wanted.

## What is still owner-only

- Upload the final MP4 to YouTube as a public video and paste the URL into Devpost.
- Keep the application free and reachable through the end of judging (2027-01-30 05:00 CST).
- The real camera/hand test and a real phone test, if the owner wants them in the submission. The film is honest
  about the mouse-drawn star until a real-hand clip is supplied.
