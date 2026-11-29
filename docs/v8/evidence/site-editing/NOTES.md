# Website free editing (workstream D)

Branch `v8/ws-site`, based on `39a175f`. Everything here was checked in **headless Chromium only**
(desktop mouse, and a 390x844 context with CDP touch events). No real phone, no real finger, no Safari or Firefox.

## What was built

1. **Tests and fixes for the free canvas that already existed.**
   `designArb` now generates free pages and every optional layout field. New `tests/design-free.test.ts`;
   `tests/export-independence.test.ts` also serves a free-canvas export from `/` and from `/@moon/`.
   Real bugs found and fixed: a widget could extend past the canvas (`x + width > 100`), a widget's tilt was
   overridden by the canvas angle on free pages, equal layers were stacked by markup order, and the floating
   ghost (z-index 20) could sit under layered widgets.
2. **Pure operations** in `designOps.ts`: `setPageFree`/`toFreeLayout` (nothing stacks; measured grid when the
   editor can see it, an estimate otherwise), `alignWidgets`, `distributeWidgets` (equal gaps),
   `restack`/`bringToFront`/`sendToBack`/`bringForward`/`sendBackward`, `moveWidgetsBy` (rigid, stops at the edge),
   `setCanvasBox` (x + width <= 100), `setGroup`, `withGroupMates`, and `duplicateWidget` offsets the copy on a free page.
   The inline distribute code is gone from `WebAtelier.tsx`.
   Phone order: the markup keeps the design order; on phones a free page is reflowed by CSS `order` in reading order
   (top to bottom, then left to right).
3. **Editor** (`PreviewFrame.tsx`, `FreeToolbar.tsx`, `geometry.ts`, `src/styles/atelier-free.css`):
   the preview iframe is drawn at a fixed desktop width (>= 1024px) and scaled to fit, so the `clientWidth > 640`
   gate is gone and a free canvas is edited as desktop visitors see it, also in a 390px editor. An overlay carries
   whole-widget drag, four corner resize handles (opposite corner stays put, also when rotated), a rotate handle
   (Shift, the "Turn in 15° steps" toggle, or a 350ms hold on touch snaps to 15°; light magnet at 0/90/180),
   snapping to page edges/centre and to other widgets with visible guides (Alt turns it off), shift/ctrl/cmd-click
   and a "Select several" toggle, arrow-key nudging (4px, Shift 24px), Escape clears the selection, and a toolbar
   for align / spread evenly / stacking / group. Each gesture ends in one `DesignOp`, so one undo step; key bursts
   less than 1.2s apart merge into one step (existing keyed merge). Ctrl/Cmd+Z/Y still work. Handles have a 44px hit
   area on coarse pointers; the toolbar buttons are 44px there; nothing animates under `prefers-reduced-motion`.
   The UI says that phone visitors get one column in reading order.
4. **`creation` component** (`CreationFields.tsx`, `siteFiles.ts`, `design.ts`): a card for one of the owner's entries
   (`{heading, postId?, caption?, showImage}`). `publicDesign` drops the widget unless its entry is public (and, for
   gifts, shareable and in the public projection); the renderer reads only `pub.posts/assets/gifts`; `designAssetRefs`
   adds nothing; a missing entry is a `designIssue`; deleting an entry removes its cards (`forgetPostInDesign`).
   Choosing a private entry shows "Make this entry public so it can appear on your website?"; only "Make it public
   and show it" calls the existing `setVisibility`. "Keep it private" leaves the entry private and the component empty.
5. Stale comments in `design.ts` and `siteCss.ts` fixed; the dead `shareableIds` in `privacy.ts` is now the gift
   lists passed to `publicDesign`.

## How it was verified

Unit and property tests (vitest, one file at a time):

| File | Result |
| --- | --- |
| `tests/design-free.test.ts` (CSS only inside `@media (min-width:641px)`, bounded numbers, x+width<=100, angle/layer/size emitted, tilt kept, stacking, phone order, generators do produce free pages) | pass |
| `tests/design-ops-free.test.ts` (grid to canvas, align, distribute, stacking, move/box clamp, duplicate; unit and property) | pass |
| `tests/design-geometry.test.ts` (snapping, angles, rotated resize keeps the opposite corner) | pass |
| `tests/site-creation.test.ts` (private entry never in pages, CSS, `site.json`, `feed.xml`, assets, ZIP, preview of draft and published; public renders image + link; gifts; delete; RSS byte-identical; properties over arbitrary projects) | pass |
| `tests/site-core.pbt.test.ts` (P1, P2, P3, P4, P6, P7), `tests/web-privacy.pbt.test.ts` (W1, W2 extended for creation) | pass with free pages and creation widgets generated |
| `tests/export-independence.test.ts`, `site-core.test.ts`, `cross-view.pbt.test.ts`, `editor.pbt.test.ts`, `archive/ghost/portability/room.pbt`, `boo`, `demo`, `server` | pass |

