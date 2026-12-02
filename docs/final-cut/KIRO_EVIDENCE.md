# Kiro evidence for this round (final)

What is real, what is stored, and what is not.

## One task, end to end: Starry Cabinet

| Step | Artefact | Where |
|---|---|---|
| Requirement written first | 5 requirements, EARS-style `SHALL` lines | `.kiro/specs/starry-cabinet/requirements.md` |
| Design with the evidence plan | files to touch, look, contrast numbers, one test per requirement | `.kiro/specs/starry-cabinet/design.md` |
| Tasks | 9 tasks, ticked as they landed | `.kiro/specs/starry-cabinet/tasks.md` |
| Test before code | `tests/starry-style.test.ts` was run first and failed (`TypeError: Cannot read properties of undefined (reading 'map')`) | this session; 14 tests now pass (`docs/final-cut/evidence/kiro/test-run.txt`) |
| Implementation | commit `3f78353` (10 files, 454 insertions, 5 deletions): `design.ts`, `siteCss.ts`, `siteFiles.ts`, labels, front door, spec | `git show --stat 3f78353` |
| Follow-ups the same session found | input pill on Star Hill, gallery centring, `is-preview` class so the owner still sees empty modules | commit `15ba65d` |
| Final cut | real-time verification, film tooling, docs, evidence | commit `5263eac` |
| Mutation check | an external `url(...)` was injected into the stylesheet; the “cannot fetch anything” test went red; reverted; green | this session |
| Real-time end-to-end check | **24 of 24 checks pass on a real M4 GPU**, including the offline 3D frame and the privacy scan | `docs/final-cut/evidence/gpu3/verify-flow.md` |

The repository has **13 spec folders**, **5 steering files** and **5 hook files**. The specs and steering are what
this round actually used. The hooks were not exercised; this document does not claim otherwise.

## What this is not

- **Not a Kiro IDE recording.** The work ran in a Kiro Web session. The chat transcript and tool calls are held in
  the owner's Kiro account; none are copied into this repository. Nothing here can prove the session happened
  except the files above and their commit history.
- The commit author is whatever the sandbox's git was configured with. Commit metadata can be set by anyone.
- The film’s Kiro card is built by reading the real spec, tasks, commit and test output from the repository. It is
  **not** a screen recording of Kiro, and it does not stage an execution that did not happen.
- The hooks in `.kiro/hooks/` are unchanged. Whether they load in Kiro IDE has still never been checked.

## Why Kiro Web is enough

The 2026 official rules allow an application built with **Kiro IDE, CLI, Web and/or Crew**. Kiro Web is an allowed
surface, so there is no need to re-implement a finished feature just to produce an IDE recording. The evidence is
the spec-first workflow and the commits above, not a staged video.

## What would make it stronger

A screen recording of Kiro IDE or Kiro Web doing a **real unfinished task**. `RECORDING_CHECKLIST.md` section 3
gives one (the “address is taken” message) and tells you what to keep. Do not stage a task that is already done, and
do not film a task Kiro did not do.

## Deployed artefact

The live container was built from `5263eac` plus two Dockerfile build fixes (postinstall order and copying all of
`src` into the runtime image). The app code is unchanged. The exact image and rollback record are in `DEPLOY.md`.
