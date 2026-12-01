# Design: Final Award Polish

## Introduction

Seven small decisions, each aimed at what a first-time viewer sees. Nothing new is invented; the
existing systems are re-dressed and, where a claim was made but not shown, the proof is added.

## 1. The ribbon

**Where:** `src/room3d/nightsky.ts`

A stroke is stored as a list of points, each with the time it was laid down. Every frame the list is
pruned by age and rebuilt into a triangle strip: for each pair of points, a quad is emitted across
the tangent, offset along `cross(tangent, toCamera)`. Width follows speed (slow = wide), and a
fade curve tapers both ends.

The fragment shader blends three power curves across the strip:

```
float e = 1.0 - abs(uv.y * 2.0 - 1.0);
float core = pow(e, 12.0);   // white filament
float body = pow(e, 2.4);    // warm gold
float halo = pow(e, 1.15);   // coloured bloom
```

A gaussian was tried first and rejected: a gaussian narrow enough to look like a filament is 1 px
wide, which is exactly the pencil line the change exists to remove.

A pause of more than 150 ms starts a new stroke, so two separate drawings never join.

**Framing:** the camera looks up enough that the horizon sits about a quarter from the bottom
(`lookAt(0, 11.5, -40)` from `y = 2.2`). Three camera-fixed grass fringes (3 m, 7.5 m, 15 m) close
the bottom edge and give parallax. A row of 34 warm points under the ridge reads as a village.

**Fireworks:** `src/gesture/patterns.ts` gains a white core layer, gold shell sparks with short
trails, a larger coloured body, slow embers and 16 heavy comets.

## 2. The keepsake style

**Where:** `src/core/design.ts`, `src/core/siteCss.ts`

A fifth style. Tokens: `#f7eeda` paper, `#2b2620` ink, `#b4553f` accent, book serif headings, 17 px
body, no border, 12 px radius, centred header.

`styleCss('keepsake')` returns a sheet that turns the page itself into the object:

- `.wrap` is a sheet: warm gradient, hairline border, one deep shadow.
- `.site-header` gets a star ornament and a rule.
- `.w` loses its card box; headings become small caps, body stays serif.
- `.gallery img` gets a 7 px white border and a 26 px bottom border — a print, not a thumbnail.
- `.w:has(> p.muted:last-child)` hides a section that only has an empty state.

The layout puts the welcome as a full-width lede, the photographs full width, then diary + about,
bookshelf + keepsakes, guestbook + neighbours.

`Arrival.tsx` and `Setup.tsx` create new homes in this style; `createProject` still defaults to
`retro`, so nothing that reads a project is affected.

## 3. Standalone export

**Where:** `src/core/siteFiles.ts`, `src/core/exportZip.ts`

The export already bundled every file. The one thing that broke offline was the CSP:
`connect-src 'self'` does not include `blob:` on `file://`, and the runtime reads its own bundled
data through a blob. `connect-src 'self' blob:` is the whole fix, and it is the difference between
"the zip exists" and "the zip runs".

## 4. Exposure

**Where:** `src/room3d/view.ts`, `src/room3d/pipeline.ts`

Exposure `1.62/1.5 → 1.42/1.36`; lamp intensity `×1.7 → ×1.45`; halo opacity `0.56 → 0.41`; bloom
threshold `1.16 → 1.34`, strength `0.26 → 0.23`. The lamp keeps its pool of light; the CRT, the
paper and the wood keep their detail.

## 5. Face

**Where:** `src/room3d/doll.ts`

Sclera `0.0325 → 0.0355`, iris `0.0245 → 0.0272`, catchlight `0.0082 → 0.0094`; a thin lower lid
torus; brows a millimetre lower and wider; blush slightly larger. A `PointLight` of 0.42 in front of
the face, parented to the head, so the eyes survive a wide shot. No rig change.

## 6. Archive

**Where:** `src/editor/ui/Journal.tsx`, `src/style.css`, `src/styles/gm.css`

The month heading loses its navy strip (a `gm.css` rule that read as a table header). Entries lose
their cards and become hairline-separated rows with serif titles. Type tabs filter out kinds with a
count of zero — a row of zeros is not a filter. The visibility pill becomes a stamped word.
`k.gift` was missing from the dictionary and rendered as a raw key; it is now "Keepsake".

## 7. Publish

**Where:** `src/editor/ui/atelier/WebAtelier.tsx`

The address is set as a line of text with a globe; the server input moves behind a `<details>`.
Nothing about publishing changes.

## Risks

- The doll fill light adds one light per doll; there is one doll.
- `:has()` is required for empty-section hiding; unsupported browsers show an empty section, which
  is the current behaviour, not a break.
- `createProject` still defaults to `retro`; only the two creation screens pass `keepsake`.
