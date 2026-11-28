# V8 status (branch `v8/game-world`)

Baseline: `v7/refined-home` at `d3c68b7`. Fallback: that branch is untouched. Nothing here has been deployed.

Everything below was checked in this sandbox: headless Chromium with SwiftShader (software rendering), a synthetic
test-pattern camera, a local server, `page.emulateNetworkConditions` for 10 Mbps. **None of it is a real phone, a real
GPU, a real webcam or Safari.** Where a number comes from this setup it says so.

## Done and checked

| Item | What changed | How it was checked |
|---|---|---|
| One world clock (`src/core/worldclock.ts`) | HUD clock, 3D light, window pane and Settings chips read one source. Night thresholds unified (the scene used 18:00, the room light 20:00). Decorate's light chips no longer get ignored by a pinned period. | 7 unit tests. Browser, all three demo homes: Midnight reads `23:40 late night`, night scene, `Midnight` selected (before: `15:10 afternoon` over a night window with `Local time` selected). |
| Doorstep first run (`Arrival.tsx`) | A new home opens outside the house at night with Boo at the door. One action opens the door and the camera walks in. Optional doorplate for the name. The old form is one link away. Existing homes skip it. Reduced motion skips the choreography. | Browser, phone 390 px and desktop 1440 px: full run from first paint, through the door, to a created home with the typed name. With the browser date set to 15:55, 18:30 and 22:10, the door, the room and the HUD agree. |
| Hand-tracking loading (`src/perception/assets.ts`) | Engine and model download once, in parallel, with real byte progress. The model is handed to MediaPipe as bytes, so a GPU-to-CPU fallback or a restarted camera never downloads it again. Downloads start on the button press, concurrently with the permission prompt. Idle prefetch once the room is up (skipped on saveData, 2G/3G, cellular). Production URLs are `vision/<content hash>/` with `Cache-Control: immutable`. | See numbers below. |

### Loading numbers (10 Mbps emulated, service worker blocked, headless, local server)

| Case | Click "Use camera" to hand graph ready |
|---|---|
| Before: files fetched only after the click | 11.9 s (11.4 MB on the wire) |
| After: user clicks right after the room appears (prefetch half done) | 9.1 s |
| After: user waits 14 s, prefetch finished | 1.2 to 1.6 s |
| After, service worker on, after a reload | 1.2 to 1.5 s, 0 bytes on the wire |

Not improved: about 5 s from "graph ready" to the first inference in this environment. It runs on the CPU delegate
under software rendering. Whether it is as slow on a phone GPU is **unknown**. The blank-frame warm-up moves that cost
before "camera on", it did not make it smaller here.

Correction to earlier claims: the service worker already cached `/vision/` (by content digest) before this branch, and the
server already answered conditional requests for `.task` with 304 (checked with curl). `docs/v5/REPORT.md` says
otherwise and is out of date on that point.

## Known failures and flakes, not fixed

- `scripts/e2e-browser.mjs`: "tapping the computer opens the CRT menu" fails. v7 changed the 3D computer to open the
  `desktop` panel, so the `.crt-item` selector is stale. Not caused by V8.
- `tests/cross-view.pbt.test.ts` B4 takes about 30 s alone against a 30 s limit and times out when the full suite runs
  in parallel in this sandbox. Passes alone.
- 13 scripts that started from the old first screen got one extra step (click the "show me a demo" link). Only
  `e2e-browser.mjs` was run afterwards. The other 12 are **not re-run**.

## Not started or not done (no claim of progress)

Four-item dock and a full feature directory; notebook diary and other per-object interfaces; default camera and
foreground occlusion; mirror and wardrobe in the house; star-light and particle gestures, shadow theatre, fog glass
writing; return-visit changes and the demo clock; memory cloud; advent calendar; Together Space; public spaces and
presence; independent HTTPS preview; real-device measurements; the V5.2 regression matrix; README, REPORT and
DEMO_SCRIPT updates; Kiro development log for this branch.

## Needs the owner

A real phone (iPhone and Android) to measure gesture load time, frame rate and recognition. A target HTTPS host for the
preview deployment (none was available from here).
