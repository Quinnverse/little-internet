# Core loop: what the first pass found

Date: 2026-12-01. Headless Chromium (SwiftShader), 1440×900, demo home "Book Nook".

## The walk-through

Home → World → World map → Star hill → draw with the pointer → keep → home → Bag → Photo album.

| Step | Result |
|---|---|
| Draw starlight on the hill | Works. The stroke glows, sparks fall off it. |
| Keep it | **Was unreachable in practice**: the only Keep sat inside a collapsed panel labelled "Fireworks · Peony". Fixed below. |
| Saved | Now says "Kept in your private album"; the post is private (`Post.privacy: 'private'`). |
| Bag → Photo album | The bag menu opens on Journal / Photo album / Records / Tapes / Garden. The album step was not finished by the automation, so this link is unverified. |
| Place in room | Not verified in the UI. `EntrySheet` + `addKeepsake` + `setPostObject` are the code path; the demo home already has a photo wall built from posts. |
| Journal entry linking the piece | Not verified. `makeEntry` / `keepsakeId` exist. |
| Site → publish → export | Not verified in this pass. Covered by unit tests (export independence, the private/public projection), not by a hand run. |

## What was fixed in this pass

- **Keep is in the open.** Once something has been drawn, `Keep this sky` appears beside the fireworks chip
  (`StarPicker keepInTheOpen`, `SkyHill`). `01-hill-keep-in-the-open.png`.
- **The day card stops covering the place.** Outdoors it is now a single compact line, moved to the top right, and its
  hint and buttons are folded away until opened (`Guide compact`). It was previously a full cream card sitting on
  "STAR HILL · Lie back" with a job about opening a window at home.
- **The hill's foreground is no longer a black void.** The lawn disc was one flat `#2a3d34`; it now carries a radial
  ramp zoomed into the near field, so the ground darkens toward the ridge instead of reading as empty paint.

## Still wrong, seen while walking it

1. Drawing is decorative: strokes only become a reusable shape if the pattern is switched to "custom" first. What gets
   kept is a picture of the sky, not an object you could hold, name, or place as that same thing.
2. The kept picture keeps no name and no date of its own beyond the post's timestamp.
3. A "connecting…" chip sits in the top-left of the hill in every frame of a headless run, over the place title.
