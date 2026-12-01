# A line you wrote, kept as a line

Date: 2026-12-01, production build, headless Chromium, 1280×720.

## What changed

`FogGlass` could only be photographed: "Photograph" saves the *pane*, room behind it and all — a picture of a place, not
of the thing you made. There is now a second button, **Keep the writing**, which exports the stroke mask itself: the
`FogField.clarity` grid becomes a warm PNG on transparent ground, so what lands in the album is the line your finger
cleared, and nothing else.

It also refuses an empty pane: if nothing is written (max clarity below 0.35) it does not save, because a blank frame on
a wall is worse than no frame.

Stills: `01-a-line-kept.png` (the wave, with the saved thumbnail showing the same stroke), `02-in-the-album.png`
(*Days on the wall*, 1/1, the stroke on its card with "Pin this photo").

## Note on the two failed attempts before this

The first two scripted runs saved a blank frame: the test clicked at coordinates that fell outside the fog canvas, so the
grid stayed clear-free. That is what produced the guard above — the failure was in the harness, but the product should
not have accepted an empty keep either, so both got fixed.

## Next

Hang this writing on the wall and publish it to the site — the same slot and visibility path the sky already uses.
