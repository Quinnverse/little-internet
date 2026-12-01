# Little Internet V8.2 — Final Experience & Competition Release

Branch: `v8.2/final-experience`
Baseline commit: `a56a4b5` (branch `v8.1/experience-polish`)
Date: 2026-12-01
Goal: a competition-complete experience, **not** a larger collection of features.

This document turns the owner's second review into a tracked, evidence-backed work plan. It
records what the code actually does today, what is only verified in a headless sandbox, and what
has not been verified on a real device. Every "done" state below needs a real artifact in
`docs/v8.2/evidence/` (test output, screenshot, command log, or recording frame).

## Hard constraints (from the final brief)

- No new standalone minigames. Fishing / chess / tea / flower bed may stay, but only as part of one
  core value: **create → keep → live → share → remember → return**.
- Do not merge `main`, do not overwrite the existing production application.
- No endless testing, audit, or refactor. If time runs short, P0 wins over P1.
- Every completed state must have real operation evidence. Do not describe ordinary git, test, or
  deploy commands as Kiro development evidence.
- Pre-existing private data must never appear in a public site, export, feed, or presence message.

## 1. Baseline verification (recorded 2026-12-01, this machine)

Environment: Node `v22.23.2`, npm `10.9.8`, macOS, local sandbox. Not a real phone, real GPU,
real webcam, real hand, Safari, or human play.

| Check | Result | Evidence |
|---|---|---|
| `npm run typecheck` (`tsc`) | Clean, exit 0 | this session |
| `npm test` (vitest --run) | **692 / 699** tests passed; 3 files failed, 7 tests failed, 4 unhandled errors | `docs/v8.2/evidence/baseline-2026-12-01.txt` |
| Build (`npm run build`) | Not yet run on this branch | pending |
| Local server + seeded demos | Not yet run this session | pending |
| Real device / real camera | Never verified on any branch (`docs/v8/KNOWN_ISSUES.md`) | pending |

### Pre-existing failures on the v8.1 baseline (not introduced by V8.2)

| # | Test file / test | Symptom | Likely cause (to confirm before fixing) |
|---|---|---|---|
| F1 | `growth-persistence.test.ts` — "the exported website has no growth data in any file" | `room.js` contains `sunflower` | The committed visitor bundle `src/runtime/room.bundle.js` compiles the private garden plant builder (`growth/plant3d.ts` → `growth.ts` SPECIES catalog) even though visitor `roomData` never sends plant stage/species. Static baked catalog strings are scanned by the privacy test. Decide: strip garden rendering from the visitor entry, or scope the secret scan to injected JSON. |
| F2 | `perf-camera-session.test.ts` — 5 worker-tracker tests | Worker tracker never created; `document is not defined` uncaught after teardown | Node test env lacks `document`; leftover camera timer after stop. Worker path not exercised in Node. Lower competition priority, but must not regress. |
| F3 | `room.pbt.test.ts` — R3 round trip | Property test times out at 30 s | Export/import/backup round trip on an arbitrary project; needs a focused repro to see if it is a hang, a parse rejection, or slow GC. |

Rule: do not count a V8.2 fix as done until the corresponding baseline failure is re-run and the
result is appended to the evidence log.

## 2. Review scores accepted as direction

The owner's subjective review of the 10:51.5, 1440×900, no-audio v8.1 recording (not an official
judge score, not a feature-completion percentage):

| Area | Score |
|---|---|
| Indoor atmosphere | 7.5 / 10 |
| Outdoor scene | 5.5 / 10 |
| Character art | 4 / 10 |
| Game UI | 4.5 / 10 |
| Immersive interaction | 4.5 / 10 |
| Gameplay fun | 4.5 / 10 |
| World exploration | 5 / 10 |
| Concept & innovation | 8.5 / 10 |
| Emotional value | 5 / 10 |
| Submission story | 4 / 10 |

