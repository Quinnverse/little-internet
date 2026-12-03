> **Historical pack (v8.2).** The current Kiroween submission is documented in
> [`docs/final-cut/`](../final-cut/README.md). This folder is kept for provenance; the film path and test counts in it
> are older than the deployed final cut.

# Submission pack

Everything a judge needs, in the order they will look for it.

## The links

| | |
|---|---|
| Live app | https://preview-little.quinnverse.tech |
| A published home | https://preview-little.quinnverse.tech/@my-the-book-nook-0a397fd4/ |
| Film | `docs/v8.2/final-film/v3/Little-Internet-Film-v3.mp4` (2:52, 1280×720, narrated, recorded against the live domain) |
| Captions | `docs/v8.2/final-film/v3/Little-Internet-Film-v3.srt` |
| Shot list | `docs/v8.2/final-film/v3/shot-list.md` |
| Devpost copy | `docs/submission/devpost.md` |
| Deploy notes | `docs/v8.2/DEPLOY.md` |

## Proof, claim by claim

| claim | how it was checked | where |
|---|---|---|
| The app runs publicly over HTTPS | `curl -I` on the live URL → 200 | live |
| Publish works from the real UI | demo home → atelier → Publish → "Published at …" | live |
| A visitor can open a published home | anonymous `curl` of `/@my-the-book-nook-5677bcfe/` → 200, `<title>The Book Nook` | live |
| A private entry never reaches the public site | that private entry is absent from the published HTML and from `/site.json` (4 public posts, not 5) | live |
| Presence works over TLS | `wss://…/presence` join → `{"t":"welcome","room":"hill"}` | live |
| On-device models are served by the app | `/vision/…/face_landmarker.task` and `hand_landmarker.task` → 200 | live |
| Data survives a restart | `docker restart li-final-4331` → same site still 200, `{"status":"ok","sites":1}` | live |
| The export runs from a folder | ZIP → unzip → `file://…/index.html` renders the whole keepsake home with no server | film 2:16–2:32 |
| Private content is structurally excluded | `web-privacy.pbt`, `export-independence`, `portability.pbt` | `npm test` |
| The whole suite is green | 54 files, 706 tests | `npm test` |
| The spec trail is real | `.kiro/specs/final-polish` and the other eleven specs; the film reads them off disk | `.kiro/` |

## The eight points, and where each one stands

1. **Gesture magic** — ribbon shader, layered bursts, framing, tamed flash: done. Real hand footage:
   not filmed, not faked (see `devpost.md`).
2. **Personal website** — `keepsake` style end to end: done; other looks untouched.
3. **Digital ownership** — export, offline open, private excluded, survives reload: done.
4. **Interior light** — exposure, lamp, bloom retuned; the Boo card now leaves on its own 6 s after
   the day's list is finished.
5. **Character** — eyes, lower lid, brows, blush, face fill: done; front view captured from the
   live build at `/tmp/li_face/02-mirror.png`. Walking and sitting exist in `avatar.ts` /
   `interaction.ts` but were not captured on camera.
6. **UI** — archive, publish sheet, computer menu, guide: done within the "don't redesign what the
   film never shows" rule.
7. *(no item 7 in the brief)*
8. **Online** — live URL, HTTPS, WSS, models, persistence, publishing, anonymous visitor: done;
   phone camera and non-mainland access: not tested.

## Known limits

- One host, one certificate (`preview-little.quinnverse.tech`, Let's Encrypt, auto-renew). No second
  region, no failover.
- The film's gesture beats are the app's real input path driven by synthetic events. They are never
  presented as camera footage; there is no human hand in this submission.
- `keepsake` is the only look that reached award polish.
