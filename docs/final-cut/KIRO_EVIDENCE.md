# Kiro evidence for this round

What is real, what is stored, and what is not.

## One task, end to end: Starry Cabinet

| Step | Artefact | Where |
|---|---|---|
| Requirement written first | 5 requirements, EARS-style `SHALL` lines | `.kiro/specs/starry-cabinet/requirements.md` |
| Design with the evidence plan | files to touch, look, contrast numbers, one test per requirement | `.kiro/specs/starry-cabinet/design.md` |
| Tasks | 9 tasks, ticked as they landed | `.kiro/specs/starry-cabinet/tasks.md` |
| Test before code | `tests/starry-style.test.ts` was run first and failed (`TypeError: Cannot read properties of undefined (reading 'map')`) | this session |
| Implementation | commit `3f78353` (10 files, 454 insertions): `design.ts`, `siteCss.ts`, `siteFiles.ts`, labels, front door, spec | `git show --stat 3f78353` |
| Mutation check | an external `url(...)` was injected into the stylesheet; the "cannot fetch anything" test went red; reverted; green | this session |
| Result | 14 tests pass; full suite was 54 files, 706 tests before the change | `evidence/kiro/test-run.txt` |
| Follow-ups the same session found | input pill on Star Hill, gallery centring, `is-preview` class so the owner still sees empty modules | commit after `3f78353` |
| Real-time end-to-end check | 23 of 23 checks pass, private marker in no public file | `evidence/verify/verify-flow.md` |

## What this is not

- **Not a Kiro IDE recording.** The work ran in a Kiro Web session. The chat transcript and tool calls are held in the
  owner's Kiro account; none are copied into this repository. Nothing here can prove the session happened except the
  files above and their commit history.
- The commit author is whatever the sandbox's git was configured with. Commit metadata can be set by anyone.
- The hooks in `.kiro/hooks/` are unchanged. Whether they load in Kiro IDE has still never been checked.

## What would make it stronger

A screen recording of Kiro IDE doing a **real unfinished task**. `RECORDING_CHECKLIST.md` section 3 gives one (the
"address is taken" message) and tells you what to keep. Do not stage a task that is already done.

## Other Kiro features used in this repository

Specs (13 folders), steering (5 files), hooks (5 files, including `typecheck-before-stop`), sub-agent use during
exploration (a read-only context gatherer produced the map of the design model used for this change). MCP and custom
agents: not used.
