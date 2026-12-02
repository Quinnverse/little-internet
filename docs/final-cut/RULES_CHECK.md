# Rules check (Kiroween 2026, Resurrection)

**Provenance, read this first.** The official rules page (`kiroween.devpost.com/rules`) returned HTTP 403 to the
agent's fetch tool, so the rules were **not read in full**. What follows combines:

- a search-result snippet of the 2026 page: only new projects are eligible and they must be built during the Submission
  Period, 30 October to 4 December 2026;
- a third-party summary of the **2025** rules (https://dev.to/brian_mk/decoding-kiroween-4nm, posted 2025-11-04) for
  everything else. The 2026 rules may differ. **Open the official page and check each row before you submit.**

| Requirement (source) | State here | Evidence |
|---|---|---|
| Built during 30 Oct - 4 Dec 2026, a new project (2026 snippet) | First commit is 2026-11-23; last 2026-12-02. | `git log --all --reverse` |
| A working application that uses Kiro (2025 summary) | Specs, steering, hooks in `.kiro/`; this round's work is spec first. | `.kiro/specs/starry-cabinet/`, `docs/final-cut/KIRO_EVIDENCE.md` |
| Category | **Resurrection**: the GeoCities-era personal homepage | README, Devpost copy |
| Demo video under three minutes (2025 summary) | Target 2:55. `compose-report.json` prints the real length. **Not produced yet**, see `RECORDING_CHECKLIST.md`. | |
| Public repository, OSI licence visible (2025 summary) | Public; MIT (`LICENSE`, GitHub reports `MIT`). | `gh api repos/Quinnverse/little-internet` |
| `/.kiro` at the root and not in `.gitignore` (2025 summary) | Present, tracked, not ignored. | `git check-ignore` prints nothing for `.kiro/specs/...` |
| Installable and runnable as described (2025 summary) | `npm ci && npm run build && node server/index.ts`; verified end to end by `scripts/final-cut/verify.sh`. | `evidence/verify/verify-flow.md` |
| A written explanation of how Kiro was used (2025 summary) | `docs/final-cut/DEVPOST.md`, "The Kiro part". | |
| Access for judges | Live domain exists but runs the older build. Deploying this branch is the owner's step. | `DEPLOY.md` |
| Third-party material cleared | Models built in Blender from code; no AI-generated 3D model ships. Narration voice credit and licence in `docs/LICENSES.md`. | `docs/LICENSES.md` |

Judging criteria in the 2025 summary (potential value, implementation with Kiro, quality and design) are not scored here.

Things only you can do: read the official 2026 rules, fill the Devpost form, upload the video, paste the repository
and live links, tick the category, and confirm team membership.
