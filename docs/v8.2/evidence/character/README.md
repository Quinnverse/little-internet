# Character: the owner is the drawn doll, in every place

Date: 2026-12-01. Machine: this Mac, headless Chromium (SwiftShader), 1440×900.
These are sandbox renders, **not** a real-device or hand-played result.

## What the v8.1 recording actually showed, and why

The review calls the owner "the green hooded character, often with its back to the camera". That was not a design
choice: `room3d/avatar.ts` built a drawn doll (`room3d/doll.ts`) **and then replaced it** with a KayKit adventurer body
(`people/hooded.glb`) as soon as the GLB finished loading. The doll only ever appeared for the first few hundred
milliseconds. The green hood, the faceless back, and the "adventure NPC" read all came from that model.

## What changed

| Before | After |
|---|---|
| Drawn doll, thrown away for `hooded.glb` (green hood, no face) | One drawn doll, no GLB body: `Avatar` never loads a person |
| Three colour-only looks (`moss`/`clay`/`lilac`) | Five looks, each with its own hair: bob, buns, ponytail, long, crop (`oat`/`ink`/`plum`/`rose`/`sand`) |
| Green pinafore by default | Oat: cream jumper, terracotta pinafore, honey bob |
| Head fixed forward; the camera saw the back of it | Head turns to the camera once the body stops (up to 0.85 rad), chest follows a quarter of it |
| Mirror loaded a different cast (`people/*.glb`) | Mirror draws the same doll, so what you pick is what walks around |
| Spawn at (4.55, 2.9), cut by the right edge of frame | Spawn at (3.15, 3.35) on the rug, facing the room's open side |

`tests/avatar-doll.test.ts` (5 tests) replaces `tests/avatar-load.test.ts`, which tested the removed GLB swap.

## Evidence in this folder

- `01-five-looks.png` — the five looks, front / three-quarter / head, from `doll-lab.html`.
- `02-the-room-book-nook.png` — the doll in the Book Nook demo home, standing on the rug, head turned to the camera.
- `03-first-frame.png` — first frame after entering the demo home.

## Honest gaps

- Poses other than stand / walk / sit / wave (`lie`, `floor`, `use`, `pickup`, `interact`) still fall back to standing,
  because they were driven by GLB clips that the doll does not have. These need code poses before the diary and record
  player beats are filmed.
- The doll is drawn from primitives. It reads as a person at room scale but it is not a production character mesh.
- No real camera / real phone / Safari run yet.
