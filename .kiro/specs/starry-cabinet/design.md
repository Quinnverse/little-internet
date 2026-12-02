# Design: Starry Cabinet

## Where it plugs in

| Piece | File | Change |
|---|---|---|
| Style id | `src/core/design.ts` `STYLES` | add `'starry'` |
| Tokens | `src/core/design.ts` `STARTER_TOKENS` | add `starry` (record is exhaustive, so `tsc` flags a miss) |
| Starter widgets | `src/core/design.ts` `starterDrafts` | add `case 'starry'` (exhaustive switch) |
| Starter copy | `src/core/design.ts` `STARRY_COPY` | new per-language record; `STARTER_STRINGS` stays as is |
| Page columns | `starterDesign` | unchanged (4 columns) |
| Scoped CSS | `src/core/siteCss.ts` `styleCss` | `STARRY_CSS`, every rule under `body.style-starry` |
| Labels | `src/editor/i18nAtelier.ts` | `style.starry`, `style.starry.d` in English and Chinese |
| Front door | `src/editor/ui/Arrival.tsx`, `Setup.tsx` | default style becomes `starry` |

No schema change: `design.style` is validated against `STYLES`, so older saves stay valid.

## Starter page (grid, 4 columns, 2 on phones)

```
[ moon sticker ] [        welcome  (span 2, centred)        ] [ star sticker ]
[ ------------------- stars divider ------------------------------------- ]
[ gallery: "Under glass"                                   span 4 ]
[ diary: "Night notes"  span 2 ] [ memories: "The drawer of kept things"  span 2 ]
[ about: "Who keeps this sky" span 2 ] [ boo: "Boo keeps watch" span 2 ]
[ ------------------- stars divider ------------------------------------- ]
[ guestbook "Leave a light on" span 4 ]
[ links "Neighbouring windows" span 2 ] [ webring span 1 ] [ badge span 1 ]
```

Everything is an existing widget type. Nothing is positioned by hand, so the grid reflows on phones.

## Look

- Background `#080c24`, `sparkle` pattern in a dim blue so it reads as depth, not noise. A fixed
  `::before` layer adds two soft radial glows (violet, gold) behind the content.
- Panel `#10173d` with a 1 px gold hairline (`border: solid`, `#c9a85c` at the token level) and a
  small inner glow. Panel text `#ece6d6`. Muted `#9aa3c7`. Accent `#e8c872`. Link `#f2d98d`.
- Headings: `book` stack, small caps feel via letter-spacing, a gold dot before each heading.
- Gallery: each image framed like a museum plate (gold hairline, padding, soft shadow).
- Creation card: the print floats on a dark mat with a warm glow.
- Diary: date in the muted gold, title in the heading font.

Contrast check: `#ece6d6` on `#10173d` is about 12:1; `#9aa3c7` on `#10173d` is about 6:1; both pass AA.

## Empty modules

The keepsake style hides any widget whose last child is a muted placeholder:
`body.style-keepsake .w:has(> p.muted:last-child){display:none}`. Starry reuses the same rule. This is
a visitor-side rule. The editor preview still shows the empty placeholder so the owner can see
and fill it.

## Evidence plan

| Requirement | Evidence |
|---|---|
| R1.1, R1.2, R1.3, R1.4 | `tests/starry-style.test.ts` |
| R2.1, R2.2 | same file: widget types present, no `STARTER_STRINGS` placeholder strings reused |
| R2.3, R2.4 | same file: render with an empty project, assert the hide rule is in `style.css`; existing W1/W2 |
| R3.2 | same file: every `body.style-starry` selector, no `url(`, no `@import`, no `expression` |
| R3.3 | headless Chromium at 390 px: `scrollWidth <= clientWidth`, screenshot saved |
| R3.4 | export ZIP contains `style.css` with the starry rules |
| R4.* | headless Chromium film script; screenshots and timeline saved |
