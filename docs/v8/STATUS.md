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
| World (`src/world/places.ts`, `room3d/outdoor.ts`, `PlaceScreen`, `WorldMap`) | Home, yard, plaza, lantern garden, exercise lawn, star hill as places you walk (or tap) between, with a map. Character, bag and collection state survive moving. Yard door leads home. Outdoor renderer is its own lazy chunk (about 15 KB gzip) so the home's first screen is unchanged. Trees fade when they would block the view. | 17 unit tests on the place graph (every place reachable, arrivals clear of portals). Two Playwright browsers walked home, yard, plaza, garden, hill and back on desktop and phone viewports; the yard door was walked through. |
| Real presence (`server/presence.ts`, `src/core/presence.ts`, `presenceClient.ts`) | Native WebSocket (`ws`) on `/presence`, one room per public place, 24 people each. Anonymous "Guest XXXX" by default, own name only by opt-in. Wave, heart, cheer, 8 shared lanterns, fireworks on the hill. Rate limit, 1 KB frames, block list, reports go to a file for a human. `/api/presence` returns open-connection counts, nothing invented. A rename hands the seat over with no leave and keeps your position. | 9 unit tests and `scripts/presence-proof.mjs`: 21/21 checks (two clients see each other, position, wave, lantern, leave, reconnect, rename, counts) against a copy of the Docker runtime layout (`docs/v8/evidence/presence-proof.txt`). In browsers: two Chromiums both showed "2 here", saw each other in 3D, and a lantern lit by one showed lit in the other. **Not run over a real network, behind nginx, or with two real devices.** |
| Fireflies and the jar (`perception/fireflies.ts`, `core/keeps.ts`) | On the star hill, "Catch fireflies": close your hand (or press) on one, carry it, open over the jar to keep it; open anywhere else and it flies off. A hand only grabs after being open, so a fist drifting over one catches nothing. Nothing is shared with others. The jar count is saved in the home's private part (never in exports) and survives a reload. No score, no timer, fireflies drift back in. | 20 unit tests (grab, miss, noisy frame, carry, keep, release, hand lost, pointer path, aspect, privacy projection, jar cap). Browser, desktop and phone viewports: mouse path and synthetic-hand path both catch and keep, count survives reload, jar is whole and overlaps no other control (bounding boxes). **Synthetic landmarks, not a real hand.** |
| Firefly jar (`room3d/jarlamp.ts`, `core/keeps.ts`, `addDecor`) | Caught fireflies now do something: every 3 earn one jar lamp for the home (never used up, nothing lost by not playing). The jar is a glass jar with a cloud of warm lights and a real soft point light with a halo; it follows the room's night/day and lamp switch like other lamps. Picked up with Remove and placed again freely. It shows in a visitor's room (a lamp is not personal) but how many were caught never leaves the private part. The visitor bundle was rebuilt so it renders there instead of as a plant. | 7 unit tests (earning, refusal with a reason, not consumed, remove and re-place, valid room, loads without the private jar, public projection). Headless browser through the real UI: refused with 0, three caught with the mouse on the hill, placed from Furniture, a second refused. Screenshot after moving the armchair away: jar, lights and a warm pool on the rug are visible. 290/290 unit tests. **Not a real device.** |
| Rhythm rings on the exercise lawn (`core/rhythm.ts`, `Rhythm` in `PlaceScreen`, beat rings in `outdoor.ts`) | The lawn's first game of its own: no camera. A ring closes on a target; press the button, tap, or press Space on the beat to light one of eight rings on the lawn. Three tempos, optional click track, works sitting. The beat is read from the wall clock so everyone on the lawn has the same beat without anything being sent. A miss dims one ring and nothing more; there is no score, no timer, nothing decays when you stop. When you land a beat, others on the lawn see the lit rings flare (the existing `burst` message; no name, no position). Opening it the first time walks you to the middle, where the rings are. | 10 unit tests on the beat maths and the no-fail rules. Two headless browsers on the lawn (desktop and phone viewports): four presses on the beat lit four rings, one half a beat off dimmed one, Space works, the other player's own rings stayed unlit, panel overlaps nothing. Screenshots at night with all eight lit. **The beat is read from `Date.now()`: two devices with clocks that differ by more than about 90 ms will not agree, and nothing corrects for that. Audio latency on a real phone is not measured. Not a real device.** |
| Outdoor scenery pass (`room3d/scenery.ts`) | Grass texture instead of a flat colour; bushes (some flowering), flower drifts on stems, rocks, pines and birches in a belt, all in drifts and kept off paths, arches and seats; shared wind; garden: lily pads, lotus, stone lanterns; lawn: wooden deck and bunting; plaza: two empty market stalls and a notice board with blank paper. Night light is neutral blue-grey instead of violet; path stones and rocks are warm grey. See `ART_BIBLE.md`. | Screenshots at night on desktop and phone of garden, lawn and plaza, looked at after each change. Found and fixed from the screenshots: near-black ground, blue stones, white-glowing flowers that lost their colour. **Still low-poly programmer art; not close to the reference games. Day-time scenes were not re-reviewed after this pass.** |
| Where new furniture goes (`bestFreeCell`) | New furniture is placed by height: not behind something taller, not hiding something shorter, off the cut-off front row. Replaces the first-free-cell rule for every kind, not only the jar. | 7 unit tests; in the demo home the jar landed in clear view without moving anything. Only placement of new items changed; moving existing items is unchanged, and there is no ghost preview or undo yet. |
| Coming back (`core/welcome.ts`, `WelcomeBack.tsx`, `visits.ts`) | The home greets you with up to three true lines: how long it has been, a date you wrote that is today, a post of yours from a year ago today, the season if it really changed, the jar if you have fireflies. No streaks, nothing missed, nothing claimed about friends; lines from the house or world are marked as such. The last visit is kept on this device only. A demo clock (`?demoNow=2027-03-01T10:00` in the address) changes what is shown and never writes the real record. | 18 unit tests (including that none of the forbidden words can appear and that the demo clock leaves the record alone); headless browser with the demo clock: first visit says nothing, seven months later says so, the real record is untouched; card checked at 390 px and 1280 px. **This is a greeting, not yet a reason to return**: nothing grows or changes while you are away except the season and the date. Plant growth, weather, Boo notes, hidden objects, advent calendar are not built. |
| Animated people (`room3d/people.ts`, `avatar.ts`, `scripts/assets/build-people.mjs`) | The capsule figure is replaced by real people from KayKit Adventurers (CC0, Kay Lousberg): faces, hands, clothes, a 41-bone skeleton and 21 animations (idle, walk, run, sit down / sit / stand up, lie down, cheer, pick up, interact...). Weapons, hats and capes were stripped; five people share one animation file. About 66 KB per person and 284 KB of animations on the wire (brotli), fetched after the first screen. The capsule stays as the fallback if the files do not load. | Pipeline measured at each step (see below). Headless browser: model loads, plays `idle`, stands with feet on the ground at the intended height (1.24 against 1.25), tracks bound 123/123 on every person. Screenshots at home and in the yard. 7 unit tests on which animation plays when. **Sitting, lying and picking things up exist as animations but nothing at home triggers them yet.** |
| The hall mirror (`Mirror.tsx`, `room3d/mirror.ts`, `core/look.ts`) | Decorate > Hall mirror opens a full-screen mirror: one person facing you, drag to turn, arrows or dots or arrow keys to change, "This is me" keeps it, Esc leaves everything as it was. The choice is private and is used at home and outdoors; other people on the plaza only ever see one of two colours. Homes made before the mirror keep their two people. Own chunk (about 3 KB). First use of the new dark game tokens (`--gm-*`). | 9 unit tests (including that the choice is not in the public projection). Headless browser, desktop and a 390 px phone: Next/Previous/dots, wrap-around, Esc does not save, saving persists and the home shows the new person; all controls on screen, smallest tap target 44 px. Found and fixed by using it: the 3D canvas covered the arrows, then the frame's drag capture swallowed the arrow clicks. **There is no mirror object in the 3D room yet; it is opened from the Decorate tray. No hairstyles or accessories: the pack has none that can be separated, so only the five whole people are offered.** |
| Preview deployment | `deploy/compose.v8.yaml`, `deploy-v8.sh`, `rollback-v8.sh`, `docs/v8/DEPLOY.md`: own names (li-v8, port 18091), nothing shared with v3; a vhost that passes WebSocket upgrades for `/presence`. | Scripts parse (`bash -n`). The runtime layout of the image was reproduced and served (health and WebSocket work). **The image was never built and nothing was deployed**: podman here has no `conmon`, there is no nginx, no SSH key, and `preview-little.quinnverse.tech` has no DNS record yet. See `DEPLOY.md`. |

