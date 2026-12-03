# Little Internet

**The internet used to feel like a place. Let's make it feel like home again.**
A cosy 3D world where your personal homepage is a house you live in, and a website you can take with you.

Kiroween 2026, **Resurrection** category. What comes back is the **GeoCities-era personal homepage**: a plot of
the web you decorate by hand and own, with a guestbook, friend links, 88×31 badges and a **webring** you walk without
an algorithm.

> **Superseded for the Kiroween submission.** This branch holds the window-flicker fix and the starlight/feel work.
> It is **not** what is deployed: the deployed source is
> [`final-cut/submission`](https://github.com/Quinnverse/little-internet/tree/final-cut/submission), which cherry-picks
> those commits on top of the final docs, the 409 address handoff and the visitor entry.
> Live: https://preview-little.quinnverse.tech. The older v8/game-world notes below are kept for history and are not
> the submission copy.

![Home on a phone](docs/screens/home-phone.png)
![Web Atelier on a phone](docs/screens/atelier/atelier-phone-drawer.png)

## Three pillars

1. **Resurrection.** Revive the GeoCities-style personal site: hand-decorated, owned by its author, with a guestbook,
   badges and a webring. The site is generated as an independent static website that runs without us.
2. **Experience.** A cosy 3D game world for experiencing a personal homepage. Your home is a room you walk around in,
   with a person who sits, lies down and uses the furniture. Outside are a yard, a plaza, a lantern garden, an exercise
   lawn and a star hill.
3. **Interaction.** Real hand gestures (through the camera, only if you turn it on) to make starlight and fireworks and
   to catch fireflies. Every gesture also works with a mouse, touch or keyboard.

## The loop we are building

1. Enter your own home.
2. Make a star or firework piece with hand gestures.
3. Collect it and place it in the room.
4. Add it to your personal website.
5. Publish.
6. Export an independent static site.

Where each step stands today (checked against the code; details in [docs/submission/DEMO_SCRIPT_3MIN.md](docs/submission/DEMO_SCRIPT_3MIN.md)):

| Step | State |
|---|---|
| Enter your own home | Built (doorstep first run, walk in) |
| Make starlight and fireworks with hands | Built; hand tracking tested only with synthetic hand data. Pointer, touch and keyboard paths work without a camera |
| Collect and place it | **Partly built.** Caught fireflies earn a jar lamp you place in the room. A starlight or firework piece itself cannot be kept as an object yet; "Keep this wish" saves the wish text as a private entry |
| Add it to the website | Built for entries and their keepsake objects (Memory collection component). Not built for a firework piece |
| Publish | Built (needs the Node server) |
| Export an independent static site | Built (website ZIP, checked by an independence test) |

## What is in the repository

- **Home** (3D room): tap or walk to the diary, the answering machine, the shelf, the record player, the computer, the
  door. The owner walks to the furniture and sits, lies down, or takes a book before the panel opens. Five animated
  people to choose from at the hall mirror.
- **World:** home, yard, plaza, lantern garden, exercise lawn and star hill, with a map. The public places have
  real-time presence over a WebSocket (anonymous "Guest" names by default, wave, heart, cheer, shared lanterns).
- **Hand play:** *Starlight* (draw with a finger or pinch, gather light with a fist, release it as a firework, hold a ball
  of stars with two hands, make a heart) and *fireflies* (catch, carry and keep in a jar). Three of them make a jar lamp.
- **Rhythm rings** on the lawn: a beat game with no camera, no score and no failing.
- **Coming back:** the home greets you with only true lines (time since last visit, a date you wrote, a post from a year
  ago). No streaks, nothing "missed".
- **Journal:** the same entries as a plain, searchable list.
- **Web Atelier** decorates the website: add, remove, drag to reorder and resize components (Welcome, About, Diary,
  Photo gallery, Bookshelf, Memory collection, Audio welcome, Boo, Guestbook, Cool links, Webring, 88×31 badge, Text,
  Image/GIF, Stickers, Dividers, Under construction); change background colour, tiled patterns or an uploaded image,
  fonts, colours, borders, corners, shadows; add pages; set favicon and a scrolling welcome banner; undo/redo; desktop
  and phone preview; save a draft; publish when ready. Layout is a responsive column grid, so a site cannot overflow a
  phone screen. Starter styles: Retro Internet, Scrapbook, Literary Journal, Blank Canvas.
- **Webring:** Prev / Next / Random link real published homes in join order (`/ring/`), with no ranking. Make your own
  88×31 badge (a real PNG with copyable HTML).
- **Demo homes:** three published demo homes with fictional owners, each a different style, plus a private copy you can
  decorate. They use the same data model, editor, publisher and renderer as yours.

| Demo home | Owner (fictional) | Website | Room |
|---|---|---|---|
| The Book Nook | a reader who keeps notes | Literary: serif, long reading, bookshelf | sage walls, walnut floor, bookcase |
| Somewhere by the Sea | a slow traveller | Scrapbook: paper, tape, polaroids, postcards | villa, sky walls, daylight |
| The Midnight Internet | a hobbyist who hand-makes a homepage | Retro: tiled sky, window frames, badges, guestbook, webring | plum walls, checker floor, night |

On a new browser, the first screen is the doorstep of your home. The link at the bottom ("I already have a home, or show
me a demo") leads to the demo homes, to **Try a demo home** and to restoring a backup. A demo copy lives on your device
and has a different address, so it cannot overwrite the public demos.

## Privacy principles

- **Camera and microphone only with your consent.** They are off until you press a visible button. While on, a camera
  indicator and a Stop button stay visible, and stopping releases the stream. Video frames are analysed in memory and
  are not stored or uploaded. The hand-tracking model and its WebAssembly are served from this app, not a CDN.
- **Nothing public without an explicit opt-in.** Every entry, recording and keepsake starts private. Publishing is
  always a deliberate act. Hidden components are never published, and the diary component shows only public entries.
  How many fireflies you caught, your chosen person, and your last visit stay on your device.
- **Anonymous by default.** In public places, others see "Guest" and a few letters. Showing your home's title is a
  per-device opt-in. Position and emotes are shared in a place; video, hands, faces and private data are never sent.
  Walking into a public place connects you to that place's room; there is no separate prompt before that.
- **No streaks, no push.** No streaks, timers, penalties for absence, notifications, visitor counters or accounts. A
  presence count is the number of open connections and nothing else.
- **Close the Door** deletes the published copy from the server: page, media, RSS, guestbook and webring entry. It cannot
  recall copies others already downloaded, and the app says so.
- Published pages are served in a CSP `sandbox`, so a user's site cannot read the editor's data or keys. No user-written
  HTML, JavaScript or iframes (video embeds are limited to YouTube/Vimeo ids).

Rules that apply when changing the code live in `.kiro/steering/` (`security.md`, `human-internet.md`, `v8-world.md`).

## Run it locally

Needs Node 22 (the server runs TypeScript directly with `node server/index.ts`).

```bash
npm install
npm run build              # copies the vision files, builds the visitor runtime, typechecks, builds the app into dist/
npm run server             # app + publishing + webring + presence on http://localhost:8787
SERVER=http://localhost:8787 KEYS=./data/demo-keys.json node scripts/seed-demo.mjs   # optional: publish the 3 demo homes
```

`npm run dev` starts the Vite dev server instead. Publishing, the webring and presence need `npm run server`.
Environment variables the server reads: `PORT` (default 8787), `DATA_DIR` (default `data`), `APP_DIR` (default `dist`),
`HOST`, `PUBLIC_BASE_URL`, `TRUST_PROXY`.

Deploying the V8 preview to a server is done with `deploy/v8ctl.sh`; the commands and what has and has not been checked are
in [docs/v8/DEPLOY.md](docs/v8/DEPLOY.md). **It has never run on a real server.** The older v7 deployment notes are in
[deploy/README.md](deploy/README.md).

## Test it

```bash
npm test                   # unit and property tests (vitest --run)
npm run typecheck          # tsc
npm run check:export       # an unpacked export served by a bare static server, every link crawled
npm run e2e:atelier        # builds, starts the server and a static host, drives headless Chromium
                           # first time: npx playwright install chromium
BASE=http://localhost:8787 node scripts/e2e-browser.mjs   # cross-browser smoke (BROWSER=webkit|firefox|chromium)
BASE=http://localhost:8787 node scripts/presence-proof.mjs   # multiplayer protocol check against a running server
BASE=https://your.host node scripts/live-check.mjs        # acceptance check of a deployment
```

What the tests do and do not show:

- Unit and property tests run in Node. The last full-suite count recorded is in [docs/v8/STATUS.md](docs/v8/STATUS.md);
  this README does not repeat it because it changes with every commit.
- Browser checks run in **headless Chromium with software rendering and synthetic input** (a test-pattern camera and
  hand landmarks generated by the test). They are not a real GPU, phone, camera, hand, Safari or human play.
- Some older scripts (`e2e-check.mjs` and others) are known to be stale or were not re-run on this branch. The list is in
  [docs/v8/STATUS.md](docs/v8/STATUS.md) and [docs/v8/KNOWN_ISSUES.md](docs/v8/KNOWN_ISSUES.md).
- The real-device checklist is [docs/REAL_DEVICE_CHECKLIST.md](docs/REAL_DEVICE_CHECKLIST.md). None of it has been run.

## Status

| Area | State |
|---|---|
| Automated tests | Unit, property and headless-browser only. Counts and per-area results: [docs/v8/STATUS.md](docs/v8/STATUS.md), [docs/acceptance-matrix.md](docs/acceptance-matrix.md) |
| Real phones, real GPU, real camera, Safari | **Not tested** |
| Real users, human play | **Not tested** |
| Production / preview server | **Not deployed** |
| Kiro | Specs, steering, hooks and property tests are in `.kiro/`. What the repository does and does not prove about Kiro use: [docs/v8/KNOWN_ISSUES.md](docs/v8/KNOWN_ISSUES.md) |
| Figma | Not updated |
| Chinese strings | Written without a native review |
| Not built | Pixel World and Midnight Garden site styles; a separate 3D-only export (the public 3D home is inside the website ZIP); voice guestbook; keeping a starlight or firework piece as an object; growth, weather and other changes while you are away |

## 3D assets

- **People:** five animated people from KayKit Adventurers (CC0, Kay Lousberg), with weapons and hats removed and the
  animations cut down. A capsule figure stays as the fallback if the files do not load.
- **Furniture:** the armchair, floor lamp, stool, cactus, bed and couch are KayKit Furniture Bits (CC0). The rest of the
  room's objects, the pet and both houses are low-poly models written in **Blender from code**
  (`assets/blender/build_props.py`); the app falls back to objects drawn in code (`src/room3d/builders.ts`) if a model is
  missing. This mix of two modelling sources is visible in the room and is listed as a known issue.
- **Outdoors:** built from primitives and a procedural grass texture, with no image or model files. It looks low-poly.
- **Sound:** synthesised in the browser; no audio files.
- **No AI-generated model ships.** An earlier Hunyuan3D-2 experiment output was removed because that model's licence
  excludes the EU, UK and South Korea.
- Pixel stickers, demo photos and 88×31 badges are drawn in code (`src/core/pixels.ts`, `src/demo/`).

## Layout

```
src/core/       pure TypeScript: schema, design model, privacy projection, renderer, CSS, ZIP, RSS, keeps, welcome, presence protocol
src/editor/     the app: commands, store, i18n, UI (ui/), Web Atelier (ui/atelier/), presence client
src/room3d/     Three.js home, outdoor places, people, camera, asset registry (assets.ts), pet, props
src/perception/ camera, hand tracking, starlight, fireflies, gestures (MediaPipe, served locally)
src/world/      the place graph (home, yard, plaza, garden, lawn, hill)
src/runtime/    scripts shipped inside published sites
src/demo/       the three demo homes + seeding        server/    publish, door, webring, guestbook, presence
tests/          unit, property and server tests        scripts/   e2e, presence proof, live check, seeding, asset pipeline
deploy/         Docker, nginx, v8ctl.sh                 docs/      status, art bible, licences, submission drafts
.kiro/          steering, specs (including v8-world), hooks
```

## Documents

- [docs/v8/STATUS.md](docs/v8/STATUS.md): what was done on this branch and how each item was checked
- [docs/v8/KNOWN_ISSUES.md](docs/v8/KNOWN_ISSUES.md): unfinished work and limits
- [docs/v8/ART_BIBLE.md](docs/v8/ART_BIBLE.md): what the art looks like and the rules for adding to it
- [docs/v8/DEPLOY.md](docs/v8/DEPLOY.md): the preview deployment
- [docs/submission/devpost.md](docs/submission/devpost.md) and [docs/submission/DEMO_SCRIPT_3MIN.md](docs/submission/DEMO_SCRIPT_3MIN.md): competition drafts
- [docs/kiro-log.md](docs/kiro-log.md) and [docs/KIRO_TASKS.md](docs/KIRO_TASKS.md): how Kiro was used, as recorded

## Licence

MIT, see [LICENSE](./LICENSE). Third-party licences and asset provenance: [docs/LICENSES.md](docs/LICENSES.md).
