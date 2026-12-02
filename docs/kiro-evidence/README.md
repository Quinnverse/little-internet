# Kiro evidence

Raw output, kept as it was produced. Nothing here is retyped from memory.

| File | What it is |
|---|---|
| `2026-12-02-kiro-cli-run.log` | Stdout of a single non-interactive `kiro-cli chat` turn (Kiro CLI 3.8.1, macOS arm64) that executed Tasks A / B / C from `docs/KIRO_TASKS.md` on branch `v8.2/final-experience`. It read the task file, ran each baseline, applied each named mutation, watched the named test go red, reverted, and reported `git status` / `git diff --stat` as empty. |

The filled-in evidence table lives in `docs/KIRO_TASKS.md` under "How to record real evidence".

Two results in that log are worth more than the green runs:

- **B1 is weaker than it looks.** Under the draft mutation it stayed green, because it compares the
  generated site against `publicProjection(p).web.draft` and that path goes through `chosenDesign`,
  so both sides moved to the draft together. B3 is the only test that catches the leak.
- **A failed mutation is not a single red test.** Dropping the privacy filter turned A1 red and then
  cascaded into eight server tests, because publishing correctly rejects a `site.json` that still
  carries private entries.