### Loading numbers (headless, 10 Mbps emulated, service worker blocked, local server)

| Case | Click "Use camera" to hand graph ready |
|---|---|
| Before: files fetched only after the click | 11.9 s (11.4 MB on the wire) |
| After: click right after the room appears (prefetch half done) | 9.1 s |
| After: user waits 14 s, prefetch finished | 1.2 to 1.6 s |
| After, service worker on, after a reload | 1.2 to 1.5 s, 0 bytes on the wire |

### Restarting hands: the model is kept for 60 s (`src/perception/pool.ts`)

The hand model used to be built again every time the camera stopped and started. It is now shared and stays loaded for 60 s
after the last user stops, then is closed. Measured on the star hill, headless Chromium with SwiftShader and a fake camera,
files already cached, three starts in one page (`restart.mjs`, not in the repo):

| Start | Click to first frame | Model build | Warm-up inference on a blank frame |
|---|---|---|---|
| 1, model not loaded | 3.97 s | 0.62 s | 2.68 s |
| 2, 2 s after Stop | 1.34 s | none, reused | none |
| 3 | 1.33 s | none, reused | none |

9 unit tests on the pool (fake timers). **This says nothing about a real phone.** A start after more than 60 s idle still
pays the full cost, and the 2.7 s warm-up (shader compile on the software GPU) may be much smaller or larger on real
hardware. The 4 to 7 s figure below was measured with the 3D home rendering at the same time; on the hill, with nothing else
rendering, the build took 0.6 s. So that figure mostly measured the home competing for the CPU, not `createFromOptions`.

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

