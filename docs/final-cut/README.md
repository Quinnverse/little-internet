# Final cut: where everything is

Branch **`final-cut/submission`**, based on `v8.2/final-experience` (`022cd21`). `main` is untouched.

## Run it

```bash
npm ci && npm run build
PORT=8787 DATA_DIR=data APP_DIR=dist node server/index.ts      # http://localhost:8787
scripts/final-cut/verify.sh                                     # real-time end-to-end check, 23 checks, about 6 minutes
```

## What is new on this branch

| What | Where |
|---|---|
| **Starry Cabinet** starter style (new homes start with it) | `src/core/design.ts`, `src/core/siteCss.ts`, spec `.kiro/specs/starry-cabinet/`, `tests/starry-style.test.ts` |
| "Input: camera hand / mouse / touch / pen" pill on Star Hill | `src/editor/ui/SkyHill.tsx` |
| Real-hand test entry and protocol | `scripts/mac-hand-test.sh`, `docs/final-cut/HAND_TEST.md` |
| Real-time verification of the whole flow, privacy scan, offline export | `scripts/final-cut/verify.sh`, `evidence/verify/` |
| Film tooling (recorder, segments, cards, composer, narration) | `scripts/final-cut/` |
| Read-only live check | `scripts/final-cut/live-readonly.mjs`, `evidence/live/` |

## Screens to review before any video

`docs/final-cut/screens/`: `site-desktop-1440.png`, `site-phone-390.png` (the published Rowan page), `atelier-desktop.png`
(the real editor), `export-offline-file.png`, `export-offline-static.png` (the ZIP opened with the platform blocked).

## Record the film (on your Mac)

`RECORDING_CHECKLIST.md`. One command records four segments in real time and composes the film:
`scripts/final-cut/record-all.sh`. Two optional clips of yours (a real hand, Kiro IDE) are spliced in if present.

## Deploy

`DEPLOY.md`: what the live server runs today (exactly `022cd21`), the isolated way to put this branch beside it, and rollback.

## Status

| Area | State |
|---|---|
| Starry Cabinet, tests, spec, commit | done; 14 new tests pass; the 706 earlier tests passed before the change |
| Publish, public address, webring, export, privacy, offline | **verified in a real-time browser, 23/23** (software GPU) |
| Film | **not produced.** Segments A and B1 exist from the cloud sandbox (frame-stepped); the final film is for the Mac |
| Real hand | **not run** |
| Kiro IDE clip | **not run**; the Kiro card is built from real repository files |
| Deploy of this branch | **not done**; the live domain runs the older build |
| Phone, Safari, GPU frame rate, mainland access | **not tested** |

More: `KNOWN_ISSUES.md`, `RULES_CHECK.md`, `KIRO_EVIDENCE.md`, `DEVPOST.md`.
