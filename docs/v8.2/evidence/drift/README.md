# The album is a place you stand in

Date: 2026-12-01, production build, headless Chromium, 1280×720.

## What it is

`Days on the wall` is still a board, but it now has one door: **Step inside**. That opens `MemoryDrift` — a dark room
where everything you kept hangs on a sphere around you: cards drift, drag turns your head, and tapping one brings it
closer in a white-bordered frame with its title. It is the memory-tree idea (frames `ref-memory-tree.png` in
`evidence/hand`): a collection should be somewhere you go, not a grid you scroll.

Implementation notes worth keeping:

- The items are the same wall pins the board uses, so nothing is duplicated — pin it, then walk among it.
- The stage rotates the whole card field with one transform, and each card keeps its own press
  (`onPointerDown` stops propagation), otherwise every tap on a card would start a drag instead.
- The overlay is portalled to `document.body`: rendered inside the sheet it was trapped in the paper card's box and read
  as a picture frame inside a picture frame.

Stills: `01-inside-the-album.png` (one kept thing, drifting), `02-brought-closer.png` (tapped, enlarged, titled).

## Honest state

- With a single kept thing the space is sparse by definition — the sphere is laid out for a handful; this take only had
  one because the run kept one line.
- No entrance animation yet (the tree's camera flies in); this cuts straight to the space.
- Letters on the board open their own sheet from the board, not from inside the drift.
