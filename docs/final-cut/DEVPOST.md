# Little Internet: GeoCities, brought back as a home you can walk into

**Kiroween 2026 · Resurrection**

| | |
|---|---|
| Live app | https://preview-little.quinnverse.tech (**update after deploying this branch**, see `DEPLOY.md`) |
| Source | https://github.com/Quinnverse/little-internet, branch `final-cut/submission` (MIT) |
| Film | *(paste the upload link; the file is `.film-work/out/Little-Internet-Film.mp4`, under 3 minutes)* |
| Run it | `npm ci && npm run build && PORT=8787 DATA_DIR=data APP_DIR=dist node server/index.ts`, then http://localhost:8787 |

## Inspiration

GeoCities is gone, and with it the idea that a person could own a place on the web: a homepage with a guestbook, a
webring, a photograph of a desk, a diary nobody indexed. What replaced it is a profile, rented and ranked.

## What it does

- **A room you walk into.** A small cabin at night with a CRT, a lamp, a window onto a hill, and Boo, a small ghost.
- **A sky you draw in.** On Star Hill you draw with starlight using a mouse, a finger, or your hand in front of the
  camera (MediaPipe, on device). A fist gathers light, an open hand sends it up as a firework. What you draw becomes a
  keepsake that Boo carries home and hangs on your wall. A pill on screen says whether the input is a mouse, a touch or
  a camera hand, so a recording cannot be mistaken for something it is not.
- **A journal with a private side.** Everything starts private. You choose, entry by entry, what visitors may see.
- **A website you edit for real.** The Web Atelier edits the same memories: words, components, size, order, colours, a
  phone preview. This round added **Starry Cabinet**, a night-sky starter style with gold hairlines and framed plates,
  now what a new home starts with. It is data (tokens, starter components, one scoped stylesheet), so everything on it can
  be changed in the editor.
- **Neighbours without an algorithm.** Save a friend's 88x31 badge, join the webring: Prev, Next, Random.
- **A site you can take away.** `Move my home` gives a ZIP of plain files. Unzip it anywhere, with no Little Internet behind
  it, and it opens. We checked that with the platform's server blocked: the page asked it for nothing.

## How it was built

Preact, TypeScript and Three.js. The site generator is pure functions that return strings, which is why the export is
really static. One Node process serves the app, the API, published sites and a presence channel, with SQLite from
`node:sqlite`. Every exported page carries a strict CSP.

## The Kiro part

The repository is spec-first: `.kiro/specs/` has thirteen specs, `.kiro/steering/` five files, `.kiro/hooks/` five hooks
(including one that runs the type checker before an agent may stop).

This round's task, **Starry Cabinet**, ran in this order, and each step is a file you can open:

1. `requirements.md`: five requirements, written before any code.
2. `design.md`: which files change and what evidence each requirement needs.
3. `tests/starry-style.test.ts`: written first, failed, then passed (14 tests). A mutation (an external `url(...)` in the
   stylesheet) turned the safety test red, and was reverted.
4. Commit `3f78353`: the implementation (10 files, 454 insertions).
5. A real-time end-to-end script (`scripts/final-cut/verify.sh`), 23 checks, including a unique private marker that
   must appear in no public file.

The film's Kiro card reads those files off the repository when it is built. It is **not** a recording of Kiro IDE; the
session ran in Kiro Web and its transcript lives in the owner's Kiro account.

## Challenges

- **Privacy that does not depend on remembering.** One projection function builds what the site generator, the publish API
  and the exporter all show. Property tests generate random homes and assert no private text reaches a public file.
- **An export that runs offline.** The ZIP was complete and still broken until the exported page's CSP allowed `blob:` on
  `file://`.
- **Recording a 3D scene without a GPU.** The cloud machine drew the room at about 5 frames per second, so the first cut was
  recorded frame by frame on a paused clock. That is honest about the picture and dishonest about performance, so the final
  film is recorded in real time on a Mac.

## What is verified, and what is not

Verified (headless Chromium, software GPU, a mouse): the whole flow from the front door to the public page, the webring, the
export, the privacy scan, and the ZIP opened from a folder and from a static host with the platform blocked
(`docs/final-cut/evidence/verify/verify-flow.md`, 23 of 23). 700+ unit and property tests pass.

**Not verified, and not faked:** a real hand in front of a real camera (an entry point and a protocol exist; the film
shows the star drawn with a mouse and says so), a real phone, Safari and Firefox, frame rate on a real GPU, access from inside
mainland China. The narration is a synthetic voice.
