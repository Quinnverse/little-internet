# Real-hand test (Mac, about 10 minutes)

**Status when this file was written: not run.** No real hand has been tracked by this build. Everything the
sandbox did used a mouse, and the film says so. This protocol exists so that the first real run produces
evidence, not a claim.

## Run it

```bash
./scripts/mac-hand-test.sh
```

It builds the app, starts the real server on `http://localhost:8787` (localhost is a secure context, so the browser
offers the camera) and opens it. Then: enter a name, open the door, **World > Star hill**, press
**Paint with your hands**, allow the camera.

## How to know it is a hand and not the mouse

The pill under the title of Star Hill says where the last input came from:

| Pill | Meaning |
|---|---|
| `Input: camera hand · 214` | A hand in front of the camera is driving the sky. The number is frames with a hand. |
| `Input: mouse` / `touch` / `pen` | Pointer input. Not a camera test. |
| `Input: waiting for your hand` | Camera is on, no hand seen yet. |

A clip only counts if the pill reads `camera hand` in the same shot as your hand.

## What to record

One continuous screen recording with the webcam preview and your real hand in frame (a phone filming the screen
is fine). Say the gesture out loud before each one so the cut points are obvious.

| # | Gesture | Expected on screen | Pass? | Notes |
|---|---|---|---|---|
| 1 | Index finger up, move it | A golden trail follows the fingertip, no jumps | | |
| 2 | Lift the finger / drop the hand | The trail ends, the next stroke is not joined to it | | |
| 3 | Close the hand into a fist and hold ~1.5 s | Light gathers, grows with the hold | | |
| 4 | Open the hand | A firework launches, layered, with afterglow and sound | | |
| 5 | Two hands, make a heart | A heart appears in the sky and the keepsake is offered | | |
| 6 | Name it, press **Keep this starlight** | `Kept` message, Boo catches the print | | |
| 7 | Press **Hang at home**, go home | The print is on the wall; reload the page, it is still there | | |

## Things this protocol is for

- **Mirroring.** Raise the hand on the right of the preview. The trail must be on the right of the sky.
- **Dim room, glasses, a hand held at the edge of the frame.** Note what breaks; it is useful, not a failure.
- **Mouse and touch still work.** Press **Stop the camera**; the pill goes back to `Input: mouse`.
- **Frame rate.** Note the Mac model and browser. Chrome and Safari behave differently with the camera.

## Results (fill in, then commit this file)

- Device / OS / browser: ____________
- Camera: ____________  Lighting: ____________
- Date: ____________  Recording file: ____________
- Gestures that passed: ____________
- Gestures that failed or felt wrong: ____________

## Adding the clip to the film

Drop the clip at `docs/final-cut/footage/real-hand.mp4` (any size, ideally 1280x720) and run
`node scripts/final-cut/compose.mjs`. The composer replaces the mouse-driven Star Hill shot with that clip and
removes the "mouse input" caption. If the file is absent, the film keeps the mouse shot and keeps the caption.
