# Little Internet

**The internet used to feel like a place. Let's make it feel like home again.**

A cosy 3D world where a personal homepage is a house you live in, and a website you can take with you.

Kiroween 2026 · **Resurrection** · [Live app](https://preview-little.quinnverse.tech) ·
[Devpost copy](docs/final-cut/DEVPOST.md) · [Final-cut index](docs/final-cut/README.md)

> **Submission branch.** This is `final-cut/submission`, not the old `v8/game-world` preview. The head of this branch
> is the code built into `little-internet:submission-final3` and running at the live URL below. The merged build adds
> the window-flicker fix, the longer starlight ribbon and the first-visit Star Hill guide on top of the final cut.
> The live app was re-deployed on 2026-12-03 and passed the live checks. The old preview at `022cd21` is no longer what
> this branch describes.

## What it is

Little Internet revives the GeoCities-era personal homepage: a plot of the web you decorate by hand and own, with a
guestbook, friend links, 88×31 badges and a webring you walk without an algorithm. It is also a place: a small cabin at
night, a hill under the stars, and a ghost called Boo.

The loop is deliberately small:

1. Enter your own home.
2. Draw a star on Star Hill with a mouse, a finger, or a hand in front of the camera.
3. Keep the print; Boo carries it home and hangs it on your wall.
4. Put it on your personal website in the Web Atelier.
5. Publish it at a real address.
6. Export the whole site as plain files, including the 3D room, and open it without Little Internet behind it.

### The room and the world

- A 3D room with a CRT, a lamp, a window onto the hill, a record player, a shelf and a diary. You walk to the furniture,
  sit, lie down, or take a book before the panel opens. Five animated people can be chosen at the hall mirror.
- Outside: a yard, a plaza, a lantern garden, an exercise lawn and Star Hill, with a map. Public places have anonymous
  real-time presence over a WebSocket (wave, heart, cheer, shared lanterns).
- **Hand play:** draw with a finger or pinch, gather light with a fist, release it as a firework, hold a ball of stars
  with two hands, make a heart. Every gesture also works with a mouse, touch or keyboard. A pill on Star Hill says
  whether the last input was a camera hand, mouse, touch or pen, so a recording cannot be mistaken for something it is
  not.
- **Journal:** everything starts private. You choose, entry by entry, what visitors may see.
- **Web Atelier:** add, remove, drag to reorder and resize components; change colours, fonts, backgrounds, borders,
  shadows; add pages; set a favicon and a scrolling welcome banner; undo/redo; desktop and phone preview; save a draft;
  publish. The **Starry Cabinet** starter style (night sky, gold hairlines, framed plates) is what a new home starts
  with.
- **Webring:** Prev / Next / Random link real published homes in join order (`/ring/`), with no ranking. Make your own
  88×31 badge as a real PNG with copyable HTML.
- **Take it away:** “Move my home” downloads a ZIP of plain files. Unzip it anywhere and open `index.html` with no
  Little Internet server; the 3D room and the diary still work.

## Live

| | |
|---|---|
| App | **https://preview-little.quinnverse.tech** |
| The Book Nook | https://preview-little.quinnverse.tech/@the-book-nook/ |
| Somewhere by the Sea | https://preview-little.quinnverse.tech/@somewhere-by-the-sea/ |
| The Midnight Internet | https://preview-little.quinnverse.tech/@the-midnight-internet/ |
| Rowan, Starry Cabinet | https://preview-little.quinnverse.tech/@rowan/ |
| Source | https://github.com/Quinnverse/little-internet, branch `final-cut/submission` (MIT) |

The three demo homes are fictional, use the same data model, editor, publisher and renderer as a real home, and are
listed in the webring. Rowan is the Starry Cabinet showcase; `@rowan-classic` keeps the earlier cream-coloured page for
provenance and is not in the ring.

## What was verified

| Area | Result |
|---|---|
| Real GPU, real Chrome, full flow | **24/24** on an Apple M4; Chrome reported `ANGLE Metal Renderer: Apple M4` (not SwiftShader); p50 33.3 ms, p95 50.1 ms |
| Flow covered | first run, room, Star Hill, keep + hang, journal privacy, publish, visitor page, friend badges, webring, ZIP export, private-marker scan, offline `file://` page, offline 3D frame, no platform requests from the export |
| Live HTTPS | **13/13** read-only checks; three demo homes and Rowan return 200; HSTS, `X-Content-Type-Options`, `Referrer-Policy` present |
| WebSocket | `wss://preview-little.quinnverse.tech/presence` answered `welcome` and `pong` |
| Offline ZIP | opened from a folder in a fresh Chrome; 1280×800 WebGL frame with 575 sampled colours and 4,096 opaque samples; zero HTTP requests |
| Starry Cabinet tests | 14 tests written first, failed, then passed; a mutation adding an external `url(...)` turned the safety test red and was reverted |

**Not verified, and not claimed:** a real hand in front of a real camera (the entry point and filters exist; the film
uses a real mouse-mode capture, labelled `Drawn here with a mouse`, for the Star Hill beat, not a real-hand pass), a
real phone (390 px checks are browser emulation), Safari and Firefox, and access from inside mainland China. The
narration is a synthetic Piper voice; the music is generated in code.

Known issues and their user impact are listed in [docs/final-cut/KNOWN_ISSUES.md](docs/final-cut/KNOWN_ISSUES.md).

## Run it locally

Needs Node 22 and a modern browser with WebGL.

```bash
npm ci
npm run build              # copies the vision files, builds the visitor runtime, typechecks, builds the app into dist/
npm run server             # app + publishing + webring + presence on http://localhost:8787
```

To seed the three demo homes:

```bash
SERVER=http://localhost:8787 KEYS=./data/demo-keys.json node scripts/seed-demo.mjs
```

`npm run dev` starts the Vite dev server. Publishing, the webring and presence need `npm run server`.

Environment variables: `PORT` (default 8787), `DATA_DIR` (default `data`), `APP_DIR` (default `dist`), `HOST`,
`PUBLIC_BASE_URL`, `TRUST_PROXY`.

The submission container is described in [docs/final-cut/DEPLOY.md](docs/final-cut/DEPLOY.md); rollback is a
container swap to `li-submission-prev`, with a data backup taken before the switch.

## Test it

```bash
npm test                    # unit and property tests
npm run typecheck           # tsc
npm run check:export        # an unpacked export served by a bare static server, every link crawled
npm run e2e:atelier         # builds, starts the server and a static host, drives headless Chromium
scripts/final-cut/verify.sh # real GPU end-to-end, 24 checks, about 6 minutes
```

A real-hand test protocol is in [docs/final-cut/HAND_TEST.md](docs/final-cut/HAND_TEST.md). It has not been run by a
human yet; the entry is `scripts/mac-hand-test.sh`.

## Kiro

The repository is spec-first. `.kiro/specs/` has thirteen specs, `.kiro/steering/` five files and `.kiro/hooks/` five
hooks. This round ran in **Kiro Web**, which the 2026 Kiroween rules explicitly allow.

The Starry Cabinet work is traceable as files, not as a staged screen recording:

1. `.kiro/specs/starry-cabinet/requirements.md` — five requirements, written before the code.
2. `design.md` — the files that change and the evidence each requirement needs.
3. `tests/starry-style.test.ts` — written first, failed, then passed (14 tests); a mutation adding an external `url(...)`
   turned the safety test red and was reverted.
4. Commit `3f78353` — implementation in 10 files, 454 insertions; follow-ups in `15ba65d`; final cut `5263eac`.
5. `scripts/final-cut/verify.sh` — the real-time end-to-end script, now 24 checks.

The film’s Kiro card reads those files from the repository when it is built. It is **not** a recording of Kiro IDE; the
session ran in Kiro Web and its transcript lives in the owner’s account. See
[docs/final-cut/KIRO_EVIDENCE.md](docs/final-cut/KIRO_EVIDENCE.md).

## Privacy principles

- **Camera and microphone only with consent.** They are off until a visible button is pressed. A camera indicator and a
  Stop button stay visible; stopping releases the stream. Frames are analysed in memory and are not stored or uploaded.
  The hand-tracking model and its WebAssembly are served by the app, not a CDN.
- **Nothing public without an explicit opt-in.** Every entry, recording and keepsake starts private. Publishing is a
  deliberate act. Hidden components are never published; the diary component shows only public entries.
- **Anonymous by default.** In public places others see “Guest” and a few letters. Showing a home’s title is a
  per-device opt-in. Position and emotes are shared in a place; video, hands, faces and private data are never sent.
- **No streaks, no push, no accounts.** No timers, penalties for absence, notifications, visitor counters or accounts. A
  presence count is the number of open connections and nothing else.
- **Close the Door** deletes the published copy from the server (page, media, RSS, guestbook, webring entry). It cannot
  recall copies others already downloaded, and the app says so.
- Published pages are served in a CSP `sandbox`, so a user’s site cannot read the editor’s data or keys. No user-written
  HTML, JavaScript or iframes; video embeds are limited to YouTube/Vimeo ids.

## 3D assets and licences

- **People:** five animated people from KayKit Adventurers (CC0, Kay Lousberg), weapons and hats removed, animations cut
  down. A capsule figure is the fallback.
- **Furniture:** armchair, floor lamp, stool, cactus, bed and couch from KayKit Furniture Bits (CC0). The rest of the
  room, the pet and both houses are low-poly models written in Blender from code (`assets/blender/build_props.py`), with
  code-drawn fallbacks (`src/room3d/builders.ts`).
- **Outdoors:** primitives and a procedural grass texture, no image or model files.
- **Sound:** synthesised in the browser; no audio files.
- **No AI-generated model ships.** An earlier Hunyuan3D-2 output was removed because that model’s licence excludes the
  EU, UK and South Korea.
- Pixel stickers, demo photos and 88×31 badges are drawn in code (`src/core/pixels.ts`, `src/demo/`).

MIT for the project. Third-party licences and provenance: [docs/LICENSES.md](docs/LICENSES.md).

## Layout

```
src/core/       schema, design model, privacy projection, renderer, CSS, ZIP, RSS, keeps, welcome, presence protocol
src/editor/     app, commands, store, i18n, UI, Web Atelier, presence client
src/room3d/     Three.js home, outdoor places, people, camera, asset registry, pet, props
src/perception/ camera, hand tracking, starlight, fireflies, gestures (MediaPipe, served locally)
src/world/      place graph (home, yard, plaza, garden, lawn, hill)
src/runtime/    scripts shipped inside published sites
src/demo/       the three demo homes and seeding
server/         publish, door, webring, guestbook, presence
tests/          unit, property and server tests
scripts/        e2e, presence proof, live check, seeding, asset pipeline, final-cut film
deploy/         Docker, nginx, v8ctl.sh
docs/           status, art bible, licences, submission drafts, final-cut evidence
.kiro/          steering, specs, hooks
```

## Documents

- [docs/final-cut/README.md](docs/final-cut/README.md) — final-cut index and status
- [docs/final-cut/DEPLOY.md](docs/final-cut/DEPLOY.md) — live deploy, backup and rollback
- [docs/final-cut/KNOWN_ISSUES.md](docs/final-cut/KNOWN_ISSUES.md) — what is not verified, and the rough edges
- [docs/final-cut/KIRO_EVIDENCE.md](docs/final-cut/KIRO_EVIDENCE.md) — Kiro Web evidence
- [docs/final-cut/RULES_CHECK.md](docs/final-cut/RULES_CHECK.md) — 2026 rules check
- [docs/final-cut/DEVPOST.md](docs/final-cut/DEVPOST.md) — submission copy
- [docs/final-cut/HAND_TEST.md](docs/final-cut/HAND_TEST.md) — real-hand protocol
- [docs/final-cut/RECORDING_CHECKLIST.md](docs/final-cut/RECORDING_CHECKLIST.md) — how the film was recorded
- [docs/LICENSES.md](docs/LICENSES.md) — third-party licences

## Licence

MIT, see [LICENSE](./LICENSE).
