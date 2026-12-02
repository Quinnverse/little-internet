# Kiro development log

Raw notes kept during the build, used later for the "How we used Kiro" write-up.
Record what actually happened, including what did not work.

## 2026-11-23 — Day 1 (Kiro Web, Vibe mode)

**Steering first.** Wrote three steering files before any code:
`product.md` (frozen scope, single acceptance chain, priority order, ghost limited to 4
states), `tech.md` (core is pure TS; generated sites use relative URLs only), and
`security.md` (trust boundaries, output encoding, public-projection privacy rule). The
intent: stop scope creep and make security rules apply to every later session.

**Spec: `site-core`.** Requirements in EARS style (7 groups), design with 7 named
correctness properties (P1–P7), and 8 tasks. All 8 tasks implemented the same day.

**Property-based tests (fast-check).**
- P1 export→import round trip, P2 backup round trip, P3 no injected markup (checked by
  parsing every generated page with jsdom against an element/attribute allow-list),
  P4 private posts never exported (marker strings), P5 layout operations stay valid,
  P6 every reference relative and resolvable, P7 deterministic output.
- Generators deliberately mix attack strings (`</script>`, `"><svg onload=…>`, `]]>`,
  U+2028, `javascript:`) with random text.
- What PBT caught on day 1 (honest list): two bugs in the *test harness*, not the product —
  a `fc.subarray` length bug in the generator, and an over-broad check that flagged a site
  *title* of `javascript:alert(1)` as unsafe (it is harmless text; only `href`/`src` matter).
  No product bug found yet.

**Design decisions made with Kiro**
- Site export (public only, deployable) and private backup (includes drafts, never
  deployed) are separate functions and separate file formats, so a single flag can't leak
  drafts.
- Grid scales but never reflows: one layout contract for phone and desktop.
- Generated pages carry a strict CSP and no inline styles/scripts; ghost data travels in a
  JSON script tag.

**Independence check.** `npm run check:export` serves an unpacked export from `/` and
`/@moon/` with a bare static server and crawls every link.

**Blocked:** creating the GitHub repo from the sandbox returned 403.

**Product decision (later on day 1).** Repositioned from "build your own website" to
"a quiet, private-by-default home that can open its door". Added the voice time capsule
(real recordings in an answering-machine block), replacing the guestbook. Rejected for
this build: cloud LLM memory (contradicts private-by-default), voice cloning, memorial
modes. Steering `product.md` updated so every later Kiro session inherits these limits.

**Repo pushed** to https://github.com/Quinnverse/little-internet (MIT detected, `.kiro/` visible).

## 2026-11-23 — Day 1, later: editor spec

**Spec: `editor`.** 9 requirement groups, 4 properties (E1–E4), 10 tasks, all done.
Design choice worth noting: every UI change goes through a pure command and is validated by
the same zod schema as import, so the UI cannot save an invalid home.

**PBT found a weak generator, not a bug.** First run of E1–E4 passed suspiciously fast. A
probe showed fast-check's default size kept command sequences at 0–6 steps; raised to
10–40 steps (`size: 'max'`). Still passing. Lesson: check what generators actually produce.

**Preview = the real site.** The preview iframe is served by the editor's service worker
from Cache Storage filled with `generateSite` output, so there is no second renderer.

**End-to-end check.** `npm run e2e` drives headless Chromium on a 390×844 phone viewport
through setup → private + public entries → pin → move → preview → download → serve the ZIP
from a different origin → ghost guides visitor → re-import → reload. 19/19 pass.
Sandbox quirks hit: each shell command runs in its own isolated namespace, so the static
servers have to start in the same command as the test; the remote browser tool could not
reach the sandbox network, so Playwright was installed locally.
Test-harness fixes on the way: ambiguous accessible names (which also led to better
`aria-label`s on room tiles), and the bobbing ghost animation never being "stable" for
clicks (visitor context now uses reduced motion — and the site honours it).

## 2026-11-23 — Day 1, evening: multi-device + ghost spec

