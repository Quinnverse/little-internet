# Known issues and what was not verified (2026-12-02)

## Not verified on anything real

| Item | State |
|---|---|
| A real hand in front of a real camera | **Never run.** The entry point, the "Input: camera hand" pill and the protocol exist (`HAND_TEST.md`). Gesture logic is covered by unit tests with synthetic landmarks. |
| A real phone (iOS Safari, Android Chrome), including the phone camera | Not tested. Layout was checked at 390 px in headless Chromium: no horizontal scroll on the public page. |
| Safari / Firefox | Not run. |
| A real GPU | Not run by me. Everything I ran used Chromium with a software GPU (about 5 frames per second in the 3D room). Frame rate on your Mac is unmeasured. |
| Access from inside mainland China | Not tested. The live domain was fetched from outside it. |
| The WebSocket on the live domain | Not exercised (a connection registers as a visitor). |
| Audio | Narration is a synthetic voice I did not listen to. Music is generated in code. Check both before uploading. |
| Chinese strings | Written without a native review (including the new `星空收藏馆` style labels and copy). |

## Found, not fixed

1. **The live domain does not have this branch.** It runs `022cd21`; see `DEPLOY.md` for the exact difference.
2. **The live webring is empty and the demo homes are missing.** `/api/ring` returns no homes and `@the-book-nook`, `@somewhere-by-the-sea`, `@the-midnight-internet` are 404. The first screen's "look at three published demo homes" leads to 404 on the live domain until `seed-demo.mjs` is run against it.
3. **No security headers on the live app shell** (`DEPLOY.md` has the nginx lines).
4. **Address collision.** A visitor who types "Rowan" at the front door gets the slug `rowan`, which the live demo already owns. The server refuses their publish with 403 (correct, nothing is overwritten) but the dialog shows no friendly message. This is the task suggested for the Kiro IDE clip.
5. **The room at 06:00 looks flat and grey.** The room's lighting follows the clock. The film was recorded with the page clock set to 22:40, which is a normal evening in the product, not an effect added in editing. Judges opening it in daylight see the daylight room.
6. **Boo's welcome bubble covers the character** on the first frame of the room until it is dismissed ("I'll look around"). The film dismisses it with a real click.
7. **The starter site shows the same star four times** (gallery, creation card, diary thumbnail, keepsake drawer). That is the point of one memory in many places, but on a page with one entry it looks repetitive.
8. **Grid gaps.** On desktop the Starry Cabinet grid leaves empty cells next to short panels (Boo, webring). It is a responsive grid, not a free canvas; the free canvas exists in the editor.
9. **Dead-looking nav.** The visitor page starts with a 3D front-door scene; "Skip to website" is required to read the page. Crawlers see the page directly.

## About the recording

- Segments A and B1 were recorded in a cloud sandbox with a **frame-stepped recorder** (page clock paused, advanced one frame at a time, one screenshot per frame). The picture is the real product driven through the real UI, at the right speed, but it is **not a recording of real-time performance**: it hides load times and frame rate. The scripts for the Mac use real-time recording instead (`FILM_MODE=realtime`).
- Segment B2 stalled in that environment: after the Publish click every screenshot timed out. The same flow passes in an ordinary real-time browser (23 of 23 checks in `evidence/verify/verify-flow.md`), so this is a recorder problem in a software-GPU sandbox, not a product fault. It was not investigated further.
- The cursor, the narration caption and the one-line notes are drawn into the page by the recorder. Nothing else is composited.
- The "Drawn here with a mouse" note is real: the star in the film was drawn with a mouse.

## Eligibility note

The Kiroween 2026 page says only projects built between 30 October and 4 December 2026 are eligible. The first commit in this repository is 2026-11-23. See `RULES_CHECK.md`.
