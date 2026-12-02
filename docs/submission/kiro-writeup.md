# How Kiro was used — Little Internet

Evidence for every claim below is a file in this repository or a log line quoted from the machine
that ran it. Where a Kiro feature was not used, it says so.

Recorded 2026-12-02. Submission branch `v8.2/final-experience`.

---

## 1. Which Kiro surface, and when

| Phase | Dates | Surface | Version |
|---|---|---|---|
| Main build | 11-23 → 12-02 | Kiro Web, Vibe mode | — |
| Final round (art pass, film, hooks) | 12-02 | Kiro IDE + Kiro CLI | IDE 1.6.8, CLI 3.8.1 |

The build ran in a Kiro Web sandbox and committed in small steps; specs, steering and hooks live in
`.kiro/` and travelled with the repository. The final round moved to the IDE because the work became
visual: interior exposure, the ribbon shader, and a film that had to be recorded against the live
domain. `docs/kiro-log.md` is the raw session record, written during the work, not afterwards.

Not used, and not claimed: MCP servers, custom agents, Kiro Crew, Kiro Powers.

---

## 2. Steering — five files, written before the code

`.kiro/steering/` holds 235 lines across five files. They are the reason the project did not drift.

| File | Lines | What it freezes |
|---|---|---|
| `product.md` | 121 | The single acceptance chain; private-by-default; what was explicitly rejected (cloud LLM memory, voice cloning, memorial modes, invented social events) |
| `security.md` | 41 | Trust boundaries: typed text and imported ZIPs are untrusted; output encoding; the public-projection rule |
| `tech.md` | 32 | Pure-TS core, no DOM in `src/core/`; relative URLs in generated sites; every universal requirement gets a property test |
| `v8-world.md` | 15 | What V8 is allowed to add: places, presence, pastimes — and what it may not become |
| `human-internet.md` | 26 | The positioning this round is judged against |

The effect is measurable in the diff: when the owner changed "phone-only" to "phone + tablet +
desktop", the steering file changed first, so later sessions inherited the new rule instead of
re-arguing it. When scope crept toward small games on the lawn, `v8-world.md` is what stopped it.

---

## 3. Specs — twelve, each with requirements / design / tasks

`.kiro/specs/` holds twelve features. Every one has `requirements.md` (EARS-style), `design.md`
(named correctness properties) and `tasks.md` (ticked as each change landed).

| Spec | Tasks done | Properties / notes |
|---|---|---|
| `site-core` | 21 / 21 | P1–P7: round-trip, backup, no markup injection, private never exported, layout validity, relative refs, determinism |
| `final-polish` | 30 / 30 | This round's spec: ribbon, keepsake home, standalone export, interior exposure, face |
| `editor` | 12 / 12 | E1–E4; every UI change is a pure command validated by the same zod schema as import |
| `room3d` | 10 / 10 | The 3D room, camera, props, contact shadows |
| `ghost` | 7 / 7 | G1–G4; visitor ghost + on-device owner memories |
| `voice-capsule` | 7 / 7 | Answering machine; recordings exported as plain audio |
| `multimodal-perception` | 6 / 9 | Hand landmarks in a worker; three items are real-camera runs, and are marked untested |
| `web-atelier` | 7 / 10 | Blocks, colours, fonts, pages, phone preview |
| `heart-mail` | 3 / 6 | The remnants of a mail idea; three items deliberately not built |
| `boo-interaction` | 4 / 6 | Reaction animations; wandering not built |
| `memory-gifts` | 3 / 5 | Gifts on the wall; gift-to-website not built |
| `v8-world` | 13 / 26 | Places, presence, pastimes; the unticked half is named work that was not done |
| **Total** | **123 / 149** | |

The 26 unticked tasks are not hidden: `grep -rn "\- \[ \]" .kiro/specs/*/tasks.md` lists every one,
and each says either `NOT_TESTED` or `not built`.

---

## 4. Hooks — five real definitions, verified loading in the IDE

`.kiro/hooks/` holds five standalone `v1`-schema hook files. They are not decorative: four run the
tests that cover the file you just touched, one refuses to let the agent stop on a type error.