**Scope change from the owner:** not phone-only; tablet and desktop too. Updated steering
(`product.md`) and editor Requirement 9 before touching code, so the next tasks inherit it.
Desktop gets a side navigation and centred dialogs; icons moved from emoji to inline SVG
(headless Chromium had shown blank emoji, which is also what users without emoji fonts see).

**Spec: `ghost`.** Visitor ghost (4 states in `ghost.js`, public data only) and owner ghost
(on-device memories: *on this day* and *ask*). 4 properties G1–G4.

**First real bug found by property-based testing.** G1 generated the href
`" JAVASCRIPT:x"`. `ghost.js` checked for a scheme at position 0 only; browsers strip the
leading space, so the link would execute script. Fixed with an allow-list; the test now
resolves hrefs exactly like a browser. (Defence in depth: the core schema never produces
such data, but `ghost.js` runs in other people's hosting too.)

**Screenshots caught what tests did not.** Sheets opened from the dark "Midnight" room
inherited light text on a light sheet. Fixed, and added e2e assertions on computed colours
so it can't regress silently.

**e2e now 33 checks** across phone (390×844), tablet (820×1180) and desktop (1280×800).

## 2026-11-23 — Day 1, night: voice time capsule spec

**Spec: `voice-capsule`.** 4 requirement groups, 7 tasks, all done. The schema change was
additive (`recordings` with a zod default), so steering `tech.md` was updated with an
explicit rule for when a schema version bump is needed, instead of silently breaking it.

**Existing properties absorbed the new feature.** Adding recordings to the generators made
P1 (round trip), P2 (backup), P4 (privacy), P6 (references resolve) and P7 (determinism)
cover audio immediately; only P4 needed one extra assertion.

**e2e with a fake microphone.** Chromium's `--use-fake-device-for-media-stream` lets the
test go through the real MediaRecorder path. The test also synthesises a WebM clip in the
page (oscillator → MediaRecorder) to exercise "choose a file". It caught two real bugs
(`video/webm` MIME for audio files; ghost bubble opening off-screen at the top of a page).
41/41 checks.

## 2026-11-23 — Day 1, late: the room skin

The third theme is now the "room" (replacing `meadow`; old saves with `meadow` load as
`room`, covered by a test). It is pure CSS over the same grid and data: notebooks, picture
frames, a bookshelf, an answering machine, a rug under the ghost. One generator, so the
exported site, the preview and the editor all look the same.

**Screenshot review caught three things the assertions did not:** the RSS link sank into the
wooden floor (now on a cream pill); a 7 px horizontal scroll on phones, only while the
ghost's bubble was open (the bubble was nudged back on-screen with `transform`, which does
not change the page's scrollable width; now `left`/`right`); and the dark theme's sheet
colours (earlier). The overflow was found by having the e2e list overflowing elements and
then sampling the page before and after the bubble closed — the cause was not an element.

## 2026-11-23 — Day 1, night: Little Internet 2.0 (the home is the interface)

**Product turn, decided with the owner.** The grid editor was a "diary SaaS with a room theme". New direction: a
cozy 3D home you live in, where objects are entry points (diary, computer, answering machine, shelf, pet, window,
door). One data model, three views (Home, Journal, Web). Before any code: rewrote `product.md` (new frozen scope,
the backend, memory objects, what we resurrect), extended `security.md` for the server, wrote `specs/room3d`.
Honest framing for judges: the 3D room is the new part; the resurrected part is the GeoCities-style homepage and the
answering machine.

**Core, additive.** `room` (house, wall, floor, light, decor, keepsakes, welcome recording) and `site.lang` were added
with zod defaults, so `schemaVersion` stays 1 and old saves load (test). Keepsakes follow their entry: private entry,
no keepsake for visitors (property test R2).

**Property tests found three real bugs in my own commands** before any UI used them: `addDecor` allowed duplicate ids,
`setPostObject` could point at a deleted entry, `setWelcome` could point at a missing recording. Each is now a thrown
error and R1 ("any command sequence leaves a valid project") passes.

**Looking at the screenshots mattered again.** First 3D render was good but: a hairline gap at the wall corner (walls
now overlap), hotspot labels colliding on a phone (per-hotspot label side), portrait phones cropping the room (camera
distance is now computed from aspect ratio), the visitor's title unreadable against a dark wall (now a chip).

**Visitor entrance.** The exported site ships `room.js`: a 3D front door, doorbell (WebAudio chime after the tap),
door opens, pet greets, fade into the room. The welcome message is a Play button, never autoplay. The runtime
validates every value from `room-data` before use (paths by regex, enums by allow-list), builds DOM with
`textContent` only, and works under the page's CSP (no inline styles; the CSS lives in `style.css`).

**Backend.** `server/index.ts` (Node, `node:sqlite`, no framework). Publishing needs the slug's key (SHA-256 stored,
constant-time compare), validates the ZIP (path tricks, extensions, sizes, `site.json` slug), and swaps the folder
atomically. Guestbook notes are pending until the owner approves. 7 server tests, including path traversal and rate
limits. The e2e caught a UX gap: the owner's inbox did not refresh while open; it now refreshes on focus and every 20 s.