`npx tsc --noEmit` is clean at every commit.

Headless Chromium drives (e2e build served by `server/index.ts` on port 8791; scripts are in this folder):

* `drive-free-editing.mjs`: **31/31 checks** (three consecutive full runs after the script fix: 31/31, 31/31, 31/31;
  one earlier run failed the nudge-undo check because the key presses were sent one by one and were more than 1.2s apart;
  the script now sends them back to back). Desktop mouse: switch grid to free keeps positions, drag, undo/redo of one drag,
  resize, rotate, Shift snaps to 15°, arrow nudges and one Ctrl+Z, shift-click multi-select, align, spread, bring to front,
  overlapping components, phone view of a free page (normal flow, reading order equals canvas order, 390 wide).
  390x844 touch (Chromium touch emulation via CDP `Input.dispatchTouchEvent`, **not a phone**): free canvas on, frame shown at 37%,
  tap selects without opening the drawer, touch drag, one undo, 44x44 handle, resize, rotate in 15° steps, Select several,
  align, dragging empty space scrolls the stage.
* `drive-creation.mjs`: **17/17 checks**: picking a public entry (no question), picking a private one (question shown,
  nothing changed yet), "Keep it private" (entry still private, component empty), publish (live page, RSS and `site.json`
  contain nothing private), consent (entry public, component set), Undo (component empty, visibility unchanged), publish again
  (both cards), export ZIP, served by `scripts/static-server.mjs` with the platform origin blocked: cards render with loaded
  pictures, the link opens the entry page, no request to the platform. One earlier run timed out waiting for the exported page
  behind the 3D visitor room (software GL is slow); it passed on the next run.

Screenshots (all headless Chromium; names say what they are):
`desktop-01-free-canvas.png`, `desktop-02-dragging-with-guides.png`, `desktop-03-resized.png`, `desktop-04-rotating.png`,
`desktop-05-multi-select.png`, `desktop-06-aligned.png`, `desktop-07-phone-view-of-free-page.png`,
`touch-01-editor-390x844-grid.png`, `touch-02-free-canvas-scaled.png`, `touch-03-after-drag-resize-rotate.png`,
`touch-04-several-aligned.png`, `creation-01-public-entry-card.png`, `creation-02-consent-step.png`,
`creation-03-after-consent.png`, `creation-04-exported-on-static-host.png`.

## Not verified / known limits

* Real phones, real fingers, real browsers other than headless Chromium. Touch means CDP touch events. Pinch zoom, iOS
  Safari rubber-banding and the on-screen keyboard were not tried.
* `scripts/e2e-atelier.mjs` / `.sh` was **not run**. It clicks components inside the preview iframe
  (`frame().locator('.t-boo').last().click()`); the iframe no longer receives pointer events (the overlay does), so that
  step needs `page.locator('.af-pad[aria-label*="Boo"]').click()`. The script is outside this workstream's file list.
* Components stacked under another component cannot be picked by clicking the covered part; use the outline list.
* Rotated widgets are snapped using their unrotated boxes; snapping is off while a rotated widget is being resized.
* A free page is edited in the Desktop view. On a 390px editor the top bar now shows the Desktop/Phone switch
  (style.css hid it); turning the free canvas on switches to Desktop automatically.
* On a phone-width editor, switching a grid page to free uses an estimate of the row heights (the phone view cannot measure
  the desktop grid); in the Desktop view it uses the measured boxes.
* Reordering by CSS `order` on phones means keyboard/screen-reader order on a phone follows the markup (design order),
  which can differ from the visual order. The alternative (markup in reading order) breaks `cross-view.pbt.test.ts` B1,
  which asserts the markup order equals the design order, and that file is outside this workstream's list.
* The e2e build logs two `404` console errors on first load; not traced.
* `README.md` line 38 still says layout is "not free absolute positioning" (outside the file list).

## Compatibility

`creation` is a new member of the widget content union, `postId`/`caption` are optional, `DESIGN_VERSION` is unchanged.
A design that contains a creation widget will be rejected by an older build (same as `jarlamp`). Designs without it are
unchanged and open in older builds. Saves from older builds open fine.
