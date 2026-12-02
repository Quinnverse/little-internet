# Tasks: Starry Cabinet

- [ ] 1. Model: add `starry` to `STYLES`, `STARTER_TOKENS`, `starterDrafts`, `STARRY_COPY` (Req 1, 2)
- [ ] 2. Test first: `tests/starry-style.test.ts` fails before task 1, passes after (Req 1, 2, 3.2)
- [ ] 3. Stylesheet: `STARRY_CSS` scoped to `body.style-starry`, wired into `styleCss` (Req 3)
- [ ] 4. Labels: English and Chinese style name and description (Req 4.1)
- [ ] 5. Front door and Setup default to `starry` (Req 4.2)
- [ ] 6. Render a real project at 1440 and 390 px, check overflow and contrast, save screenshots (Req 3.1, 3.3)
- [ ] 7. Export ZIP carries the starry stylesheet (Req 3.4)
- [ ] 8. Film script drives the real editor (Req 4.3)
- [ ] 9. Update `docs/final-cut/evidence/` and `docs/kiro-log.md` with commit SHAs and command output (Req 5)

## Run

```bash
npx vitest --run tests/starry-style.test.ts
npm run typecheck
```
