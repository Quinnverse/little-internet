# The hand, in the room

Date: 2026-12-01, production build, headless Chromium. Reference frames taken with AVFoundation
(`swiftc frames.swift`), 8 stills per clip, contact sheets in `ref-*.png`.

## What the three references actually do

| Reference | Mechanic | What is worth copying |
|---|---|---|
| **雾镜** (29.8 s) | A fogged pane over the room. A finger wipes a **slim warm line** through the condensation and you see the room behind it. The fog creeps back. | Writing is the gesture, and the mark is *subtractive*: you are not adding ink, you are clearing something. The line is thin — a finger, not a brush. |
| **Hacks** (17.1 s) | Letters written in the air stay in place as glowing strokes, each a gradient, laid down along the hand's path. | A gesture should leave a **lasting object**, not a transient effect. The trail is the artifact. |
| **回忆圣诞树** (55.8 s) | The camera flies into the tree; the ornaments become memory cards floating in the dark around you, then pulls back out. | A collection can be a **place you enter**, not a grid you scroll. |

## What changed in the build

- **A strip of three hand cards sits in the room** (`GestureStrip`): *Write on the fog*, *Draw a sky*, *Fold a heart*.
  Each opens on `pointerdown`, so the press itself is the answer — the card scales, a ring leaves it, and the gesture is
  already opening. That is the replacement for the old grid of tiles that did nothing until you knew what they were.
- **The fog pen is a finger now**: radius was 22–40 px (a mop at 720p); it is 9–18 px, so letters read as handwriting.
- **The day card and the walkthrough hide while a gesture is open** — you are writing on glass, not reading a task list.

Stills: `01-the-hand-in-the-room.png`, `02-written-on-the-fog.png`.

## Still to do from these references

- Air writing (Hacks) as a second gesture: strokes that stay in the room as objects you can keep and hang.
- The album as a place you fly into (the tree), with the keepsakes floating around you instead of a board.
- The film's own glow: the warm edge where the finger clears the fog exists; the fingertip highlight does not yet.
