# Requirements: Starry Cabinet (a starter style for the personal website)

## Introduction

Reviewer finding on the v3 film (2026-12-02): the exported Rowan site was clean but empty. It had a
title with no subtitle, the default "About me" copy, an empty diary body and one image. The
product revives the GeoCities-era personal homepage, so the default site has to look like a place
someone lives, not a blank blog template.

This spec adds one starter style, **Starry Cabinet**, that a person can pick in the real Web Atelier.
It is data (design tokens, starter widgets, a scoped stylesheet), not a hand-written page. Every
element it shows must be something the owner can add, move, resize or delete in the editor.

Out of scope: new widget types, a new editor, new minigames, changes to publishing or privacy.

## Requirements

### Requirement 1: The style exists in the model
1. `STYLES` SHALL include `starry`, and `STARTER_TOKENS.starry` SHALL be a complete, valid token set
   (every colour `#rrggbb`, every enum value from the existing enums).
2. `starterDesign('starry', …)` SHALL validate against `SiteDesignSchema` in English and Chinese.
3. Existing styles SHALL keep their exact tokens and starter widgets (no regression for saved sites).
4. Applying `starry` through `applyStyle` SHALL work with and without `keepWidgets`.

### Requirement 2: The starter page is not empty and not placeholder text
1. The starter widget list SHALL read as a finished page: a welcome with a voice, a gallery, a diary,
   a keepsake drawer, an about block, Boo, a guestbook, friend links, a webring and a badge.
2. No starter string SHALL be a generic placeholder such as "A few words about who lives here." The copy
   SHALL be written for this style and SHALL NOT state facts about the owner.
3. A widget with no data (no public entries, no friends) SHALL NOT render as a large empty box on a
   starry page. Empty modules SHALL be hidden from visitors, as the keepsake style already does.
4. Visitors SHALL never see a widget the owner hid, or content from a private entry (W1, W2 still hold).

### Requirement 3: Visual direction
1. Night-sky background, gold hairlines, serif headings, framed gallery plates, a glowing star-print
   card for a creation, gold dates on diary entries. Readable contrast (WCAG AA for body text).
2. All CSS SHALL be scoped to `body.style-starry` and SHALL use only enum and colour values from the
   design. No user-written HTML, script, or URL SHALL reach the stylesheet.
3. The page SHALL fit a 390 px wide phone without horizontal scroll.
4. The stylesheet SHALL ship inside the exported ZIP, so the exported site looks the same offline.

### Requirement 4: Reachable from the product
1. The style SHALL be listed in the Web Atelier Style panel and in the Setup picker, with English and
   Chinese names and descriptions.
2. A new home made at the front door SHALL start with the Starry Cabinet style.
3. The film SHALL show the owner changing the page in the editor (text, a new component, a drag, a
   resize, a save, a publish). It SHALL NOT show a page that the editor could not have produced.

### Requirement 5: Evidence
1. Each requirement above SHALL have a test or a recorded artifact under `docs/final-cut/evidence/`.
2. Anything that was only checked in a headless browser SHALL say so.
