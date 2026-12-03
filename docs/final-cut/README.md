# Final cut: where everything is (updated 2026-12-03)

Branch **`final-cut/submission`**, based on `v8.2/final-experience` (`022cd21`). `main` is untouched.

## Live

| | |
|---|---|
| App | https://preview-little.quinnverse.tech |
| Container | `li-submission` on `127.0.0.1:18092`, volume `li-submission-data` |
| Commit | head of `final-cut/submission` at deploy time; image `little-internet:submission-final3` |
| Demo homes | `/@the-book-nook/`, `/@somewhere-by-the-sea/`, `/@the-midnight-internet/` |
| Starlight gallery | `/@rowan/` (Starry Cabinet); old page kept at `/@rowan-classic/` |
| Deploy / rollback | `DEPLOY.md` |

## Run it

```bash
npm ci && npm run build
PORT=8787 DATA_DIR=data APP_DIR=dist node server/index.ts      # http://localhost:8787
scripts/final-cut/verify.sh                                     # real GPU end-to-end, 24 checks, about 6 minutes
```

## What is new on this branch

| What | Where |
|---|---|
| **Starry Cabinet** starter style (new homes start with it) | `src/core/design.ts`, `src/core/siteCss.ts`, spec `.kiro/specs/starry-cabinet/`, `tests/starry-style.test.ts` |
| “Input: camera hand / mouse / touch / pen” pill on Star Hill | `src/editor/ui/SkyHill.tsx` |
| Real-hand test entry and protocol | `scripts/mac-hand-test.sh`, `docs/final-cut/HAND_TEST.md` |
| Real-time verification of the whole flow, privacy scan, offline export, offline 3D frame | `scripts/final-cut/verify.sh`, `evidence/gpu3/` |
| Film tooling (recorder, segments, cards, composer, narration) | `scripts/final-cut/` |
| Live deploy, data migration, rollback | `DEPLOY.md` |

## Deliverables

| File | State |
|---|---|
| `.film-work/final-edit-v7/final-v7e.mp4` | **2:53.08**, 1280×720, H.264 + AAC, English narration/burned captions; v7 judge cut: 3 s room opening, 13 s life montage, real mouse-mode Star Hill beat, 25 s editor, public-site scroll, sequential Kiro evidence |
| `.film-work/out/Little-Internet-Film.srt` | English subtitles |
| `.film-work/export/rowan-site/` | the real ZIP export opened in the offline check; copy as `rowan-site.zip` |
| `docs/final-cut/screens/gpu3/` | desktop 1440, phone 390, offline 3D evidence |
| `docs/final-cut/screens/live2/` | live home, demos, Rowan 1440/390, demo picker |
| `docs/final-cut/evidence/gpu3/verify-flow.md` | 24/24 real M4 evidence |
| `docs/final-cut/evidence/live-final/live-readonly.md` | 13/13 live checks |

## Status

| Area | State |
|---|---|
| Starry Cabinet, tests, spec, commit | **done**; 14 new tests pass; commit `3f78353` |
| Publish, public address, webring, export, privacy, offline 3D | **24/24 on a real M4 GPU** (`evidence/gpu3/`) |
| Film | **done**, 173.08 s, real-time Mac recording, final judge cut |
| Real hand | **not passed**; the film uses a real mouse-mode capture, labelled `Drawn here with a mouse`, not a real-hand pass |
| Real phone / Safari / Firefox | **not tested**; 390 px is emulation |
| Deploy of this branch | **done** 2026-12-03; image `little-internet:submission-final3`; live checks 13/13, demos re-published |
| Kiro evidence | `KIRO_EVIDENCE.md`; Kiro Web, no fake IDE recording |
| Devpost copy | `DEVPOST.md`, ready except the YouTube URL |

More: `KNOWN_ISSUES.md`, `RULES_CHECK.md`, `KIRO_EVIDENCE.md`, `DEVPOST.md`, `HAND_TEST.md`.