Judgement carried forward: the concept is already competitive; the product presentation has not
caught up to it. The gap is felt experience, not feature count.

## 3. Workstream tracker

Status legend:
- **[code]** exists and was read in `src/` this session.
- **[partial]** part exists; the missing part is named.
- **[none]** no code found.
- **[sandbox]** only headless / synthetic verification exists; real-device status unknown.
- **[unverified]** not checked this session.

### P0 — core experience loop (brief §8)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| One real gesture-made piece through the whole loop ▲ | `src/gesture/creations.ts` (`saveCreation`: private post + asset, tags `creation`), `src/core/keeps.ts`, `src/core/room.ts` memory objects, `src/editor/commands.ts` (`addPost`, `setPostObject`, `setVisibility`) | **[partial]** Data layer saves a creation as a private photo post and can place it as a room memory object; `KEEP_KINDS` still only lists `firefly`. The end-to-end chain in the UI (Boo catches → backpack → name + date → place → diary link → CRT website → add → opt-in public → friend URL → export → independent open → survives refresh) has not been walked end to end. **[partial, walked 2026-12-01]** See `docs/v8.2/evidence/loop/`: drawing and keeping now work and land in a private album. **[partial 2026-12-01, sandbox]** A second walk (`evidence/loop2/`) went keep → home → Bag → album → pinboard in one session; the board's new *Hang in the room* button calls `setPostObject('photo')`, covered by `tests/photo-hangs-in-room.test.ts` (wall slot, second photo takes another, unpin cleans up) but the click itself did not land headless. Place-as-frame / diary / site / export are still unwalked, and what is kept is still a picture of the sky rather than the drawn object. | Close the chain on one real artifact; verify private content never reaches the public projection/export; prove refresh persistence and independent export open. |
| Same artifact in room, diary, and website | `room.ts` memory objects → post; website Memory collection component in `src/editor/ui/atelier/`; `core/roomData.ts` | **[unverified]** Confirm the kept creation can be referenced from a diary entry and added to the published site as the same piece. | Wire and verify; add a regression test that the post, room object, and site component share one id. |

### P0 — gesture magic as a visual highlight (brief §9)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| Index-finger glowing fairy-wand trail | `src/perception/starlight.ts`, `src/gesture/starMagic.ts`, `src/room3d/nightsky.ts` | **[code][sandbox]** draw/lift/gather/launch/orb/heart commands exist; visuals reviewed only headless. | Polish trail continuity, glow, afterglow; verify on real camera + mouse + touch + synthetic. |
| Fist gathers light; open palm launches firework with layers, afterglow, particles, sound | `starMagic.ts`, `nightsky.ts`, `src/editor/ui/sfx.ts` | **[code][sandbox]** gather/launch exist; firework richness and layered particles/sound not tuned. | Boost particle layers, afterglow, decay; confirm sound trigger; no new ordinary gestures. |
| Two-hand heart becomes a keepsake | `src/gesture/heart.ts`, `heartModel.ts`, `heartPaint.ts`, `HeartKeepsake.tsx`, `gesture-heart.test.ts` | **[code][sandbox]** Heart keepsake flow and tests exist. | Confirm it lands in the backpack/room/website loop (ties to P0 loop). |
| Fog-window writing with real erase, mist, fade | `src/gesture/fog.ts`, `fogRender.ts`, `FogGlass.tsx`, `gesture-fog.test.ts` | **[code][sandbox]** exists; erase/mist/fade feel unverified on device. | Verify erase + fog + fade; tune to be legible. |
| Camera mirroring and interaction coordinates agree | `src/perception/camera.ts`, `recognizer.ts`, SkyHill/NightWindow pointer maps | **[unverified]** mirror/coordinate alignment not checked against a real webcam. | Verify real camera, synthetic input, mouse, touch separately; record results. |

