# Known issues and what was not verified (final, 2026-12-02)

## Verified on real hardware

| Item | Result |
|---|---|
| Real GPU, real Chrome, macOS | **24/24 checks passed** on the owner's Apple M4. Chrome reported `ANGLE (Apple, ANGLE Metal Renderer: Apple M4)`, not SwiftShader. Evidence: `docs/final-cut/evidence/gpu3/verify-flow.md` |
| Frame pacing in the 3D room | p50 33.3 ms, p95 50.1 ms at 1280×800 in the verification run |
| Offline ZIP, real 3D | The exported copy opened from `file://` in a fresh Chrome, produced a 1280×800 WebGL frame with 575 sampled colours and 4096 opaque samples, and made no request to the platform server. The packaged deliverable `rowan-site.zip` was re-checked after zipping: 1024×640, 695 colours, 6,757 opaque samples, zero HTTP requests. |
| Live HTTPS, nginx, WebSocket | 13/13 live checks; `wss://…/presence` returned `welcome` and `pong` |
| Film recording | Four segments recorded in real time on the Mac (`.film-work/segments/*.json` all say `"mode": "realtime"`), not frame-stepped in the cloud. The final gesture beat is a clearly labelled **simulated concept**, not a real-hand capture. |
| Address collision | PUT to an owned slug with a different key now returns **409** and the message “That address is already taken. Choose another address.”; the publish dialog offers an inline new-address field. Live-tested 2026-12-02. |
| Visitor entries | A published home now offers **Visit the 3D home** and **Read the website** side by side, with the line “Walk in, or read the website. Both are the same home.” Seen on the live `@the-book-nook` page after re-publishing the three demos with the final build. |
| Mobile layout | Checked at 390×844 CSS pixels in Chrome: no horizontal scroll on the public page and the starry page |

## Not verified, and not faked

| Item | State |
|---|---|
| A real hand in front of a real camera | **Run twice, formal pass pending.** In the first session the hand holding the phone was the only hand seen; the two-hand heart and Keep passed. In the second the free index finger drew, but small writing was judged unstable. A 30 fps + One Euro + finer-ribbon build is ready and has not been re-tested. The film keeps the mouse-drawn star and says so. |
| A real phone (iOS Safari, Android Chrome), including the phone camera | Not tested. The 390 px checks are emulation, not a device. |
| Safari / Firefox | Not run. |
| Access from inside mainland China | Not tested. The live domain was fetched from outside it. |
| Human listening of the final mix | Levels were measured (`mean -21.1 dB`, peak `-2.4 dB`, no clipping) but nobody has listened critically. Check before uploading. |
| Chinese strings | Written without a native review (including the new `星空收藏馆` style labels and copy). |

## Found, not fixed

1. **The room at 06:00 looks flat and grey.** The room lighting follows the clock. The film was recorded with the
   page clock set to 22:40, a normal evening in the product, not an effect added in editing. Judges opening it in
   daylight see the daylight room.
2. **Boo’s welcome bubble covers the character** on the first frame of the room until it is dismissed (“I’ll look
   around”). The film dismisses it with a real click.
3. **The starter site shows the same star four times** (gallery, creation card, diary thumbnail, keepsake drawer).
   That is the point of one memory in many places, but on a page with one entry it looks repetitive.
4. **Grid gaps.** On desktop the Starry Cabinet grid leaves empty cells next to short panels (Boo, webring). It is a
   responsive grid, not a free canvas; the free canvas exists in the editor.
5. **Marquee starts off-screen.** The starry welcome line is a 16 s marquee (`padding-left:100%`); a screenshot taken
   in the first seconds shows only a fragment. `prefers-reduced-motion` centers it. Evidence screenshots use reduced
   motion so the line is readable. This is a style choice, not a broken layout.
6. **The old Rowan is still reachable** at `/@rowan-classic/` and inside the new volume archive
   `/data/archive/rowan-before-starry-20261202`. It is kept for rollback and provenance, not linked from the site.
7. **Camera handwriting is still limited by the model, not only by the filter.** A real-hand session on
   2026-12-02 drew a continuous line but the owner judged small letters unstable. The camera now looks at 30 fps
   when the machine keeps up, a median + One Euro filter runs on the fingertip, the starlight trail lives 90 s and
   the ribbon is finer. A real-hand pass on “kiroween little internet” has **not** been repeated yet; treat camera
   small text as unverified until `HAND_TEST.md` row 1b is filled in. The film does **not** claim a pass: its
   gesture beat is labelled `SIMULATED CONCEPT — NOT LIVE HAND TRACKING`.

## Fixed in this freeze

- **Address collision.** PUT to an owned slug with a different key now returns **409** with a friendly message; the
  publish dialog keeps a new-address field inline so the visitor can choose another address without losing the draft.
  Live test: `PUT /api/sites/the-book-nook` with a different key → 409
  `{"error":"That address is already taken. Choose another address."}`.
- **Dead-looking visitor nav.** A published home now shows two primary choices: **Visit the 3D home** and **Read the
  website**, plus the line “Walk in, or read the website. Both are the same home.” The three demo homes and `@rowan`
  were re-published with this build; the live `@the-book-nook` page shows both entries.

## About the recording

- All four segments were recorded in a visible Chrome window on the Mac in real time. The earlier cloud
  frame-stepped cut is gone.
- The published address shown during the publish step is the film server’s local address. The live domain was
  verified separately; the film does not claim the local address is the public one.
- The cursor, the narration caption and the one-line notes are drawn into the page by the recorder. Nothing else is
  composited.
- The gesture beat in the final film is a **simulated concept** built from the owner’s real camera preview and a
  generated star trail. It is labelled on screen: `SIMULATED CONCEPT — NOT LIVE HAND TRACKING`. It is not a real-hand
  pass, and the film never says it is.
- The Kiro card now walks through four real repository artifacts in sequence, each enlarged: the requirement, the
  tasks and passing test output, the commit stat, and the published Starry Cabinet page. It is **not** a screen
  recording of Kiro, and the film never shows a fake Kiro execution.
- The final film is 2:53.08 (173.08 s), under the 180 s limit; there is no 40 s static website shot. The opening
  three seconds show the room, and the old four-column Kiro card has been replaced by the enlarged sequence.

## Eligibility note

The Kiroween 2026 page says only projects built between 30 October and 4 December 2026 are eligible. The first
commit in this repository is 2026-11-23. See `RULES_CHECK.md`.
