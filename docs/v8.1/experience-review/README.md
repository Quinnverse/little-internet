# V8.1 first playthrough review — evidence, not a verdict

This folder is the raw material for the Owner's review: fourteen screen recordings of the real app, driven by a real
browser (Playwright) through the actual UI. Every run starts from an empty profile — no saved home, no tour already seen,
no internal state poked. Nothing was cut: failures, dead waits and ugly frames are in the videos.

## How it was recorded

- `scripts/v81-playthrough.mjs` opens `http://localhost:5173/`, clicks and drags the real page, types real characters,
  scrolls, opens panels and closes them, and records the whole session (`recordVideo`).
- Every scenario gets a fresh browser context (new localStorage, new identity).
- A caption bar, a pointer dot and click ripples are injected into the page, so the video shows what was touched.
- `timeline.md` next to each video lists each action with the second it happened, at 1440×900 unless noted.
- mp4 files are encoded with `scripts/lib/png2mp4.swift` (macOS AVFoundation), because the ffmpeg bundled with
  Playwright has no H.264 encoder. The `.mp4` files are not committed to git (see `.gitignore`); the keyframe sheets and
  timelines are.

## What was recorded

| # | scenario | video | completed | page errors | input steps |
|---|---|---|---|---|---|
| 1 | `01-arrival` | 0.0s | yes | 0 | 0 |
| 2 | `02-home-camera` | 74.0s | yes | 0 | 0 |
| 3 | `03-decoration` | 45.7s | yes | 0 | 0 |
| 4 | `04-memories` | 118.2s | yes | 0 | 0 |
| 5 | `05-media` | 100.0s | yes | 0 | 0 |
| 6 | `06-boo` | 49.5s | yes | 0 | 0 |
| 7 | `07-gestures` | 52.4s | yes | 0 | 0 |
| 8 | `08-outdoor` | 57.4s | yes | 0 | 0 |
| 9 | `09-world-map` | 48.2s | yes | 0 | 0 |
| 10 | `10-bag-settings` | 49.9s | yes | 0 | 0 |
| 11 | `11-return` | 72.5s | yes | 0 | 0 |
| 12 | `12-website` | 43.4s | yes | 0 | 0 |
| 13 | `13-mirror` | 35.2s | yes | 0 | 0 |
| 14 | `16-phone` | 29.7s | yes | 0 | 0 |

`01-arrival` was captured before the duration fix, so its `timeline.json` says 0.0s; the video itself is complete.

## What the videos show (with the moment it happens)

| moment | scenario | what is wrong | why it matters |
|---|---|---|---|
| 0:38–0:55 | `08-outdoor` | the camera sits high above the avatar and looks almost straight down; the house roof fills the frame, the path is a thin strip | this is the Owner's "camera stuck above the head" complaint; walking out feels like controlling a map pin, not a person |
| 0:43–0:46 | `09-world-map` | the hand-drawn map is only the top half; the six places are white label cards under it, each printing "count n/a" when the presence server is not running | reads as a web page with an illustration, not as a game map; the "n/a" noise is louder than the place names |
| 0:29–1:39 | `04-memories` | the diary is a centred cream sheet (good), but the header block is empty for the first third of the page, and the ruled lines start halfway down | the page looks like a form with a blank margin, not like a notebook someone owns |
| 1:48–1:54 | `04-memories` | the album opens as a dark teal/orange gradient modal — a different design language from the paper diary, and from the room | two panels in the same house look like two different products |
| 0:14–0:24 | `16-phone` | on 390×844 the room is cropped to a dresser and a white strip; neither the avatar nor the room's shape is visible | a phone player cannot tell where they are |
| 0:12–0:20 | `02-home-camera` | a large blank white wall panel (the memory wall, empty) sits beside the window, brighter than anything else in the room | an empty white rectangle is the first thing the eye lands on |
| 1:02 | `02-home-camera` | the diary panel is correctly centred now, but its top-left corner still shows a browser-ish close "×" outside the paper | breaks the object illusion at the edge |

## What changed in this round (code)

- **Gesture root cause, fixed and proven.** `public/vision/wasm/*` is gitignored and only produced by `build:vendor`,
  so in dev Vite's SPA fallback answered `/vision/wasm/vision_wasm_internal.js` with `index.html` (200, text/html).
  MediaPipe executed HTML as a script, `self.ModuleFactory` stayed undefined, and the Owner saw
  `Hand tracking could not start: ModuleFactory not set.` Fixes: `postinstall/predev/prepreview` run
  `scripts/copy-vision.mjs` (idempotent, size+sha256, validates wasm magic, fails loudly); `vite.config.ts` serves
  `/vision/` with correct MIME and 404s missing files instead of falling back; `src/perception/assets.ts` pre-flights
  the files with real fetches and fails with an actionable message (mouse still works); worker mode only in production.
  Evidence: `docs/v8.1/evidence/gestures/` — `hand-probe-results.json` (14/14 pass, real palm photo played through a
  fake camera device), perf log, screenshots. This is *not* a real webcam test and is labelled as such.
- **Panels centred on desktop** (`.sheet` at 680×756, truly centred, dimmed blurred backdrop), paper-textured inputs,
  ruled-paper textareas, no stray white form boxes.
- **Hotspots always clickable** (they were hover/assist-only, which is why "tapping did nothing"), projected from a
  stable camera so they no longer jitter under the cursor, and `choose()` opens the panel immediately instead of waiting
  for the avatar to walk and sit.
- **World map redrawn as one hand-drawn SVG** (stars, pond, lanterns, dashed paths, trees, cottage, lawn flags, compass).
- **Boo's promise rewritten to match the real data flow**: private entries stay on the device, only published pages are
  copied to the server; Boo can search what you wrote, not "remember everything forever".

## What is still not done (and is in the spec)

Character redesign (three looks rendered and compared in `.e2e-ui/people-tuned.png` and `.e2e-ui/doll-row.png`; the
procedural doll is built in `src/room3d/doll.ts` but **not wired in yet**), outdoor pitch/tilt and reset, map wooden
signs, unified album/computer panels, arrival ceremony with key and doorplate, website template families, bag growth in
3D, two-browser friend/gift flow, phone HTTPS and framing, performance grading, Kiro evidence and deploy/rollback notes.
