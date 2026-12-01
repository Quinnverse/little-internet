# Requirements: Final Award Polish

## Introduction

This is the spec for the last round before submission. It does not add a system: it fixes the
seven things a viewer notices in the first three minutes — the stroke in the sky, the homepage a
visitor lands on, the proof that the page leaves the platform, the light in the room, the face of
the character, the tone of the archive, and the publish sheet.

It was written at the start of the round, against the state of `v8.2/final-experience`, and its
tasks are ticked as each change lands. Nothing here is a mock: every item names the file that
changed and the check that proves it.

## Glossary

- **Starlight ribbon**: the glowing strip rebuilt each frame from the last few seconds of a stroke.
- **Keepsake**: the hand-set homepage style — warm paper, one accent, a hero that names the owner.
- **Standalone export**: the ZIP that runs from a folder with no Little Internet server present.
- **Face fill**: the small light in front of the doll's face that keeps the eyes readable in a wide shot.

## Requirements

### Requirement 1: A stroke of light, not a pencil line

**User story:** As a viewer, I want the drawing in the sky to look like light, so that the gesture
reads as magic rather than as a cursor trail.

1. THE stroke SHALL be a continuous ribbon with a white-hot core, a warm body and a coloured halo,
   not a row of 1 px dots.
2. THE ribbon SHALL thin as the hand moves faster and widen when it slows.
3. THE ribbon SHALL fade with age and dissolve naturally, without blinking out.
4. A stroke that resumes after a pause SHALL start a new ribbon, never join across the gap.
5. THE hill SHALL frame the sky as a stage: horizon in the lower quarter, foreground grass
   silhouettes closing the bottom edge, a village of small warm lights under the ridge.
6. THE fireworks SHALL have layers — a hot core, a gold shell with trails, a coloured body, slow
   embers and heavy comets.
7. THE existing gesture system, keepsake collection and "hang at home" flow SHALL be unchanged.

### Requirement 2: A homepage that looks designed

**User story:** As a visitor, I want the personal site to look like somebody's home, not like an
unfinished template, so that the GeoCities promise reads as craft rather than nostalgia.

1. THERE SHALL be a `keepsake` style in `STYLES`, with its own tokens.
2. THE page SHALL be one sheet of paper on a warm table: a hero with an ornament, a big serif
   title, a small-caps tagline, rules instead of card boxes.
3. THE gallery SHALL present photographs with white borders, not thumbnails in a grid cell.
4. A section with no public content SHALL not be shown at all.
5. THE style SHALL be reachable from the Web Atelier and be the default for a new home.
6. THE page SHALL be responsive at 390 px.

### Requirement 3: The page leaves the platform

**User story:** As an owner, I want to download my site and open it from a folder, so that "you own
this" is a demonstrated fact rather than a claim.

1. THE export SHALL contain every page, stylesheet, script, asset, feed and `site.json`.
2. THE exported `index.html` SHALL render, styled, from `file://` with no server running.
3. THE exported page SHALL not fetch anything from the platform.
4. Private posts and assets used only by private posts SHALL be absent from the export.
5. THE exported copy SHALL keep the house and the door working offline.

### Requirement 4: A room you can see into

**User story:** As a viewer, I want the desk lamp to light the desk without erasing it.

1. THE interior exposure SHALL keep the CRT, the paper and the wood readable next to a lamp.
2. THE bloom threshold SHALL be high enough that a lamp shade does not become a white disc.
3. THE warm night mood SHALL survive the change.

### Requirement 5: A face that reads at three metres

**User story:** As a viewer, I want the character to look like a character, not a mannequin.

1. THE eyes SHALL be large enough to keep a catchlight at the distance the camera sits.
2. THE face SHALL have a lower lid line and a brow close enough to read.
3. THE face SHALL carry a small fill light so the side turned to the camera is not in shadow.
4. THE existing doll rig, hair styles and animations SHALL be kept.

### Requirement 6: An archive, not a ticketing tool

**User story:** As an owner, I want my journal to read like a notebook.

1. THE month heading SHALL be a rule under a date, not a dark strip across the sheet.
2. ENTRIES SHALL be separated by hairlines, with serif titles and quiet metadata.
3. TYPE TABS SHALL only show kinds the archive actually holds.
4. THE visibility mark SHALL read as a stamp, not as a filled pill.
5. FILTERING, SEARCH, BATCH SELECTION AND STAR SHALL keep working.

### Requirement 7: A publish sheet that names the address

1. THE address being published to SHALL be shown as a line of text.
2. THE server field SHALL be available behind a disclosure, not in the primary path.
3. THE counts of what is public and what stays private SHALL stay visible.

### Requirement 8: Evidence a judge can check

1. THE repository SHALL contain requirements, design and tasks for this round.
2. THE film SHALL show the export opening from a folder and the spec files as they are on disk.
3. NO Kiro screen, record or contribution SHALL be simulated.
