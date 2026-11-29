# Gesture experiences (workstream B1): evidence notes

Branch `v8/ws-gesture`. Everything below was run in **headless Chromium with software GL (SwiftShader)** on a build made with
`vite build --mode e2e`. There was **no real camera, no real hand and no touch screen**. Where a "hand" appears it is synthetic
landmarks from `tests/perception-fixtures.ts` fed through `window.__liFeedHands` (the DEV/e2e hook in SkyHill and NightWindow).
Those files are named `*synthetic*`. They show that the controller, the sky and the UI respond; they say nothing about how well
the real tracker recognises real hands. Pointer input is Playwright mouse events, not a finger or a pen.

The software renderer runs the sky at a fraction of real time, so what the screenshots show is sky-time, not wall-clock.

## What was run

| Script (`scripts/`) | Covers |
|---|---|
| `ev-star1.mjs`, `ev-star2.mjs` | Night window: synthetic hand draw, fist gather, two-hand orb (narrow and wide) then launch, every pattern from the picker, a star drawn with the mouse and fired with Space, Keep this sky, the viewer, synthetic two-hand heart opening the keepsake |
| `fog.mjs` | Window panel -> Fog the glass, mouse drags, regrowth sampling, Photograph, saved confirmation |
| `heart.mjs` | Heart keepsake animation, Keep, Put it in my room, postcard text, Make the postcard, Hang the postcard |
| `ev-misc.mjs` | `prefers-reduced-motion` run (sky, heart, fog), and a Chinese-UI run (see limits) |
| `lib.mjs`, `with.sh` | Shared start-up (demo home) and server wrapper. Paths are absolute to the sandbox |

## What was verified

Unit tests (node, `npx vitest --run` on the files below; 143 tests pass together with the room, assets, perception, fireflies
and placement suites):

* `tests/gesture-patterns.test.ts`: size mapping (monotone, clamped, NaN-safe); the six preset patterns have distinct profiles
  (radius spread, trails, centre of mass, life) and a bigger size reaches at least 2.2x further for each; reduced motion and a weak
  charge give fewer sparks; outlines (heart, star, spiral) stay in the unit square; a drawn stroke is resampled at even arc length,
  centred, aspect kept, never over the point budget (180, or 90 with reduced motion); tap/speck/NaN make no shape and a
  `custom` firework then falls back to a peony; the stroke collector applies the screen aspect; sound plans differ per pattern,
  bigger is louder and lower, reduced motion drops the thump and crackle.
* `tests/starlight.test.ts` (added): `orbSize` mapping; orb command carries `size`; a launch soon after a wide ball is bigger than
  after a narrow ball; no ball means no `size`; the size is used once, expires after 6 s, and `reset()` forgets it.
* `tests/gesture-fog.test.ts`: starts fully fogged; soft brush; edge/NaN safety; a fast line is unbroken; regrowth reaches full
  fog at the set time for 20/30/40 s, waits 1.5 s after the last wipe and does not run while the owner keeps writing; running
  drops never hold regrowth back; stroke smoother keeps ends, spacing and rounds off a zig-zag.
* `tests/gesture-heart.test.ts`: every heart particle starts away and ends on the outline or inside the heart; two beats; settles to
  a smaller steady heart; no pulse with reduced motion.
* `tests/gesture-creations.test.ts`: `saveCreation` makes a **private** `photo` post with one image asset and tags
  `creation` + the given tags; it is absent from `publicProjection` until `setVisibility(..., 'public')` is run separately;
  empty or non-image blobs are refused with a message; the `heart` object places on shelf/desk/sill only, passes schema
  validation, is hidden from visitors with its private post, and reports "no free spot" when full; a postcard can be hung on the wall.

Browser runs (synthetic hands / mouse / buttons, software GL):

* **Star magic.** Two-hand orb to launch: a narrow ball gave size 0.065 (115 sparks, small ring), a wide ball size 0.617 (179 sparks,
  large ring), and the picker's slider followed the hands ("Set by your hands"). Seven patterns fire from the picker with no camera
  (`star-5-pattern-*`, `star-4-*`). A five-point star drawn with the mouse stayed in view as a guide, then Space fired it as a
  firework of that shape (`star-6`, `star-7`). The flash visibly lights the sky and ground. Keep this sky saved a 784x464 JPEG
  (about 22 KB) that shows in the confirmation and the viewer.
