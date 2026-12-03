# Production deploy and rollback (executed 2026-12-02)

This file now records what actually happened. The earlier version said the agent had no server access; that is no
longer true. The deploy below was performed from the owner's Mac over SSH with the owner's `id_ed25519` key, after
the owner gave full authorisation.

## Live state

| | |
|---|---|
| URL | https://preview-little.quinnverse.tech |
| Server | `124.223.15.11` (Tencent Cloud), `hostname` reports `VM-0-3-opencloudos` |
| App image | `little-internet:submission-final3`, image `sha256:9d46ee0d3052…` (built on the server 2026-12-03 16:57 CST) |
| Container | `li-submission`, `127.0.0.1:18092 -> 8787`, `--restart unless-stopped`; previous containers kept as `li-submission-prev2` (final2) and `li-submission-prev` (v8.2) |
| Data volume | `li-submission-data` (`/data`, uid 1000) |
| Env | `PUBLIC_BASE_URL=https://preview-little.quinnverse.tech`, `TRUST_PROXY=1` |
| Health | `{"status":"ok","sites":7}` (includes the archived `rowan-classic` and earlier test sites) |
| Webring | 3 homes: The Book Nook, Somewhere by the Sea, The Midnight Internet |
| Demo sites | `/@the-book-nook/`, `/@somewhere-by-the-sea/`, `/@the-midnight-internet/` all 200; re-published with the final build |
| Rowan | `/@rowan/` is the Starry Cabinet page; old page kept at `/@rowan-classic/` and in the volume archive |
| HTTPS | Let's Encrypt certificate, HTTP 301 to HTTPS |
| WebSocket | `wss://preview-little.quinnverse.tech/presence` returned `welcome` and `pong` |

The previous container `li-final-4331` and its volume `li-final-4331-data` are still running and untouched.
Nginx now points at the new container, so rollback is one config restore away.

## 2026-12-03: merged window and starlight build

The award-sprint work (window-flicker fix, longer starlight ribbon, first-visit Star Hill guide, `src/gesture/feel.ts`)
was cherry-picked onto `final-cut/submission` instead of deploying `award-sprint` alone, because that branch predated the
409 address handoff, the visitor entry and the final README/Devpost. The merge was built and tested locally first:
`npx tsc --noEmit` clean, `npx vitest --run --no-file-parallelism` 735/735, and the 23-check end-to-end flow 23/23.
The server image was built from the merged tree, smoke-tested on `127.0.0.1:18093` against a copy of the live volume,
then switched on `18092`.

- Data backup before the switch: `/root/little-internet-backups/li-submission-data-pre-final3-20261203-165747.tgz`
- Previous container: `li-submission-prev2` (image `submission-final2`), stopped but kept
- Live check after the switch: 13/13, and the app shell serves `assets/index-Vx8zU360.js`

## Build fixes required for a clean container

Two real Dockerfile faults were found and fixed in this round. Without them a clean `docker build` failed before
the app could start:

1. `npm ci` runs `postinstall` (`scripts/copy-vision.mjs`) before the rest of the source is copied. The file is
   now copied before `npm ci`.
2. The final stage copied only `server` and `src/core`, but the server imports `src/growth/schema.ts` through
   `src/core/schema.ts`. The final stage now copies `src` and then overlays the built `src/runtime`.

The fixes are in `Dockerfile` on the public branch. This freeze rebuilt the image from that Dockerfile on the
server (`little-internet:submission-final2`), not by copying files into a running container. The app code and the
image now come from the same tree.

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

The previous container was stopped and renamed, not deleted; its volume `li-submission-data` is the same volume the
new container uses, so rolling back is a container swap:

```bash
ssh root@124.223.15.11
docker stop li-submission
docker rename li-submission li-submission-final3
docker start li-submission-prev2
# nginx still points at 127.0.0.1:18092, so no nginx change is needed
```

The pre-switch data backup is at `/root/little-internet-backups/li-submission-data-20261202-2158.tgz` (19 MB). To
restore the old Rowan directory inside the volume, copy `/data/archive/rowan-before-starry-20261202` back to
`/data/sites/rowan` and undo the `rowan`/`rowan-classic` rename in SQLite if that is ever wanted.

## What is still owner-only

- Upload the final MP4 to YouTube as a public video and paste the URL into Devpost.
- Keep the application free and reachable through the end of judging (2027-01-30 05:00 CST).
- The real camera/hand test and a real phone test, if the owner wants them in the submission. The final film uses a
  real mouse-mode capture, labelled `Drawn here with a mouse` / `Input: mouse`; it does not claim a real-hand pass.