**Hunyuan3D-2, what really happened.** The public Space has text-to-3D disabled and the texture stage broken
(`texgen_worker is not defined`), so only the shape stage works. The free image endpoints are rate limited. One
generation succeeded (a bookshelf, 1.47M triangles, 22 MB); gltf-transform cut it to 3,000 triangles (36 KB) and it
ships as the "Mini bookcase". Then the shared ZeroGPU quota ran out for every Space, so the other five props in
`props.json` are not generated. The pipeline is documented and takes `HF_TOKEN`. I did not claim more than one prop.

**End to end.** `npm run e2e`: 56 checks on phone, tablet and desktop in headless Chromium with software WebGL.
It publishes to the real server, visits as a stranger, plays the welcome, leaves a note, approves it, downloads the
ZIP, runs it on a different host, re-imports, restores the private backup, switches to Chinese, and reloads. One
flake was environmental: three open WebGL pages starve each other under software rendering, so the test closes the
others first.

**Not verified:** real phones (only emulated viewports), real Safari recording and WebGL, Chinese text rendering
(the sandbox has no CJK font, so the language button looks empty in screenshots), a native-speaker read of the
Chinese strings, a deployment on a public host.

## 2026-11-24 — The Blender kit goes into the app

**From review to use.** The owner looked at the 59 Blender models and asked to see them in the whole app before
fine-tuning. 42 of them became the kit (`npm run assets:kit`: quantize with gltf-transform, embed as base64). The view
builds the room, the exterior and the pet from the kit and keeps the code-drawn objects as the fallback.

