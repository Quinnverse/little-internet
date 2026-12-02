# Known issues and what was not verified (final, 2026-12-02)

## Verified on real hardware

| Item | Result |
|---|---|
| Real GPU, real Chrome, macOS | **24/24 checks passed** on the owner's Apple M4. Chrome reported `ANGLE (Apple, ANGLE Metal Renderer: Apple M4)`, not SwiftShader. Evidence: `docs/final-cut/evidence/gpu3/verify-flow.md` |
| Frame pacing in the 3D room | p50 33.3 ms, p95 50.1 ms at 1280×800 in the verification run |
| Offline ZIP, real 3D | The exported copy opened from `file://` in a fresh Chrome, produced a 1280×800 WebGL frame with 575 sampled colours and 4096 opaque samples, and made no request to the platform server |
| Live HTTPS, nginx, WebSocket | 13/13 live checks; `wss://…/presence` returned `welcome` and `pong` |
| Film recording | Four segments recorded in real time on the Mac (`.film-work/segments/*.json` all say `"mode": "realtime"`), not frame-stepped in the cloud |
| Mobile layout | Checked at 390×844 CSS pixels in Chrome: no horizontal scroll on the public page and the starry page |

## Not verified, and not faked

| Item | State |
|---|---|
| A real hand in front of a real camera | **Still not run.** The entry point, the “Input: camera hand” pill and the protocol exist (`HAND_TEST.md`). Gesture logic is covered by unit tests with synthetic landmarks. The film keeps the mouse-drawn star and says so. |
| A real phone (iOS Safari, Android Chrome), including the phone camera | Not tested. The 390 px checks are emulation, not a device. |
| Safari / Firefox | Not run. |
| Access from inside mainland China | Not tested. The live domain was fetched from outside it. |
| Human listening of the final mix | Levels were measured (`mean -21.1 dB`, peak `-2.4 dB`, no clipping) but nobody has listened critically. Check before uploading. |
| Chinese strings | Written without a native review (including the new `星空收藏馆` style labels and copy). |

## Found, not fixed

1. **Address collision.** A visitor who types “Rowan” at the front door gets the slug `rowan`, which the live demo
   already owns. The server refuses their publish with 403 (correct, nothing is overwritten) but the dialog shows a
   raw error, not a friendly “this address is taken” message. This is the task suggested for a Kiro IDE clip.
2. **The room at 06:00 looks flat and grey.** The room lighting follows the clock. The film was recorded with the
   page clock set to 22:40, a normal evening in the product, not an effect added in editing. Judges opening it in
   daylight see the daylight room.
3. **Boo’s welcome bubble covers the character** on the first frame of the room until it is dismissed (“I’ll look
   around”). The film dismisses it with a real click.
4. **The starter site shows the same star four times** (gallery, creation card, diary thumbnail, keepsake drawer).
   That is the point of one memory in many places, but on a page with one entry it looks repetitive.
5. **Grid gaps.** On desktop the Starry Cabinet grid leaves empty cells next to short panels (Boo, webring). It is a
   responsive grid, not a free canvas; the free canvas exists in the editor.
6. **Dead-looking nav.** The visitor page starts with a 3D front-door scene; “Skip to website” is required to read
   the page. Crawlers see the page directly.
7. **Marquee starts off-screen.** The starry welcome line is a 16 s marquee (`padding-left:100%`); a screenshot taken
   in the first seconds shows only a fragment. `prefers-reduced-motion` centers it. Evidence screenshots use reduced
   motion so the line is readable. This is a style choice, not a broken layout.
8. **The old Rowan is still reachable** at `/@rowan-classic/` and inside the new volume archive
   `/data/archive/rowan-before-starry-20261202`. It is kept for rollback and provenance, not linked from the site.

## About the recording

- All four segments were recorded in a visible Chrome window on the Mac in real time. The earlier cloud
  frame-stepped cut is gone.
- The published address shown during the publish step is the film server’s local address. The live domain was
  verified separately; the film does not claim the local address is the public one.
- The cursor, the narration caption and the one-line notes are drawn into the page by the recorder. Nothing else is
  composited.
- The “Drawn here with a mouse” note is real: the star in the film was drawn with a mouse.
- The Kiro card is built from real repository files (spec, tasks, commit, test output). It is **not** a screen
  recording of Kiro, and the film never shows a fake Kiro execution.
- The final film is 2:53.08 (173.08 s), under the 180 s limit; there is no 40 s static website shot.

## Eligibility note

The Kiroween 2026 page says only projects built between 30 October and 4 December 2026 are eligible. The first
commit in this repository is 2026-11-23. See `RULES_CHECK.md`.
