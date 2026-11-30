# Devpost submission draft: Little Internet

**Status of this draft:** text only, nothing is submitted. Items marked **[OWNER]** need you. Every claim below was checked
against the repository at commit `39a175f` on branch `v8/game-world`. Where something is unfinished or unverified, the text
says so; the full list is in `docs/v8/KNOWN_ISSUES.md`.

## Rules check (read first)

- Official rules: https://kiroween.devpost.com/rules. An earlier automated fetch returned HTTP 403, so the 2026 rules have
  **not been read by the agent**. Descriptions of the 2025 edition list a working application that uses Kiro, a `.kiro/`
  directory at the repository root that is not git-ignored, a public repository with an OSI-approved licence, a demo video under
  three minutes, a write-up of how Kiro was used, and category fit. **[OWNER] Read the rules page yourself, including
  eligibility, the exact deadline, and whether work started before the submission period is allowed.** This repository's
  first commit is dated 2026-11-23.
- Prize amounts and chances of winning are not stated here.

## Title

Little Internet: a cosy world where your homepage is a house you live in

## Tagline

The internet used to feel like a place. Let's make it feel like home again.

## Category

Resurrection: the GeoCities-era personal homepage.

## Inspiration

Early personal homepages were made by hand and owned by the people who made them: a tiled background, an "under
construction" sign, a guestbook, friend links, an 88×31 badge, a webring you could walk. Feeds replaced them. We wanted
to bring back the making and the sense of place, with what we know now: private by default, no account, no ranking, and
a site you can export and keep running without us.

The idea we added is that the homepage should feel like somewhere you visit. So the home is a small 3D world, and the page
is one of the things in it.

## What it does

Little Internet is a browser app with three parts. Branch `v8/game-world` is the part we are submitting.

**Resurrection: the personal site.**
- A visual **Web Atelier** for the website: add, remove, reorder and resize components (welcome, about, diary, photo gallery,
  bookshelf, memory collection, audio welcome, guestbook, cool links, webring, 88×31 badge, text, images and GIFs, stickers,
  under-construction sign), tiled backgrounds, fonts, colours, pages, undo and redo, phone preview, and a draft that stays
  hidden until you publish.
- A **webring** you join on purpose. Prev, Next and Random link real published homes in join order, without ranking.
- **Close the Door** deletes the published copy. **Move my home** downloads a website ZIP that is a plain static site, or a
  private backup.
- Three published demo homes with fictional owners, each in a different style, built with the same editor and publisher as
  anyone else's.

**Experience: the world.**
- A 3D home you walk around in. The owner walks to the armchair and sits, to a bed or couch and lies down, to the desk and
  sits at the computer, and to the shelf and takes a book. Five animated people can be chosen at the hall mirror.
- Home, a yard, a plaza, a lantern garden, an exercise lawn and a star hill, with a world map. In the public places other
  people can be present at the same time, anonymously ("Guest" and a few letters) unless you choose to show your home's name.
- When you come back, the home greets you with true lines only (how long it has been, a date you wrote, a post from a year ago).
  No streaks and nothing "missed".

**Interaction: hand gestures.**
- With the camera on (only after you press a button), you can draw starlight with a finger, gather light with a fist, open the
  hand to launch a firework, hold a ball of stars with two hands, and make a heart. On the star hill you can catch fireflies,
  carry them to a jar, and three make a jar lamp for your home.
- Every gesture has a mouse, touch or keyboard route. A beat game on the lawn (rhythm rings) needs no camera at all.

**The intended loop** is: enter your own home, make a star or firework piece with your hands, collect and place it, add it to
your website, publish, and export an independent static site. **Not all of it is built.** Entering, hand-made starlight and
fireworks, publishing and export work. Keeping a starlight or firework piece as an object, and therefore putting it on the
website, is **not built**; today only fireflies are kept (as a jar lamp) and a wish is saved as a text entry.