Unit and property tests: 274/274 (`npx vitest --run`), about 90 seconds. P4 (27 s) is real work (zip, unzip and scan every
file for leaked private text) and is unchanged.

## Not started or not done

Meditation garden and exercise lawn are places you can stand in with others, but breathing and stretch prompts are only a
shared clock and there is no ambient-sound or pose work verified beyond the place existing. Gesture play still to do:
fog-glass writing, shadow theatre, pumpkin carving, music particles, custom fireworks shapes, two-hand heart keepsake, Boo
gesture. Fireflies exist only on the star hill (not the yard), and the jar lamp is the only thing caught fireflies are used for so far.
Gesture start time: restart is faster (above); a first start is not. Worker inference, WASM precompile, adaptive frame
rate, and a real-hardware comparison of the GPU and CPU delegates are not done. Return-visit changes, event system, demo clock; memory cloud;
advent calendar; Together Space; mirror, wardrobe and in-room setup; notebook diary and the other per-object interfaces;
furniture close-ups and camera collision; a controllable resident with sit/read/rest; free-form website editor fixes from
the V5.2 trial (not re-checked); Boo conversation quality; asset licence list; optional full-resource download; updated
README, REPORT and DEMO_SCRIPT; Kiro development log for this branch.

Found late and fixed (so earlier "checked" claims for the hill were weaker than they sounded): on the star hill the
camera panel sat under the title block and its "Use camera" button could not be clicked, on desktop and phone. The earlier
hill tests fed hands through a test hook and never pressed the button. It is fixed and checked by hit-testing the real
button on both viewports, and the restart benchmark now starts the camera through the real button.

**Not done from the latest brief, said plainly:** the room's furniture is still the earlier Blender set and is now the odd one
out next to the new people (KayKit Furniture Bits is CC0 and renders well beside them; swapping the room's pieces touches fixed
anchors, hotspots and the visitor bundle and was not started); no new bag, map, settings, loading or transition screens (only
the mirror uses the new tokens); no diary, photo wall, record player, camera or CRT redesign; no quality tiers, ambient
occlusion, bloom or reflections; no Worker inference; no growth, weather or Boo notes; no website editor work; no Together
Space or community; no new gestures.

Known visual gaps: the jar's default spot (nearest the middle of the floor) can sit behind the armchair in the demo home;
you tap a free tile to move it, but a smarter default is not done.
Also: the bottom hint text is hard to read where an arch glows behind it; the lantern garden and lawn have
not been reviewed as closely as the plaza, yard and hill.

## Asset pipeline numbers (people)

| Step | Size |
| --- | --- |
| Five characters as downloaded | about 3.6 MB each |
| After removing gear and keeping 21 of 76 animations, per person | about 2.3 MB (the animations were still in the file: `dispose()` on an animation leaves its samplers and keyframe data behind) |
| Animations stored once, bodies without animations | 780 KB + 5 x 160 KB = 1.6 MB raw; 284 KB + 67 KB on the wire for the first person, 67 KB for each further one |

The server now compresses `.glb` (it did not before). The source packs are not in the repository; `docs/LICENSES.md` has the
licence text read, the changes made and the sources that were reachable and not (Kenney and poly.pizza answered 403).

## Found and fixed this round (not by tests)

- The door gift card ("someone left something at the door", and the ritual's "from a room you have never been to") appeared
  in every home after 16 s with fixed text and no real sender. That is an invented social event. It now says the house left
  it, and that nobody sent it. The ritual itself is unchanged.
- Night stones, paths and rocks were blue-violet because the night ambient light was saturated blue.
- Flowers lost their colour at night because I gave them white glow; fixed in the same pass.
- The welcome logic first put the season line ahead of the greeting after a three-year absence; the greeting now leads.

## Needs the owner

1. A DNS record `A preview-little.quinnverse.tech -> 124.223.15.11`, and either an SSH key for the sandbox or someone to run
   the block in `DEPLOY.md` on the server. Port 22 is reachable from here, `~/.ssh` is empty, so nothing can be deployed
   from here without a key.
2. A real phone (iPhone and Android) for gesture load time, frame rate and recognition, and to judge the feel. Everything
   above about hands is synthetic.