**Two bugs found by looking, not by tests.** (1) `prune()` deleted the `hs_*` empties as "unused leaves", so the
doorbell hotspot fell to the doorstep; the room still looked right only because the old hard-coded anchors filled in.
Fixed with `prune({ keepLeaves: true })` and a check that the anchors survive. (2) The pet's exported rest pose was its
*sleep* pose (Blender keeps the last NLA track's first frame); the idle track is now created last.

**Layout change with a migration.** The dresser under the window takes two floor cells, so old saves could have decor
there. `migrateRoomInput` moves such items to a free cell before validation (unit test), instead of rejecting the save.

**Costs, measured.** `room.js` grew from 0.8 MB to 2.1 MB (630 KB gzipped). P7 (deterministic export) now needs about
35 s because every export compresses that file; its timeout was raised rather than lowering the number of runs.

**e2e: 62/62.** New checks: the CD on the desk opens the website panel, night mode, the mailbox hotspot exists on the
platform copy and not on an exported copy, a phone visitor. Two flakes were the test machine, not the app (software
WebGL in three open pages starves the next page's load), so the test now closes pages it no longer needs.

**Honesty fix.** README and steering said a Hunyuan3D prop ships. It no longer does (the Blender bookcase replaced it).
Both now say the models are made in Blender by script and the Hunyuan pipeline is an unshipped experiment.

## 2026-11-27 to 2026-11-28 — V8 world (Kiro Web sessions on `v8/game-world`)

Written during the work, not afterwards. Evidence for each line is the commit it names; the session transcripts are the
primary record and are held by the owner's Kiro account, not in this repository.

**How Kiro was used.** The agent worked in a Kiro Web sandbox on a branch cut from `v7/refined-home`: it read the code,
ran `tsc`, vitest, headless Chromium (Playwright) and a local server, and committed in small steps. Context-gatherer
sub-agents mapped the v7 code before the first change. Specs, steering and hooks for V8 are in `.kiro/` (`specs/v8-world`,
`steering/v8-world.md`, `hooks/presence-tests-on-save.json`).

**Decisions Kiro compared, and what was chosen** (`.kiro/specs/v8-world/design.md`). Multiplayer: native WebSocket (`ws`) over
Socket.IO and Colyseus, because the loop needs rooms of up to 24, a 10 Hz state message and four actions, and nothing else.
Outdoor places: drawn in code and lazy-loaded (about 15 KB gzip) instead of downloaded models, so the home's first screen does
not grow.

**Bugs found by looking, not by the first tests.**
- The home had no portal, so the place graph was not connected; a unit test on "every place reachable" caught it (`e3f7b21`).
- Arrival points sat inside portal reach, so you bounced straight back; found by walking it in a browser.
- Night foliage was nearly black and one tree filled a quarter of the plaza view; screenshots showed it, trees now fade when
  they block the camera (`be0584b`).
- The wave bubble was an empty ellipse: the emoji has no glyph in a sandbox without an emoji font (`be0584b`).
- Renaming made you leave and rejoin in other players' views because the client closed the old socket first; fixed by
  joining on a new socket first (`eb710ea`). The protocol script covers the server side; the browser client's path is not
  yet exercised.
- **My own mistake, corrected:** I reported the star hill as checked while the camera panel sat under the title and its
  "Use camera" button could not be clicked. My tests fed hands through a test hook and never pressed it. Found only when a
  benchmark clicked the real button (`4183fd5`). The restart benchmark and a hit-test now use the real button.
- **Second correction:** I had attributed 4 to 7 s of hand start-up to model creation. On the hill (nothing else rendering)
  the build took 0.6 s; the earlier figure was the 3D home competing for the CPU in software GL.

**Measured, with the environment named.** Headless Chromium, SwiftShader, fake camera, files cached: first hand start 3.97 s
click to first frame, restarts 1.34 s after the 60 s model reuse (`pool.ts`). Not a real phone.

**Not verified:** any real device, a real hand or camera, Safari, a deployed server (DNS record missing and no SSH key).

**Tooling traps worth remembering.** A `pkill -f` whose pattern appears in its own command line kills the shell. Background
servers do not survive between tool calls, so a server and its test run in one call. `/tmp` is not shared between calls.

## 2026-11-28 (later) — what caught fireflies are for, and a game for the lawn

**Gap named by the owner:** a caught firefly only raised a counter. Kiro compared three uses and took the one that already
had a render path and a real light: a jar lamp for the home, three fireflies per lamp, never used up (no scarcity, nothing
lost by not playing). A context-gatherer sub-agent traced the decor pipeline first and found the traps before any edit: the
committed 4.7 MB visitor bundle must be rebuilt or visitors see an unknown kind as a plant; `kind` names that contain
`firefly` would trip the existing privacy test; the rule must not live in the schema or a project restored without its
private jar would fail to load. All three were handled and tested (`b64f730`).

**What looking at it caught.** The first screenshot showed the lamp at the very bottom of the frame, 0.4 m tall, and
unreadable. Moving it to the middle put it behind the armchair; the lamp itself was fine (glass, lights, a warm pool on the
rug, seen after removing the chair). The default spot is still a weak heuristic and is listed as such.

**A game for an empty lawn.** The lawn screenshot showed rings and a path and nothing to do, and the only buttons were the
plaza's. Kiro designed rhythm rings: clock-driven beat (so two clients agree without sending anything), no failing, no score,
works seated, shared only as a flare. The first lit rings were grey and invisible against the lawn; widening them and
raising saturation fixed it. The arch label that covered the player's name now fades as you approach (`d60299f`).

**Verification honesty.** All of this was exercised in headless Chromium with software GL. No real hand, camera, speaker or
phone was involved; clock skew between devices and audio latency are unmeasured.

## 2026-11-29 — art pass, placement, coming back

**What the owner asked.** Stop adding small games; fix art, UI and the reason to return. Kiro read this as three things it
could actually do in the sandbox (outdoor scenery, furniture placement, a true greeting) and said plainly that the rest of
the list (authored models, a real device, Together Space, community, the website editor) was not started.

**Mistakes caught by looking.** The first scenery build looked richer but the ground was near black and every plant was the
same teal; the stones were blue because the night light was blue; after fixing the colours the flowers had gone white
because Kiro had made them glow white. Each was found in a screenshot, not a test, and fixed in the next build.

**A rule broken before this round, found now.** While wiring the greeting, Kiro read the existing "someone left something at
the door" card and found it appeared for everyone with fixed text and no sender: an invented social event, which the owner
had ruled out. It was relabelled as the house's, not removed.

**Two test failures, two different causes.** One was a real defect (after a long absence the greeting came after the season
line); the code was fixed. The other was a wrong expectation in the test (nine days away is welcomed, not silent); the test
was fixed and says why.

**Not verified.** Everything above is headless Chromium with software GL. Nothing here has been seen on a real phone, and
the preview is still not deployed (no server access from the sandbox).

## 2026-11-29 (later) — real assets, and a mirror

**The brief said to stop calling programmer art a ceiling.** Kiro tested what could be reached from the sandbox (Poly Haven,
Quaternius, GitHub, OpenGameArt and ambientCG answered; Kenney and poly.pizza returned 403), found KayKit's packs on GitHub, and
read each LICENSE.txt (GitHub's own licence field said NOASSERTION, so the text was read instead of assumed). Adventurers,
Furniture Bits and Halloween Bits are CC0.

**A size problem that had a surprising cause.** Five characters came to 18 MB. The first guess was that the animations were the
weight; measuring showed 584 KB of animation and 1.3 MB of accessors that nothing referred to. Disposing an animation in
gltf-transform leaves its samplers and keyframe data in the file, so "removed" animations were still being written. After
dropping samplers and channels too, plus storing the animations once for all five people (the skeleton names are identical,
checked by hash), the first person costs about 350 KB on the wire and each further one 67 KB.

**Looking again.** The first integrated person was half under the floor (the model's origin is not at its feet and the static
bounding box of a skinned mesh is the bind pose); a probe in the page measured feet at -0.56 and the fix was checked as
feet at 0.000, height 1.24. In the home the person was larger than the armchair, so indoor height is now a separate 0.95.

**Using the mirror found two bugs tests would not.** The 3D canvas covered the arrows; then the frame's pointer capture swallowed
their clicks. Both were found by driving the real controls.

**Not done, and said so.** The furniture is now the mismatched part of the room; nothing at home makes the new people sit, read
or lie down yet; no other screens were redesigned. Nothing was seen on a real phone.

## 2026-12-02: Starry Cabinet and the final cut (Kiro Web session)

- Read the design model with a read-only context-gatherer sub-agent (widget kinds, tokens, starter styles, renderer, Atelier selectors) before touching code.
- Wrote `.kiro/specs/starry-cabinet/{requirements,design,tasks}.md` first.
- Wrote `tests/starry-style.test.ts` before the implementation; it failed (`TypeError ... reading 'map'`), then passed (14 tests) after commit `3f78353`.
- Mutation check: injected an external `url(...)` into the stylesheet, the "cannot fetch anything" test failed, reverted.
- Found while looking at the real page: the "hide empty modules" rule also hid them in the owner's preview. Added an `is-preview` body class so the owner still sees and can fill them; test updated.
- Real-time end-to-end check (`scripts/final-cut/verify.sh`): 23 of 23 pass, including a unique private marker absent from every public file and the export opened with the platform blocked.
- Recording: the cloud sandbox has no GPU; a frame-stepped recorder produced segments A and B1; B2 stalled in that environment. Recording moved to the owner's Mac (`scripts/final-cut/record-all.sh`).
- Not done in this session: Kiro IDE (never used), real hand footage, phone, deployment.