### P0 — character art finalize and actually wired in (brief §10)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| Soft recognizable face, cute eyes/expression, natural hair, everyday clothes, sane head-body ratio | `src/room3d/people.ts`, `avatar.ts`, `doll.ts`, `mirror.ts`, `src/editor/ui/PeopleSheet.tsx`, `Mirror.tsx` | **[done 2026-12-01, sandbox]** The green hood was the KayKit GLB replacing the drawn doll on load. The doll is now the owner everywhere, with five looks and their own hair, and the head turns to the camera. Evidence: `docs/v8.2/evidence/character/`. Still open: sit/lie/use poses are code-less (they came from GLB clips), and it is drawn from primitives, not a production mesh. | Re-audit candidate characters and legal assets; lock one look; wire the chosen model into the home and outdoors; verify walk/turn/sit/idle and furniture proportion in view. |
| Mirror = appearance/outfit; account/identity separate | `Mirror.tsx`, `core/look.ts`, `Settings.tsx` | **[partial]** Mirror picks the person; split between wardrobe and identity settings needs review. | Separate appearance from identity in UI; keep the choice private (not in public projection). |

### P0 — first move-in experience (brief §11)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| House → key/doorplate → push door → warm light on → Boo welcome → enter | `src/editor/ui/Arrival.tsx`, `src/editor/ui/Home.tsx`, `src/room3d/` exterior/camera | **[partial 2026-12-01, sandbox]** The default indoor frame was the fixable half of "an exterior wall blocking the first indoor view": the overview asked for radius 7.2 and `keepClear` pulled it inside a 5.9 m room, so the room was shot from its own wall (floor half the frame, owner cut at the knee). Overview now stands outside the room and lets that wall fade. Evidence: `docs/v8.2/evidence/ui/00-room-overview.png`. The entry beat itself — key, doorplate, warm light, Boo's welcome — is unchanged. | Restructure the entry beat; first indoor frame must show character, Boo, desk, window, main furniture; keep the section/decoration view as an explicit mode, not the default; measure real wait time. |

### P0 — immersive item interactions (brief §12)

| Interaction | Locations | Baseline | V8.2 action |
|---|---|---|---|
| A. Desk diary: walk over, sit, focus, open paper diary, write, save, close | `Home.tsx`, `EntrySheet.tsx`, `Journal.tsx`, `room3d/interaction.ts`, `room3d/avatar.ts` (`POSE_RIG`) | **[partial 2026-12-01, sandbox]** The poses the beat needs exist again (sit/use/pickup/interact/lie/floor as an eased rig, one-shots held 0.45 s) and the room has a real hotspot layer (`.hotspot` / `.hot-tip` buttons: Diary, Computer, Answering machine, Pet, Window, Front door, Shelf of memories, 唱片机, 照片墙, 日历); Computer was clicked through to Little Internet OS in the owner flow. The diary still opens as a sheet, not a paper object in the hand. | Build the three-step camera + character animation; replace centered cream modal for this flow. |
| B. Record player: pick record, place on turntable, needle move, play, spin, pause, change | `ListeningRoom.tsx` / PastimeSheet, room3d props | **[unverified]** current record interaction to confirm. | Full physical animation; real playback controls, not a panel. |
| C. Camera + photo wall: viewfinder, shoot, photo appears, album, drag to wall, sticky note | `MemoryWall.tsx`, `InteractiveAlbum.tsx`, `WallPinSchema` in `core/schema.ts` | **[partial]** Wall pins and album exist; capture→wall drag flow to verify. | Complete the spatial capture-to-wall flow with note. |

### P1 — indoor life traces (brief §13)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| Varied books, desk notes, frames, throws/blankets, cushions, plants, rug, collectibles, a real photo wall; unified materials/proportion/colour; do not tear down the existing warm room | `src/room3d/builders.ts`, `kit.ts`, `materials.ts`, `Decorate.tsx` | **[code]** Room warm base praised in review; review faults repeated books, empty walls, staged-showroom feel. | Add lived-in detail with consistent art bible (`docs/v8/ART_BIBLE.md`); keep floor plan and anchors. |