## How we built it

TypeScript with Preact, Three.js, zod and Vite. A Node 22 server with SQLite handles publishing, the guestbook and the webring,
and a WebSocket server (`ws`) handles presence. Hand tracking uses MediaPipe's hand model, served from the app itself with
no CDN. The same renderer produces the live preview, the published site and the exported ZIP, so what you design is what
visitors get. Published pages run in a CSP sandbox and the server validates what the editor sends.

Art: the five people and six pieces of furniture are KayKit packs (CC0, Kay Lousberg), cut down by scripts in
`scripts/assets/`. The rest of the room is low-poly models written in Blender from code. Outdoor places are built from
primitives and a procedural texture. Sounds are synthesised in the browser. No AI-generated model is shipped. Licences and
changes: `docs/LICENSES.md`.

Quality checks: unit and property tests (fast-check), a presence protocol script, and headless-Chromium browser scripts
(Playwright). Counts and results per area are in `docs/v8/STATUS.md`. See the limits below for what they mean.

## How Kiro was used

This is what the repository supports, and how far.

- **Steering:** `.kiro/steering/` has five files (`product.md`, `tech.md`, `security.md`, `human-internet.md`,
  `v8-world.md`). They set scope, privacy rules (for example "camera and microphone only after the owner chooses", "no invented
  players or events") and reporting rules. The log describes them being written before code and applied in later sessions.
- **Specs:** `.kiro/specs/` has eleven folders with requirements, design and tasks (site-core, editor, ghost, voice-capsule,
  room3d, web-atelier, multimodal-perception, boo-interaction, heart-mail, memory-gifts, v8-world). V8's design compares
  alternatives, for example native WebSocket against Socket.IO and Colyseus, and picks one with reasons.
- **Property-based tests with mutation checks:** privacy, injection, determinism and round-trip properties. `docs/KIRO_TASKS.md`
  describes breaking the privacy filter and the design choice on purpose, watching a named test fail, and reverting.
- **Hooks:** `.kiro/hooks/` has five hook files (typecheck before stopping; privacy, mail, perception and presence tests on
  save). They were written in the hook file format; **we have no record of them firing.**
- **Agent sessions:** `docs/kiro-log.md` describes the V8 work done in Kiro Web sessions, with small commits, sub-agents that
  mapped existing code before changes, bugs found by looking at screenshots, and two of the agent's own reporting mistakes that
  were corrected. 65 of the repository's 115 commits carry the author `Kiro Agent`.
- **Not used:** the local Kiro IDE, MCP servers and custom agents.

**What this does not prove.** The repository holds no session transcripts, screenshots of Kiro, hook output or Kiro version
numbers. The log is a first-person written account. The "evidence" table in `docs/KIRO_TASKS.md` is empty. The commit author is
metadata anyone can set. The test files and commits can be checked by anyone; the account of how Kiro was used cannot be
confirmed from the repository alone. **[OWNER]** If you have your Kiro session history, attach or link it.

## Challenges

- **Design freedom that stays safe.** Widgets reference content by id, every CSS value comes from a validated enum or colour,
  published pages run in a CSP sandbox, and the server re-validates what the editor produced. A draft stays invisible until
  publish while the preview uses the real renderer.
- **Keeping the game world honest.** The rules we gave ourselves ruled out invented social life: the presence count is the number
  of open connections, and a greeting may only say true things. While wiring the greeting we found a "someone left a gift at the
  door" card that appeared for every home with no real sender, and relabelled it as the house's.
- **Asset size.** Five animated characters came to 18 MB. Disposing an animation in the glTF tool left its keyframe data
  in the file. After removing it and storing the 21 animations once for all five people, the first person costs about 350 KB
  on the wire and each further person about 67 KB.
- **Hand tracking start-up.** In our headless test setup, the first start took about 4 s and a restart within 60 s about 1.3 s
  after we kept the model alive. That figure is from software rendering and a fake camera, not a phone.
- **Testing without devices.** Everything was driven in headless Chromium with software GL and synthetic input. We found bugs by
  looking at screenshots that tests had missed, including a camera panel hidden under a title, near-black night foliage, and a
  person standing half under the floor.

## Accomplishments

- A privacy property that holds under test: when a public entry becomes private and the site is republished, it disappears from
  the page, the feed, the site data, the 3D room data and its media.
- A published site that can be exported as a static ZIP and served from any static host, checked by crawling every link from a
  bare static server.
- Real-time presence over a WebSocket with a 21-check protocol script that passes against a copy of the production layout.
- People, furniture and camera that behave as one system: a walk, align, animate, use, get-out flow for each piece of
  furniture, with a camera that avoids walls.
- A written list of what is not done, kept alongside the code.

## What we learned

- Look at the picture. Several defects (hidden buttons, blue night stones, white flowers, a person under the floor) passed
  the tests and were found only in screenshots.
- A passing headless run is not a device result. We kept labelling results by evidence kind (unit, protocol script,
  headless browser, real device) so a number from software rendering was never reported as a phone number.
- One maker per asset category looks better than a mix, and the small set of rules in an art bible kept the scenery
  consistent.
- Owner-chosen constants need an agreed comparison. We set the indoor scale factor by checking against real-world
  furniture sizes and have not yet compared it by eye with the owner.

## What's next

- Keep a starlight or firework piece as an object, place it in the room and on the website. This closes the loop.
- Test with a real camera, real phones and real people, and tune the gestures.
- Deploy the preview (`deploy/v8ctl.sh`, owner-run), then check presence over a real network and fix beat sync across device clocks.
- Replace the remaining Blender furniture with the matching KayKit set, and add authored outdoor assets.
- Things that change while you are away (plants, weather, notes from Boo), so coming back has a reason.

## Honest limits

- All testing so far was headless Chromium with software GL and synthetic input. No real GPU, phone, human play or
  real-camera testing has been done.
- Nothing is deployed. The deployment script has never run on a server.
- The scale constant `INDOOR_K = 0.6` was not chosen by an agreed visual comparison. A WebGL texture warning is uninvestigated.
  Hotspot dots float over props. Outdoor scenes are low-poly. Multiplayer beat sync depends on device clocks.
- The Chinese text has not been reviewed by a native speaker.

Full list: `docs/v8/KNOWN_ISSUES.md`.

## Built with

TypeScript, Preact, Three.js, Vite, zod, Node.js, SQLite (`node:sqlite`), WebSocket (`ws`), MediaPipe Tasks Vision (hand
tracking), fast-check, vitest, Playwright, jsdom, Blender (Python), glTF-Transform, KayKit asset packs (CC0), Kiro.

## Links **[OWNER]**

- Live app: none for this branch (not deployed).
- Repository: https://github.com/Quinnverse/little-internet (branch `v8/game-world`).
- Video: record per `docs/submission/DEMO_SCRIPT_3MIN.md`; under three minutes.

## Submission checklist

- [ ] Rules re-read on the official page; deadline and eligibility confirmed **[OWNER]**
- [ ] The submitted branch is the one judges see; repository public with the MIT licence visible, `.kiro/` at the root and
      not git-ignored (`.gitignore` was read: `.kiro` is not listed) **[OWNER]**
- [ ] Deployed with `deploy/v8ctl.sh`, then `scripts/live-check.mjs` and `scripts/presence-proof.mjs` run against it **[OWNER]**
- [ ] Real-device checklist (`docs/REAL_DEVICE_CHECKLIST.md`) done, results added to the README **[OWNER]**
- [ ] Rehearse the hand-gesture shot with a real webcam before recording **[OWNER]**
- [ ] Video recorded from the real product, under three minutes, link added **[OWNER]**
- [ ] Kiro session history attached or linked if available **[OWNER]**