* **Fog glass.** Opened from the window panel (`fog-0`). A real capture of the room is behind the glass (`__liFog.hasBackdrop()` was true);
  mouse strokes leave clear glass with a wet edge (`fog-2`); on the "soon / 20 s" setting the fogged share went
  0.965 -> 0.988 -> 0.9988 over about 11 s of wall-clock (the first 1.5 s is the pause). Photograph saved a 1280x800 PNG of about 1.8 MB
  (`fog-4`). Keyboard wipe (arrows + Space) cleared 668 grid cells. Escape closes.
* **Heart keepsake.** Button route and synthetic two-hand-heart route both open it. Assembles, beats, settles into a glass heart
  (`heart-1..3`). Keep made a private photo; "Put it in my room" added a `memory:` hotspot to the room (before: 3, after: 5 with the postcard);
  Make the postcard + Hang the postcard worked (`heart-5`, `heart-6`). The glass heart on a shelf shows as a rose glow among the books
  (the 3D object was looked at in one screenshot only; it is small and half hidden by the books on that slot).
* **Reduced motion.** With `prefers-reduced-motion: reduce` emulated: a peony had 121 sparks and flash 0.26 (normal: 334 and 0.52);
  the heart keepsake opens already settled; the fog glass creates no running drops.

## What was NOT verified

* **No real camera, hand or device.** Pinch-to-wipe in the fog glass is wired to `CameraControl mode="draw"` (a pinch is `begin/point/end`)
  but was never exercised, not even synthetically. The hand-to-size mapping was exercised only with synthetic landmarks.
* **No sound was heard.** Sounds are synthesised Web Audio and the plans are unit-tested; nothing here proves how they sound,
  or that autoplay rules let them play on a given browser.
* **Touch and pen.** Pointer events are used throughout (`touch-action: none`, pen pressure scales the brush), but no touch or pen device was tried.
* **Chinese UI.** `src/editor/i18nGesture.ts` has every string in Chinese, but this sandbox has no CJK font, so the zh screenshots rendered blank
  and were discarded. The zh run only proved the flow works with the language switched.
* **Send to a friend** shows when the host supplies it (Home does, for the night window and the heart panel) and calls the existing
  `setHeartLetter(true)` + People sheet flow. Clicking it was not exercised.
* **Presence.** On Star Hill other players still see a plain firework (the presence message has no pattern field); the shape stays local. Said in the picker.
* The published-site room runtime (`src/runtime/room.bundle.js`) was **not rebuilt**; until `npm run build:runtime` runs, visitors' rooms cannot draw a heart object (an old bundle falls back to a book for unknown kinds).
* Sky timing: bursts were measured through `NightSky.lastBurst`/`burstCount`, which are test hooks I added.

## Integration notes for the main agent

Changes outside my own folders are small and marked `// gesture` in the diff:

* `src/editor/ui/Home.tsx`: imports `FogGlass`, `HeartKeepsake`, `tg as tgg`; Panel kinds `fog` and `heart`; two buttons in the existing `light` panel
  ("Fog the glass", "Make a heart"); two render lines; `NightWindow` gets `onSendHeart`.
* `src/editor/ui/sfx.ts`: one new export, `soundContext()` (the shared AudioContext, null when muted).
* `src/core/room.ts`: `'heart'` added to `MEMORY_KINDS` and `KIND_GROUPS` (`['shelf','desk','sill']`).
* `src/room3d/kit.ts`, `src/room3d/builders.ts`: `heart` entries calling `gesture/heartModel.ts` (code-drawn; breathing via the room's `uWind` clock, so it stands still with reduced motion).

**Still needed, in files I was told not to edit** (otherwise the keepsake picker in `EntrySheet` shows a blank label and icon for the new kind):

```diff
--- a/src/editor/i18n.ts   (en block, next to 'kind.ticket')
+  'kind.heart': 'Glass heart',
--- a/src/editor/i18n.ts   (zh block, next to 'kind.ticket')
+  'kind.heart': '玻璃心',
--- a/src/editor/ui/Decorate.tsx   (KIND_ICON, next to ticket)
+  heart: 'star',   // or a new 'heart' icon in icons.tsx
```

Compatibility: a save that holds a `heart` memory object (and any older app version) is refused by older builds, the same as `jarlamp`, `bed` and `couch`.
Creations are ordinary posts and assets, so older apps read those.

Not built: shadow puppets, pumpkin carving, music-reactive particles (deliverable D).
