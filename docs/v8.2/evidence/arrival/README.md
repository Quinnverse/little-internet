# The first ten seconds: door, curtain, first frame

Date: 2026-12-01, headless Chromium (SwiftShader), 1440×900. Two things fixed here, one found and left.

## 1. The first thing Boo said was a rule about leaving

On a brand-new home the walk started at the front door: *"This is your front door. Tap it when you want to go out."*
As the first sentence of a home you just moved into, that is backwards — and the door caption was also drawn in the
room as a bubble, so one paragraph appeared twice, next to a third card ("Open the window and let the light in") asking
for a different thing. Three instructions, two of them contradictory, on the first frame.

Now the walk opens with a welcome that has no object to zoom at (so the first frame stays the room), names what is
yours, and asks for one thing — the window ring, which is also today's first small job:

> You're home. The window, the desk, the record player — yours now.
> Tap the ring by the window, and let the light in.

The daily list is hidden while Boo is walking; the door moved to the end of the walk, where leaving belongs. The room
bubble now says only the hand line ("Welcome home."), so the card's sentence is never printed twice.

`01-first-frame.png` — the frame you get on entering, with Boo walking around to the rug, the character mid-room, the
desk, window, record player, shelf and door all in shot. `00-the-door.png` — the arrival screen the video opens on,
after the bottom scrim was lifted from 92% black to 82% and shortened, so the yard and the house are not swallowed.

## 2. The curtain had nothing written on it

Clicking "Open the door" fades to a near-black curtain while the room is built. In headless SwiftShader that build takes
~11 s; on a real GPU it is a second or two, but any cold start shows the same black rectangle with no explanation. The
curtain now carries "Unlocking the door…". It is one line, and it is the difference between loading and broken.

## 3. Still open

- **The room builds on the first click, not before it.** The wait is real; pre-building the room behind the arrival
  screen would remove it, and is the honest fix.
- **The arrival paragraph sits on the house.** At 1440×900 the headline crosses the roof and the doorplate field covers
  the door. It is legible, but the house is the subject and it is being written on.
- **Boo arrives late.** It walks to the rug and is still half behind the sofa at 6 s. Charming if the shot waits for it,
  wrong if the video cuts at 4 s.
