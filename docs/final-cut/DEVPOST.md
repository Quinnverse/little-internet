# Little Internet: GeoCities, brought back as a home you can walk into

**Kiroween 2026 · Resurrection**

| | |
|---|---|
| Live app | **https://preview-little.quinnverse.tech** |
| Source | **https://github.com/Quinnverse/little-internet**, branch `final-cut/submission` (MIT) |
| Film | **2:53**, English narration + English subtitles. **YouTube URL: OWNER TO PASTE** (upload `Little-Internet-Demo.mp4`; subtitle file `Little-Internet-Demo.srt`) |
| Run it | `npm ci && npm run build && PORT=8787 DATA_DIR=data APP_DIR=dist node server/index.ts`, then http://localhost:8787 |
| Demo homes | [/@the-book-nook/](https://preview-little.quinnverse.tech/@the-book-nook/) · [/@somewhere-by-the-sea/](https://preview-little.quinnverse.tech/@somewhere-by-the-sea/) · [/@the-midnight-internet/](https://preview-little.quinnverse.tech/@the-midnight-internet/) |
| Starlight gallery | [/@rowan/](https://preview-little.quinnverse.tech/@rowan/) |

## Inspiration

GeoCities is gone, and with it the idea that a person could own a place on the web: a homepage with a guestbook, a
webring, a photograph of a desk, a diary nobody indexed. What replaced it is a profile, rented and ranked.

Little Internet is a small act of resurrection: a home you can walk into, decorate by hand, and actually own — then
take away as a folder of plain files.

## What it does

- **A room you walk into.** A small cabin at night with a CRT, a lamp, a window onto a hill, and Boo, a small ghost.
- **A sky you draw in.** On Star Hill you draw with starlight using a mouse, a finger, or your hand in front of the
  camera (MediaPipe, on device). A fist gathers light; an open hand sends it up as a firework. What you draw becomes a
  keepsake that Boo carries home and hangs on your wall. A pill on screen says whether the input is a mouse, a touch or
  a camera hand, so a recording cannot be mistaken for something it is not. The film’s Star Hill beat is a real
  mouse-mode capture, labelled on screen **Drawn here with a mouse** / **Input: mouse**; it is not a real-hand pass.
  Camera hand tracking exists in the build, but a correctly framed real hand was not verified for this submission, so
  the film does not claim it.
- **A journal with a private side.** Everything starts private. You choose, entry by entry, what visitors may see.
- **A website you edit for real.** The Web Atelier edits the same memories: words, components, size, order, colours, a
  phone preview. This round added **Starry Cabinet**, a night-sky starter style with gold hairlines and framed plates,
  now what a new home starts with. It is data (tokens, starter components, one scoped stylesheet), so everything on it
  can be changed in the editor.
- **Neighbours without an algorithm.** Save a friend’s 88×31 badge, join the webring: Prev, Next, Random.
- **A site you can take away.** “Move my home” gives a ZIP of plain files. Unzip it anywhere, with no Little Internet
  behind it, and it opens — including the 3D room. We checked it with the platform’s server blocked.

## Potential Impact

**Who it is for.** People who want to keep a record of their life and make something on the web, but do not want to
become content creators: students, hobbyists, quiet internet people, and anyone who misses the feeling of a personal
homepage. They are not trying to grow an audience. They are trying to have a place.

**The problem.** Social platforms turned personal expression into profile optimisation. The feed decides what is seen,
the template decides what a page looks like, and the platform decides whether the archive still exists next year. A
private thought becomes content; a hobby becomes a personal brand; a homepage becomes a rented shop window. For people
who do not want to be creators, there is almost no middle ground between "post into the algorithm" and "learn to
deploy a static site".

**The solution.** Little Internet makes the middle ground tangible. You walk into a small 3D home, write something
private, optionally turn it into an object, and publish only what you choose. The website is edited visually, not
generated from a template, and it is exported as plain HTML/CSS/JS plus a working 3D room. There is no account, no
feed, no follower count and no ranking. The webring is joined on purpose, one neighbour at a time.

**Why it can matter beyond this demo.** The cost of personal publishing has fallen, but the *sense of ownership* has
not recovered. A generation has learned that a page belongs to a platform. Little Internet is a small counter-example:
a page you can hand-edit, a room that runs from a folder, a site that still opens when the service is gone. That is a
cultural argument as much as a technical one. If it works, it lowers the first step for people who would never rent a
server, and it keeps a piece of the open web alive as something you *live in*, not just browse.

**What we are not claiming.** We have not run user studies, we do not claim traction, retention or revenue, and we
have not measured a market. The impact case is based on the product that exists, the problem it addresses, and the
fact that the export path is real: the ZIP opens offline, including the 3D room. We would rather state that plainly
than invent user quotes.

## How we built it

Preact, TypeScript and Three.js. The site generator is pure functions that return strings, which is why the export is
really static. One Node process serves the app, the API, published sites and a presence channel, with SQLite from
`node:sqlite`. Every exported page carries a strict CSP.

## The Kiro part

The repository is spec-first: `.kiro/specs/` has thirteen specs, `.kiro/steering/` five files, `.kiro/hooks/` five
hooks (including one that runs the type checker before an agent may stop). This round ran in **Kiro Web**, which the
2026 rules explicitly allow.

The Starry Cabinet task ran in this order, and each step is a file you can open:

1. `.kiro/specs/starry-cabinet/requirements.md`: five requirements, written before any code.
2. `design.md`: which files change, and what evidence each requirement needs.
3. `tests/starry-style.test.ts`: written first, failed, then passed (14 tests). A mutation (an external `url(...)` in
   the stylesheet) turned the safety test red, and was reverted.
4. Commit [`3f78353`](https://github.com/Quinnverse/little-internet/commit/3f78353): the implementation, 10 files,
   454 insertions. Follow-ups in `15ba65d`; the final cut is `5263eac`.
5. `scripts/final-cut/verify.sh`: the real-time end-to-end script, now **24 checks**, including a unique private marker
   that must appear in no public file and an offline 3D frame that must be non-empty.

The film’s Kiro card walks through those files in sequence — requirement, tasks and passing tests, commit stat, then
the published page — each enlarged so the text is readable. It is **not** a recording of Kiro IDE; the session ran in
Kiro Web and its transcript lives in the owner’s Kiro account. We did not stage a fake Kiro execution.

## Challenges

- **Privacy that does not depend on remembering.** One projection function builds what the site generator, the publish
  API and the exporter all show. Property tests generate random homes and assert that no private text reaches a public
  file.
- **An export that runs offline.** The ZIP was complete and still broken until the exported page’s CSP allowed `blob:`
  on `file://`. The final check opens the ZIP from a folder, in a fresh browser, and reads the actual WebGL frame — not
  just the presence of a `<canvas>`.
- **Recording a 3D scene without lying about performance.** An earlier cloud machine drew the room at about 5 fps, so
  the first cut was recorded frame by frame on a paused clock. That is honest about the picture and dishonest about
  performance, so the final film is recorded in real time on the owner’s Mac.
- **Shipping the container.** A clean Docker build exposed two real faults: `npm ci` ran a `postinstall` script before
  that script was copied, and the runtime image omitted `src/growth`, which the server imports. Both are fixed and
  recorded in `DEPLOY.md`.

## What we verified — and what we did not

**Verified on real hardware:** 24/24 end-to-end checks on the final-cut base, on an Apple M4 in real Chrome, with Chrome reporting
`ANGLE Metal Renderer: Apple M4` (not SwiftShader): first-run, room, Star Hill, journal privacy, publish, visitor
page, webring, ZIP export, privacy scan, offline `file://` page, offline 3D frame, and no platform requests from the
export. On the merged submission branch, the full unit suite passes 735/735 and the current end-to-end flow passes 23/23. The live domain passed 13/13 read-only checks, the three demo homes return 200, `@rowan` is the Starry Cabinet
page, and the live WebSocket answered `welcome` and `pong`. Publishing to an address another owner already holds now
returns **409** with a friendly message and an inline new-address field; live-tested on `@the-book-nook`.

**Not verified, not faked:** a real hand in front of a real camera (the entry point, the input pill and the filters
exist; the final film uses a real mouse-mode capture labelled `Drawn here with a mouse`, not a real-hand pass), a real
phone (390 px checks are emulation), Safari/Firefox, and access from inside mainland China. The narration is a
synthetic Piper voice; the music is generated in code.

## Testing instructions for judges

1. Open https://preview-little.quinnverse.tech. Type a name at the door, or choose one of the three demo homes.
2. In the room, open **World → Star Hill**. Draw with the mouse; the pill must say `Input: mouse`.
3. Open the **Web Atelier** from the room. Change a heading, add a component, save, then **Publish**.
4. Open the public address in a new tab. The private entry must not appear.
5. Back in the room, use **Move my home** to download the ZIP. Unzip it and open `index.html` with the network off.
6. `@rowan` is the Starry Cabinet showcase; `@the-book-nook`, `@somewhere-by-the-sea` and `@the-midnight-internet` are
   the three demo homes in the webring.

## Built with

Preact · TypeScript · Three.js · Vite · `node:sqlite` · `ws` · MediaPipe Tasks Vision · Kiro Web

## Assets and licences

MIT for the project. Three.js, Preact, Zod, fflate, ws (MIT); MediaPipe (Apache-2.0); KayKit character and furniture
packs (CC0, credit to Kay Lousberg); Poly Haven wood texture (CC0); Piper “Alba” narration (CC BY 4.0, University of
Edinburgh CSTR). Full provenance: `docs/LICENSES.md`. No GeoCities page, GIF or text is copied.
