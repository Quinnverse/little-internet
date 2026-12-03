# Recording checklist (Mac, with a GPU)

## Final status — 2026-12-02

The automatic part is **done**. All four segments were recorded in real time on the owner's Mac (each
`.film-work/segments/*.json` says `"mode": "realtime"`), composed to **2:53.08**, with English narration, burned
subtitles, music and title cards. The final cut is `.film-work/final-edit-v7/final-v7e.mp4`; the subtitle file is `.film-work/out/Little-Internet-Film.srt`; the submission copies are `Little-Internet-Demo.mp4` and `.srt`.
The real-hand clip was **not** supplied, so the film keeps the mouse-drawn star and the honest on-screen note.
The Kiro IDE clip was **not** supplied; the Kiro card is built from the real spec/tasks/commit/test files.

What is left is owner-only: a real-hand clip if wanted (section 2), a Kiro IDE/Web clip if wanted (section 3), and
the public YouTube upload (section 4).

Almost everything is recorded by script. You supply two short clips, and only if you want them in the film.
Total hands-on time: about 25 minutes, 12 of which are the script running by itself.

## 1. The automatic part (about 12 minutes, nothing to do while it runs)

```bash
git fetch origin && git checkout final-cut/submission && git pull
brew install ffmpeg            # once
npm install && npx playwright install chromium     # once
scripts/final-cut/record-all.sh
```

It builds the app, starts its own server on port 8799 with its own empty data folder and its own browser profile
under `.film-work/` (your own Little Internet data is not touched), seeds the three demo homes, and records four
segments in real time in a visible Chromium window. **Do not touch the mouse or keyboard while it runs.** Close other
windows so nothing covers it.

| File (in `.film-work/segments/`) | What it shows | Real length |
|---|---|---|
| `a-home.mp4` | doorstep, type "Rowan", the room at night, Star Hill, draw a star with the **mouse**, fireworks, keep, Boo catches it, hang it, reload, still there | about 45 s |
| `b1-edit.mp4` | journal: one private entry, one public entry; Web Atelier: subtitle, banner, About, add "A creation", resize, phone preview, save draft | about 70 s |
| `b2-publish.mp4` | publish, Internet Walk, save two friend badges, join the webring | about 45 s |
| `c-own.mp4` | the public address, a neighbour through the webring, download the ZIP, open it from a folder with Little Internet blocked | about 35 s |

When it finishes it runs `compose.mjs` and writes the composed cut under `.film-work/out/`; the current approved cut is `.film-work/final-edit-v7/final-v7e.mp4`. Loading
waits are cut and only silent stretches are sped up (never under narration). If the result is over 180 s, run
`node scripts/final-cut/compose.mjs --target 170 --maxspeed 4`. The report is `.film-work/out/compose-report.json`.

Re-record one segment: `scripts/final-cut/record-all.sh b1-edit` (keeps the earlier state; `a-home` starts a new home).

**Look at `.film-work/out/` once before trusting it**: the first pass on a real GPU has never been seen by me.
Things I could not check in the cloud: window size on your display (the script asks for 1280 x 720), frame
pacing, whether a headed window steals focus on macOS, and every moment the recorder waits for a slow load.

## 2. The real-hand clip (optional, 15 minutes including the test)

Without it the film keeps the mouse-drawn star and says so in a note on screen ("Drawn here with a mouse.").
**Never present the mouse shot as a hand.**

1. `./scripts/mac-hand-test.sh`, enter a name, **World > Star hill**, **Paint with your hands**, allow the camera.
2. The pill under the title must read `Input: camera hand · <number>`. If it says `mouse`, this is not the test.
3. Record **screen and hand together in one shot** (a phone filming the monitor, or a screen recording with the
   webcam picture visible). 12 to 20 seconds:

| Second | Do | Must be visible |
|---|---|---|
| 0-3 | Hold still, hand out of frame, then raise it | pill `Input: waiting for your hand`, then `camera hand` |
| 3-8 | One finger up, draw a star in the air | the golden trail follows the fingertip; pill counts up |
| 8-11 | Close the hand into a fist and hold it | light gathering |
| 11-14 | Open the hand | a firework |
| 14-17 | (optional) two hands, make a heart | the heart in the sky |

4. Save as `.film-work/footage/real-hand.mp4`, then `node scripts/final-cut/compose.mjs`. The composer replaces
   the mouse-drawn star span in `a-home` with your clip (up to 20 s) and starts the narration line 0.3 s into it.
5. Fill in the result table in `docs/final-cut/HAND_TEST.md` and commit it.

If any gesture fails, say so in that table. A recorded failure is evidence too.

## 3. The Kiro IDE clip (optional, 20 minutes)

The film already has a Kiro card built from real files (spec, tasks, commit, tests). A screen recording of Kiro
itself is stronger. Use a **real unfinished task** so nothing is staged. This one exists:

> When publishing is refused because the address already belongs to someone else (the server answers 403), the
> publish dialog shows a raw error. Add a clear message ("This address is taken. Change your site's name in
> Settings.") and a test. Write the requirement first, then the tasks, then the code.

1. Open the repo in **Kiro IDE**. Start a **spec** and paste the paragraph above. Let it write `requirements.md`.
2. Approve, let it write `design.md` and `tasks.md`, run the tasks.
3. Show the diff and `npm test` passing, then the message in the app (type a name that is already published,
   such as one of the demo homes, and publish).
4. Record the screen, 14 s is enough in the film. Save as `.film-work/footage/kiro-ide.mp4`.
5. Commit the new `.kiro/specs/...` files. They are the evidence; the video only points at them.

Do not edit the recording to look faster than it was. Do not film a task Kiro did not do.

## 4. Before you upload

- Play the whole file with sound. Check that no narration line is cut off and the music is not louder than speech.
- The film must be under 3 minutes (`compose-report.json` says `total`). Devpost judges are not required to watch past it.
- The address on screen in `c-own` is `http://127.0.0.1:8799/@rowan/`. That is honest for a local recording, and the
  note on screen says "Public address: ..." with the real address. Do not run the recorder against the production domain:
  it would create a home called Rowan there. Deploy first if you want the real domain visible in a separate, hand-made clip.