| File | Trigger | Matcher | Action |
|---|---|---|---|
| `presence-tests-on-save.json` | `PostFileSave` | presence / world source | `npx vitest --run tests/presence.test.ts tests/world.test.ts` |
| `perception-tests-on-save.json` | `PostFileSave` | perception source | `npx vitest --run tests/perception.test.ts` |
| `mail-tests-on-save.json` | `PostFileSave` | mail source | `npx vitest --run tests/mail.test.ts` |
| `gift-privacy-tests-on-save.json` | `PostFileSave` | gift / privacy source | `npx vitest --run tests/gifts.test.ts tests/cross-view.pbt.test.ts tests/web-privacy.pbt.test.ts` |
| `typecheck-before-stop.json` | `Stop` | — | `npx tsc -p .` |

**Verified, not asserted.** The project was opened in Kiro IDE 1.6.8 on 2026-12-02 and the agent log
records all five being read and registered:

```
[KiroAgent] hooks.reload.loaded {"read":5,"registered":5}
[KiroAgent] fs.hooksReload.ok {"system":"fs","durationMs":19}
```

The same log also records the gate that matters for honesty:

```
[KiroAgent] hooks.v2.executionDisabledUntrustedWorkspace
```

i.e. Kiro loaded the definitions but refused to execute them until the workspace was trusted. That is
the right default, and it is why "the hooks exist" and "the hooks ran" are two different claims.

---

## 5. What went wrong, since a write-up that only lists successes is not evidence

- **Hook creation in the web chat was interrupted.** The `createHook` tool call was cancelled before
  it ran, twice. The hook file was then written by hand in the documented `v1` format — which is why
  it was later checkable in the IDE rather than merely believed.
- **The sandbox lost the repository root.** A session that re-cloned reported `No steering files`.
  The files were there; the working directory was not the repo root. `pwd` answered it in one line.
- **Background processes do not survive between tool calls** in the web sandbox, and `/tmp` is not
  shared, so every server and its test had to run in a single command. This is recorded in
  `docs/kiro-log.md` because it shaped how the test harness was written.
- **A `pkill -f` pattern that matches its own command line kills the shell.** Also in the log.
- **One self-correction worth keeping.** The session reported the star hill as checked while the
  camera panel sat under the title and its "Use camera" button could not be clicked; the tests had
  fed hands through a test hook and never pressed the real button. Found only when a benchmark
  pressed it (`4183fd5`). The benchmark now uses the real control.
- **A second correction.** Hand start-up was attributed to 4–7 s of model creation; measured on the
  hill, with nothing else rendering, it was 0.6 s. The earlier figure was the 3D home competing for
  the CPU. The write-up says the smaller number.

---

## 6. Where a judge can see Kiro in the artefact

- The **film at 2:32.5** shows the `.kiro/` panel as it is on disk at record time — the spec list,
  the steering files and the hooks — not a drawing of one.
- `docs/KIRO_TASKS.md` holds three executable tasks (A: cross-view privacy, B: design ↔ preview ↔
  publish ↔ export consistency, C: backup and restore) with the mutation each one requires: break the
  code, watch the named test go red, revert, prove `git diff` is empty. It was executed twice — in the
  web session of 2026-11-24, and again through Kiro CLI 3.8.1 on 2026-12-02 (`docs/kiro-evidence/`),
  which is the run that closes the `KIRO_EXECUTION_PENDING` item in
  `.kiro/specs/web-atelier/tasks.md`. That second run found two things worth keeping: B1 is a weaker
  test than it looks (it went green under the draft mutation because both sides of the comparison go
  through the same function), and the privacy mutation does not produce one red test but nine.
- `docs/kiro-log.md` is 297 lines of raw session notes, including the days where the work went wrong.

---

## 7. What is not claimed

- No real hand, camera, phone, speaker or second device was used for any of this. The perception
  items that need one are ticked as `NOT_TESTED`, not as passing.
- MCP, custom agents, Kiro Crew and Powers were not used in this build.
- The hooks were verified loading in the IDE on 2026-12-02; the four `PostFileSave` hooks are
  meaningful in IDE and CLI, and the `Stop` hook is the one that applies everywhere.
