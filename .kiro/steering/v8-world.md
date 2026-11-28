---
inclusion: always
---

# V8 world rules

- Work happens on `v8/game-world`. Do not merge `main` and do not touch production or other sites.
- Label what a result is: unit, protocol script, headless browser (software GL, synthetic camera), real device. Headless
  numbers are never real-device numbers.
- No invented players, counts, friends or events. A count is the number of open connections.
- Camera and microphone only after the owner chooses; stop releases the stream. Every gesture play needs a pointer or touch
  alternative. No streaks, forced tasks or penalties for absence.
- Test hooks (`__liFeedHands`, `__liPlace`, `__liFlies`) exist only in DEV or `--mode e2e` builds.
- When a screenshot tool caches by path, copy to a new filename before viewing.
- Do not delete or loosen an assertion to make a test pass; fix the code or the test's assumption and say which.
