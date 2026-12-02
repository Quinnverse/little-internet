# Kiro hand-off: Tasks A / B / C

Status: **executed twice.** Once in a Kiro Web session on 2026-11-24 (the session that wrote this
file), and once on a local machine through **Kiro CLI 3.8.1 on 2026-12-02** — the run that closes
`KIRO_EXECUTION_PENDING`. Raw transcript: `docs/kiro-evidence/2026-12-02-kiro-cli-run.log`.
Nothing here was run by another tool pretending to be Kiro.

- Repo: https://github.com/Quinnverse/little-internet
- Branch: `feat/web-atelier` (PR #2)
- Baseline commit before the tasks: `d85ed16`
- Read first: `.kiro/steering/{product,security,tech}.md`, `.kiro/specs/web-atelier/{requirements,design,tasks}.md`,
  `.kiro/specs/room3d/requirements.md` (Requirement 2, privacy), `.kiro/specs/site-core/design.md` (P1–P7)
- Hook present: `.kiro/hooks/typecheck-before-stop.json` (Stop → `npx tsc -p .`). Written in the
  `version: v1` hook format that the Kiro Web `createHook` tool documents (the tool call was interrupted, so the file was
  written by hand in that format). **Verified loading in Kiro IDE 1.6.8 on 2026-12-02** — the agent log
  records `hooks.reload.loaded {"read":5,"registered":5}`, and in the same log
  `hooks.v2.executionDisabledUntrustedWorkspace`, i.e. loaded everywhere, executed only once the
  workspace is trusted.

## Rules for the run
1. Do not break correct code to create evidence. If a property holds, say so.
2. Before trusting a new property, **mutate the code and watch the test fail**, then revert.
3. Every change goes through a commit; paste the commit SHA and the exact command output below.

## Task A: cross-view privacy invariant
Claim: when a public entry becomes private and the site is republished, it disappears from: its
page, RSS, `site.json`, the embedded room data (keepsakes, entry list), the ghost/Boo visitor guide,
and media files used only by it. On the server the old files are gone.

Code to read: `src/core/privacy.ts` (`publicProjection`), `src/core/generate.ts`,
`src/core/roomData.ts`, `server/index.ts` (PUT replaces the whole site directory).

Tests: `tests/cross-view.pbt.test.ts` (A1), `tests/server.test.ts` ("Task A (server)"),
`tests/web-privacy.pbt.test.ts` (W1, W2).

Run:
```bash
npx vitest --run tests/cross-view.pbt.test.ts tests/web-privacy.pbt.test.ts tests/server.test.ts
```
Mutation to try (then revert with `git checkout src/core/privacy.ts`): in `publicProjection`
replace `p.posts.filter((post) => post.visibility === 'public')` with `p.posts`. A1 must fail.

Pass = all green, and the mutation turns A1 red.

## Task B: design ↔ preview ↔ publish ↔ export consistency
Claim: the published design decides component order per page, spans, hidden-on-phone/desktop rules,
fonts and colours in `index.html`/`pages/*.html`/`style.css`/`site.json`; the Atelier preview uses the
same renderer; the draft never leaks while a snapshot exists; the server serves the ZIP bytes.

Code to read: `src/core/design.ts`, `src/core/generate.ts` (`siteRenderer`, `renderPreviewPage`),
`src/core/siteCss.ts`.

Tests: `tests/cross-view.pbt.test.ts` (B1–B4), `tests/server.test.ts` ("Task B (server)"),
browser: `npm run e2e:atelier` (checks 4–8, 14–15).

Mutation to try: in `chosenDesign` (`src/core/privacy.ts`) return `p.web.draft` always. B3 must fail.

## Task C: full backup and restore
Claim: restoring a private backup returns content ids, keepsake links, room layout, website draft
and published snapshot, media bytes and visibility; v1 saves migrate without making private photos
public.

Tests: `tests/portability.pbt.test.ts` (C1–C4), `tests/site-core.pbt.test.ts` (P2), browser:
`npm run e2e:atelier` (step 16, restore in a fresh browser).

## How to record real evidence

| Item | Value |
|---|---|
| Kiro surface and version | Kiro CLI 3.8.1, macOS arm64, one non-interactive turn |
| Date, start/end time | 2026-12-02, 14:16 → 14:24 CST |
| Commands run and exit codes | A: `npx vitest --run tests/cross-view.pbt.test.ts tests/web-privacy.pbt.test.ts tests/server.test.ts` → **0** (20 passed), then **1** under the mutation. B: `npx vitest --run tests/cross-view.pbt.test.ts tests/server.test.ts` → **0** (18 passed), then **1** under the mutation. C: `npx vitest --run tests/portability.pbt.test.ts tests/site-core.pbt.test.ts` → **0** (11 passed, C1–C4 + P2) |
| Mutations tried and which tests failed | A: the whole post filter in `publicProjection` replaced with `p.posts` → **A1** red, plus 8 server tests (publish returns 400 once the export carries private entries). B: `chosenDesign` returns `p.web.draft` always → **B3** red, and only B3 (`qqmarkx9draftwelcome` found in `index.html`). Both reverted; `git status --short` and `git diff --stat` empty afterwards |
| Commits made (SHA + message) | none — the run was instructed not to commit, so the tree stayed clean |
| Anything Kiro found that was wrong | three things: (1) the branch/commit in this header (`feat/web-atelier` @ `d85ed16`) is stale — the checkout is `v8.2/final-experience`; (2) **B1 is a weaker test than it looks** — it stayed green under the draft mutation because it compares the generated site against `publicProjection(p).web.draft`, and that path goes through `chosenDesign`, so both sides switched to the draft together; B3 is the only test that catches the leak; (3) Task A's mutation is not a single-test signal, it cascades into the server suite |
| Screens/logs saved to | `docs/kiro-evidence/2026-12-02-kiro-cli-run.log` |

## Evidence from the Kiro Web session of 2026-11-24
- Tests added in this session: `tests/cross-view.pbt.test.ts` (5 tests), `tests/portability.pbt.test.ts`
  (4), two server tests, `tests/web-privacy.pbt.test.ts` (2, earlier).
- Mutation 1 (`publicProjection` keeps private entries): A1 failed. Mutation 2 (`chosenDesign` always
  draft): B3 failed. Both reverted; `git diff src/core/privacy.ts` empty afterwards.
- Bugs found by these tasks in product code: **none**. One false alarm in a new test (the word
  "Hello" also appears in a built-in UI string); fixed in the test, not in the product.
- Earlier in the same project (see `docs/kiro-log.md`): decisions and bugs from the 2025/26-11-23
  sessions. Hooks, MCP and custom agents were not used beyond the one hook above.
