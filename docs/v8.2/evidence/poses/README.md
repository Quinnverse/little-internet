# Poses in code, and what the camera does on arrival

Date: 2026-12-01, headless Chromium (SwiftShader), 1440×900, demo home "Book Nook". Sandbox only.

## Why this landed

The doll had no animation clips, so every pose except sitting and waving fell back to standing still: reaching for a
record, picking something up, sitting down at the desk all looked like a person frozen mid-room. Brief §12 depends on
those beats, so they had to exist before the desk / record player / camera could be filmed.

## What changed

| Pose | Before | Now |
|---|---|---|
| `sit` / `getup` | knees snapped up in one frame | eases to −1.45 rad, hips drop 0.19, body settles |
| `use` (desk, record player, cup) | stood still | leans in 0.10, arms forward, a small working motion in the right hand |
| `pickup` | stood still | knees soften, shoulders down 0.24, hand to the floor |
| `interact` | stood still | one hand out, slight lean |
| `lie` / `floor` | stood still | body tilts flat / folds low |
| one-shot timing | ended in the same frame it began | held 0.45 s, so a reach is visible |

`tests/avatar-doll.test.ts` is now 7 tests: it adds the sitting rig and the one-shot duration, and still holds the
"one doll, no second figure", "head turns to the viewer" and "wave ends" cases.

Spawn moved to (2.95, 2.15) — on the open floor between the window and the sofa, facing the room, instead of at the
right edge of the frame.

## Evidence

- `01-sit.png`, `02-use.png` — the rig at rest in each pose (`doll-lab.html`, cropped tight).
- `03-in-room.png` — the doll standing in the room, head turned to the camera, Boo beside it.
- `04-arrival-fade-4s.png` — the entry fade is still up at 4 s after the demo loads.
- `05-settled-40s.png` — the camera at 40 s: no further creep after ~12 s.

## Two things this pass found and did **not** fix

1. **The demo path is framed from the doorway, not the room.** Frames at 6 s / 9 s / 12 s / 40 s show the camera
   settling on a close, low view: floor fills half the frame, ceiling is gone, the sofa's back cuts the owner at the
   knee. It settles (it is not a runaway drift) but the resting shot is not the "whole room with the owner in it" that
   §11 asks for. The visitor runtime's "PAGE — This is your front door. Tap the door." card also stays on screen the
   whole time, which suggests the editor's demo home is being drawn in the visitor's arrival state rather than as the
   owner standing in their room. Next pass: separate those two entries before shooting anything indoors.
2. **Correction, same day.** The earlier note here said clicking furniture did nothing. That was the probe, not the
   room: things in the room are DOM hotspots (`.hotspot` with a `.hot-tip` label), not canvas picks, so mouse clicks at
   guessed coordinates hit the canvas and correctly did nothing. Clicking the `Computer` hotspot opens Little Internet
   OS. The lesson for the shooting script: drive the hotspot elements, never raw coordinates.
