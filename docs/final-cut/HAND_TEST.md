# Real-hand test (Mac, about 10 minutes)

**Status at freeze (2026-12-02 22:20 CST): real-hand sessions run, formal pass not yet.** The owner ran two
sessions on 2026-12-02. In the first, the hand was holding the phone, so only the phone-holding hand was seen; the
two-hand heart and **Keep** passed. In the second, the hand was free and the index finger drew a continuous trail,
but the owner judged small handwriting unstable. A later build adds 30 fps inference, a median + One Euro filter,
longer trails, a finer ribbon and a slower fog regrow; that build has **not** been re-tested with a real hand yet.
The final film therefore uses an **explicitly labelled simulated concept shot** (`SIMULATED CONCEPT — NOT LIVE HAND
TRACKING`) for the gesture beat; it is not presented as a real-hand pass. No gesture result is marked as passed
until the owner reports it.

The entry point is running at `http://localhost:8799`; reload the tab after a rebuild so it picks up the new hashed
bundle. Run it again at any time with the command below; nothing about the build needs to change.

## Run it

```bash
./scripts/mac-hand-test.sh
```

It builds the app, starts the real server on `http://localhost:8799` (localhost is a secure context, so the browser
offers the camera) and opens it. Then: enter a name, open the door, **World > Star hill**, press
**Paint with your hands**, allow the camera.

## Framing first (the usual reason nothing works)

The MacBook camera looks forward, not down. If you sit close, the preview shows only your face; a hand beside the
keyboard or at the edge of the screen is outside the picture. In the owner's 2026-12-02 21:07 videos the preview
shows a face and only the right edge of a hand, while the pill says `1 hand(s) tracked`; the resulting line is a
few giant zigzags because those edge landmarks are being stretched across the whole sky.

- Sit 60–80 cm back, or move the laptop back, until the preview shows **your head, shoulders and the whole hand**.
- Keep the hand in front of your chest, wrist and all five fingertips inside the picture, not beside the keyboard.
- The app now ignores a hand that is cut by the frame edge, so a partial hand draws nothing instead of a wild line.
- Only after the preview shows the whole hand should you press the gesture button.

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
| 1b | Write “kiroween little internet” small, with the wrist steady | All three words readable; the line does not break or wobble into letters | | |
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