### P1 — outdoor and public space (brief §14)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| Free orbit / pitch / zoom / follow; default frame fits character and distant view | `src/room3d/camera.ts`, `outdoor.ts`, `PlaceScreen.tsx` | **[unverified]** camera controls to review. | Tune default framing; verify touch orbit/zoom outdoors. |
| Roads, trees, flowers, facades, sky, horizon; at least one real spatial activity sample (tea: walk, sit, close-up, steam, pour, friend across) | `scenery.ts`, `outdoor.ts`, `world/places.ts` | **[code][sandbox]** Primitive-based low-poly scenery; activities currently open through panels. | Build tea (or one activity) as a real spatial interaction; reuse the same principle elsewhere; no new minigames. |

### P1 — map and game UI reskin (brief §15)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| Storybook map with clickable landmarks, current position, place name, roads, activity; remove technical placeholders | `WorldMap.tsx`, `world/places.ts` | **[code][sandbox]** Place graph and map exist; style per review still reads as web panel. | Reskin as illustrated map; clickable landmarks. |
| Backpack = collection codex; decorate catalog with furniture thumbnails; diary = paper book; album = photo book; record player = real controls; computer = retro CRT; Boo = character action + short bubble; fewer permanent prompts | `Nav.tsx`, `Decorate.tsx`, `Journal.tsx`, `InteractiveAlbum.tsx`, `OwnerGhost.tsx`/Boo, styles in `src/styles/` | **[partial]** Review: UI still reads as a web shell of cream rectangles, inputs, buttons. | Reskin each surface to its object metaphor; trim persistent hint text and duplicate buttons. |

### P0 — personal website visual, editor capability, ownership (brief §16)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| Three polished demo sites: warm journal, retro GeoCities, midnight starry; distinct layout/type/colour/images/content; all reproducible in the real editor | `src/demo/homes.ts`, `core/design.ts` (`STYLES`: retro, scrapbook, literary, blank), `ui/atelier/WebAtelier.tsx` | **[partial 2026-12-01, sandbox]** The visitor page itself already reads as a hand-made 2000s homepage (construction GIF, guestbook with a "saved copy" note, ghost, star rules, webring) — see `docs/v8.2/evidence/ui/02-visitor-page.png`. Two things hid it: the computer opened inside a cream web modal (now a floating CRT bezel with a hardware tray, `01-computer-on-desk.png`), and the room's task card floated on top of the guestbook (now hidden over the preview). Three distinct designs still unverified. | Refine the three to distinct, complete designs; prove every element can be made in the editor. |
| Verify drag / scale / rotate / layers / text / image / background / components; real game creations added to site; publish, independent visit, export, privacy isolation; emphasize user ownership | `WebAtelier.tsx`, `designOps.ts`, `publish.ts`, `core/exportZip.ts`, `tests/export-independence.test.ts`, `web-privacy.pbt.test.ts` | **[code][sandbox]** Editor, publish, export, privacy projection and independence tests exist; capability breadth to re-verify against the review's list. | Walk each editor operation on screen; confirm creation posts reach the site; keep private isolation green. |

### P0 — mobile experience (brief §17)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| 390×844 first frame shows the full room and character; touch orbit/zoom, furniture taps, diary, bag, site edit, outdoor exploration; camera over trusted HTTPS | `Home.tsx`, responsive styles, `CameraControl.tsx`, server/TLS deploy | **[sandbox]** Phone viewport emulated in headless Chromium; never a real phone. | Acceptance at 390×844 on an emulated viewport first; real-device run remains pending and must be labelled as such. Do not substitute a narrowed desktop window for phone acceptance. |

