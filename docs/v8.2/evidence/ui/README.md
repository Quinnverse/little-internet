# The room shot, and the computer as an object

Date: 2026-12-01, headless Chromium (SwiftShader), 1440×900, owner flow (Move in → front door → I'll look around).

## The room shot was framed from inside the wall

The first real in-room frame was a floor-level close-up: floor filled half the screen, the ceiling was gone, and the
sofa's back cut the owner off at the knee. It was not drift — it settled there and stayed.

Cause: the overview asks for radius 7.2, then `keepClear` pulls the camera inside `roomBox` (a cabin is only
5.9 × 5.9 × 2.35), so the "overview" ended up standing in the corner of the room it was supposed to show. The room
is a dollhouse: the camera has to stand outside it and let the wall in the way fade, which is exactly what
`avoid: 'fade'` is for. `src/room3d/view.ts` now passes `room: null` in overview mode only; every mode where the
camera is a body in the room still gets the box.

`00-room-overview.png` — same load, after the fix: wall of photos, window, shelf, desk, record player, the owner and
Boo all in frame, ceiling and floor boards visible. This is the frame §11 asks for; it is also the frame the video
should open on.

## The computer was a web modal about a computer

Opening it drew the CRT inside the cream `.sheet` — a dialog. The bezel, screen, wallpaper tray were all correct and
all hidden inside a bordered card with a title bar, which is the "网页套壳" read.

`src/style.css` now gives the `skin-device` sheet no card of its own: the bezel floats over the room, the close button
floats above it, and the wallpaper control is a dark tray of hardware bolted under the screen. Also, no editor chrome
survives on a visitor's page any more — the room's task card used to sit on top of the guestbook
(`body:has(.preview) .guide`).

`01-computer-on-desk.png`, `02-visitor-page.png`.

## What the visitor page already is

`02-visitor-page.png` is the part of this project that already earns its concept score: a hand-made 2000s homepage —
construction GIF, guestbook with a "this is a saved copy, notes can only be left on the live site" note, a ghost,
star rules, a webring. Nothing here needed inventing; it needed to stop being buried behind a modal, and it needed to
be reachable in the demo in under a minute.

## Not done here

The three example sites, the decoration editor's range, publishing/export and the privacy split are still unverified
end to end (tracker #9). This pass only changed how the computer looks when you open it and how the room is framed.
