# V8 status (branch `v8/game-world`)

Baseline: `v7/refined-home` at `d3c68b7`. That branch is untouched and is the rollback. Nothing here is deployed.

Everything below was checked in this sandbox: headless Chromium with SwiftShader (software rendering), a synthetic
test-pattern camera, synthetic hand landmarks, a local server, emulated 10 Mbps for network numbers. **None of it is a
real phone, a real GPU, a real webcam, a real hand, or Safari.** Where a number comes from this setup it says so.

## Done and checked

| Item | What changed | How it was checked |
|---|---|---|
| One world clock (`src/core/worldclock.ts`) | HUD clock, 3D light, window pane and Settings chips read one source. Night thresholds unified. Decorate's light chips no longer get ignored by a pinned period. | 7 unit tests. Browser, three demo homes: Midnight reads `23:40 late night`, night scene, `Midnight` selected (before: `15:10 afternoon` over a night window with `Local time` selected). |
| Doorstep first run (`Arrival.tsx`) | A new home opens outside the house, light on, Boo at the door. One action opens the door and the camera walks in. Optional doorplate. The old form is one link away. Existing homes skip it. | Browser, phone and desktop, full run to a created home with the typed name. Browser date set to 15:55, 18:30 and 22:10: door, room and HUD agree. |
| Hand-tracking loading (`src/perception/assets.ts`) | Parallel, shared, byte-progress downloads. Model passed as bytes (no second download on a GPU to CPU fallback). Idle prefetch (skipped on saveData, 2G/3G, cellular). Content-hashed `immutable` vision files. | Numbers below. |
| Starlight hand play (`src/perception/starlight.ts`, `NightWindow`) | Finger or pinch draws; a fist gathers light that grows with the hold; opening it launches a rocket aimed by the fist's motion and a firework sized by the charge; two hands hold a ball of stars sized by their distance; a held two-hand heart draws a heart. A vanished hand lifts the pen. Keyboard: hold Space then release. Double click for a firework. | 12 unit tests on synthetic landmarks. Browser: synthetic landmarks through the real controller and renderer, screenshots of each stage. **Not a real hand.** |
| Four-place navigation (`Nav.tsx`) | Dock is Home, Decorate, Bag, World; each opens a tray; "All features" lists all 21 destinations with a line each. Website is World > My website; the 3D computer still opens the desktop. | Screenshots, phone night and desktop day. `e2e-browser` 17/17. |
| Test speed | B4: 29.95 s to 0.4 s, P7: 90 s to 19 s by comparing bytes with `Buffer.compare` instead of `toEqual` on typed arrays. No timeout raised. | Mutation check: injecting a random byte into `index.html` makes B4 fail. Full suite 238/238. |
| Preview deployment | `deploy/compose.v8.yaml`, `deploy-v8.sh`, `rollback-v8.sh`, `docs/v8/DEPLOY.md`: own names (li-v8, port 18091), nothing shared with v3. | Scripts parse (`bash -n`). **Never run**: no container runtime here. |

### Loading numbers (headless, 10 Mbps emulated, service worker blocked, local server)

| Case | Click "Use camera" to hand graph ready |
|---|---|
| Before: files fetched only after the click | 11.9 s (11.4 MB on the wire) |
| After: click right after the room appears (prefetch half done) | 9.1 s |
| After: user waits 14 s, prefetch finished | 1.2 to 1.6 s |
| After, service worker on, after a reload | 1.2 to 1.5 s, 0 bytes on the wire |

### Where the rest of the time goes (headless, software GL, 8 cores)

With everything cached: permission 0.3 s, video 0.4 s, then **about 4 to 7 s inside `createFromOptions`** (WASM compile,
model parse, delegate start, including the failed GPU attempt before the CPU fallback), then 0.3 to 2.6 s for the first
inference. In a bare page with no 3D room, the same machine runs the hand model on the CPU delegate in **30 ms per frame**
(88 ms first), and on the software-GL "GPU" delegate in 250 ms per frame (2087 ms first). With the room open the average
tick is about 2.8 s: the room's software rendering and MediaPipe compete for the same CPU. **This is a property of this
sandbox. On a phone GPU it will be different, and it is not measured.** A 320 px input was tried and made no difference,
so it was removed. Not tried: Worker-based inference, adaptive frame rate, a smaller or different model.

Correction to earlier claims: the service worker already cached `/vision/` (by content digest) before this branch, and the
server already answered conditional requests for `.task` with 304 (curl). `docs/v5/REPORT.md` says otherwise and is out of
date on that point.

## Scripts and tests after the first-screen and navigation changes

13 scripts began from the old first screen. They now click the "show me a demo" link first, and use
`scripts/lib/nav.mjs` to reach Write, Journal, Decorate, Website, Atelier, Letters and Settings.

| Script | Result |
|---|---|
| `e2e-browser.mjs` (Chromium, phone viewport, demo homes seeded first) | 17/17. Fixed two stale expectations: the 3D computer opens the desktop in v7, and the dock Website opened the old menu. |
| `e2e-check.mjs` (full 2.0 scenario, `bash scripts/e2e.sh`) | 15 of 17 checks, then stops. Stale in v7: the room has no "export" hotspot, rotate buttons moved into the menu (both fixed); still failing: "second keepsake in the room" and the Journal search label (`Search entries`). Needs the scenario rewritten against v7, not a one-line fix. |
| The other 11 (`e2e-atelier`, `e2e-camera`, `e2e-mail`, `stability`, `live-check`, `shot-*`, `check-*`, `profile-*`, `rc-perception`) | **Not re-run.** They parse and use the new helpers; whether they pass is unknown. The camera ones also need real hand photos (`HAND_THUMBS`, `HAND_POINT`) that are not in the repo. |

Unit and property tests: 238/238 (`npx vitest --run`), about 2.5 minutes. P4 (27 s) is real work (zip, unzip and scan every
file for leaked private text) and is unchanged.

## Not started or not done

Public spaces and multiplayer presence (no server code, so no two-client proof exists); world map and the four scenes
(plaza, meditation garden, exercise lawn, star hill as a place); fireflies, shadow theatre, fog-glass writing, pumpkin
carving; return-visit changes, event system, demo clock; memory cloud; advent calendar; Together Space; mirror, wardrobe
and in-room setup; notebook diary and the other per-object interfaces; furniture close-ups and camera collision; a
controllable resident with sit/read/rest; wardrobe, furniture and plant collections; free-form website editor fixes from the
V5.2 trial (not re-checked); Boo conversation quality; asset licence list; optional full-resource download; updated README,
REPORT and DEMO_SCRIPT; Kiro development log for this branch.

## Needs the owner

A real phone (iPhone and Android) for gesture load time, frame rate and recognition, and to judge the feel. A host and
hostname for the HTTPS preview (see `DEPLOY.md`).