### P1 — Boo and daily return (brief §18)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| Boo feels alive: welcome, observe, sleep, deliver, accompany, real-memory feedback; no large chat settings panel | `core/boo.ts`, `booModel.ts`, `OwnerGhost.tsx`, pet care in `commands.ts` | **[partial]** Boo reactions and pet care exist; review wants more life and less settings surface. | Strengthen Boo actions/bubbles and memory references; fix existing entry points and persistence first. |
| Plant growth, daily discovery, weather, life records reflect real time; no forced check-in, stamina, or penalty | `src/growth/`, `core/welcome.ts`, `visits.ts` | **[partial]** Growth garden and welcome-back exist; changes while away are limited to season/date per `KNOWN_ISSUES.md`. | Fix existing systems' entry/persistence; Together Space and full community are out of scope for this release. |

### P0 — real Kiro evidence and online deploy (brief §19)

| Item | Locations | Baseline | V8.2 action |
|---|---|---|---|
| Keep and verify existing specs / steering / hooks | `.kiro/specs/`, `.kiro/steering/`, `.kiro/hooks/` | **[code]** 11 spec folders, 5 steering files, 5 hooks exist. Per `KNOWN_ISSUES.md`: no independent runtime record stored here; hooks' load in Kiro IDE unverified. | Inventory and reconcile steering (multiplayer scope drifted); record verification honestly. |
| Pick one unfinished real product task, run it through a real Kiro environment; record the Kiro process and resulting code changes | `docs/kiro-log.md`, `docs/KIRO_TASKS.md`, `docs/v8/KNOWN_ISSUES.md` §3 | **[none in repo]** No session transcripts, exports, screenshots, tool-call records, hook output, or Kiro version numbers are stored. | Execute one real Kiro session for a V8.2 task; save transcript/export/screenshot + commit SHA under `docs/v8.2/evidence/kiro/`. Plain git/test/deploy commands do not count. |
| Verify HTTPS, WebSocket, resource loading, data volume, health check, rollback; do not overwrite existing production | `deploy/`, `server/`, `docs/v8/DEPLOY.md` | **[code][unverified]** Deployment scripts exist but have never run on a real server; no DNS/SSH in sandbox. | Reuse the existing V8 deploy layout; checklist HTTPS/WS/volume/health/rollback; owner runs the production-side step. |

### P0 — final recording and delivery evidence (brief §20)

| Segment | Content | Baseline |
|---|---|---|
| A | 90 s move-in and life in the home | pending recording |
| B | 90 s gesture magic and keepsaking | pending recording |
| C | 90 s website edit, publish, independent export | pending recording |
| D | Two-user real gift and visit | pending recording |
| E | Real-phone experience | pending recording |

Keep the full raw recording including waits, failures, and recovery. Provide timestamped keyframes
and actual acceptance results. Story beats follow `docs/submission/DEMO_SCRIPT_3MIN.md`, updated
once the loop closes.

## 4. Schedule (directional, not a verified time estimate)

| Date | Must finish | Drop / defer |
|---|---|---|
| Dec 1 | Gesture keepsake loop, character lock-in, core creation→keep→place chain | New minigames |
| Dec 2 | Website art, immersive interactions, mobile viewport, deploy checklist | Full community |
| Dec 3 | Real acceptance passes, Kiro evidence, formal demo video | Large architecture refactor |
| Dec 4 | Submit; fix submission blockers | Non-essential new features |

## 5. Evidence protocol

1. Every workstream above closes only when its artifact is under `docs/v8.2/evidence/`:
   - code change: commit SHA + test command and output;
   - visual change: labelled screenshot or video frame with viewport and time;
   - privacy claim: the privacy/export test run that proves it;
   - device claim: device, OS, browser, camera model, and recorded result.
2. If a check could only run in the headless sandbox, the record says so; it must not be presented
   as a real-device result.
3. Known unverifiable items (DNS, SSH, real phone, real webcam, Safari) stay listed as pending
   rather than claimed done.
4. Update this file's status column as work lands; do not overwrite earlier baseline records.
