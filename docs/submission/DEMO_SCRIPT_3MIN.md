# Three-minute demo video: shot list and voiceover

Target length **2:55** (the rules ask for under three minutes; re-read them, see `DEVPOST.md`). This replaces the older
`DEMO_SCRIPT.md`, which describes the v7 demo and does not include the world, the people or hand play.

The video follows the loop: enter your own home, make a star or firework piece with hand gestures, collect and place it,
add it to the website, publish, export an independent static site.

## Status tags

Each shot is tagged by what the repository does today, decided by reading `src/` (the file is named in each shot).

- **[READY]** The feature exists and has been exercised, but only in headless Chromium with software rendering and
  synthetic input. "Ready" means "code exists and passed those checks", not "seen working on a real device".
- **[PARTIAL]** Part of the shot exists. The note says what is missing.
- **[NOT YET BUILT]** There is no code for it. Do not film it, and do not say it in the voiceover.

## Read before recording

- Nothing is deployed. Record against a local server (`npm run build`, then `npm run server`; see `README.md`). Do not
  show a public address, because none exists for this branch.
- Hand tracking has only been run with synthetic hand landmarks, never a real camera or a real hand. **Rehearse shot 4 with
  your real webcam first.** If recognition is poor, record the mouse path (it uses the same controller) and say "with
  a mouse or your hands" instead of implying a hand-only demo.
- No real GPU, phone or human play has been tested. Record on the machine you will use and check the frame rate yourself.
  Do not quote an FPS or a load time.
- Use your own recreation of an old-style homepage for the opening. Do not use GeoCities archive images
  (`docs/LICENSES.md`).
- Do not say: user numbers, win chances, "works on iPhone/Safari", "AI", "multiplayer community", "tested with players".
- The three published demo homes need `scripts/seed-demo.mjs` against your local server. Sample homes are fictional;
  label them as demos on screen.

## Reset before each take

1. Start the server fresh and seed the demo homes (`README.md`, "Run it locally").
2. Use a fresh browser profile, so the doorstep first-run appears.
3. Hands rehearsed and camera permission granted for the page (a permission prompt on camera is fine to show: it is the
   consent step).

## Shot list

| # | Time | Tag | On screen | Voiceover |
|---|---|---|---|---|
| 1 | 0:00–0:10 | **[READY]** (no product needed) | A hand-made recreation of an old homepage: tiled background, "under construction", a guestbook, an 88×31 badge row. Cut to a blank browser tab. | "The personal homepage used to be a place you made by hand. We wanted to bring that back as somewhere you can walk into." |
| 2 | 0:10–0:28 | **[READY]** `Arrival.tsx` | New browser. Night, a small house with its light on, the pet Boo at the door. Press **Open the door**; the camera follows you in; the room appears, lit. | "Little Internet starts on your own doorstep. There is no account. You open the door and you are home." |
| 3 | 0:28–0:40 | **[READY]** `room3d/people.ts`, commits `7e551fc`, `193989b` | The owner is tapped to the armchair, walks over and sits. Quick cut to the hall mirror choosing one of five people. | "This is a small game world, and your home is the page. You walk to things and use them." |
| 4 | 0:40–1:10 | **[PARTIAL]** `perception/starlight.ts`, `NightWindow.tsx` | Open **Night window** from the Home tray. Press **Paint with your hands**; the camera panel shows "Camera on". Point to draw starlight, make a fist to gather light, open the hand to launch a firework. Show the Stop button. | "The camera is off until you turn it on, and nothing is recorded. With your hand you draw starlight, close your fist to gather it, and open it to let off a firework." |
| 5a | (would replace 5b) | **[NOT YET BUILT]** | A firework or starlight piece you made, kept as an object and placed on the shelf or wall. There is no code that saves a starlight or firework piece (`KEEP_KINDS` in `core/schema.ts` has only `firefly`). **Do not film.** | *(skip)* |
| 5b | 1:10–1:35 | **[PARTIAL]** substitute for 5a: `SkyHill.tsx`, `core/keeps.ts`, `room3d/jarlamp.ts` | Walk to the star hill. Catch three fireflies into the jar (hand or mouse). Return home, open the Decorate tray's furniture, place the **jar lamp**; its light fills the corner. | "What you catch, you keep. Three fireflies make a lamp for your home. The count stays private on your device." |
| 6 | 1:35–2:00 | **[PARTIAL]** `NightWindow.tsx` ("Keep this wish"), `design.ts` (`memories`) | Tap the computer; the owner walks to the desk chair and sits; the desktop opens. Open **Website atelier**, add a **Memory collection** and the Diary, change the background, show the phone preview. Voiceover must say "an entry", not "your firework". Missing: adding the firework piece itself. | "Your keepsakes and entries go onto your own website. You build it with a real editor: order, size, colour, badges and a guestbook." |
| 7 | 2:00–2:18 | **[READY]** `server/index.ts`, `src/editor/publish.ts` | Press **Publish** (from **My website**). Open the address on a second browser window at phone width. Only the public entries show. Make one entry private, republish, reload: it is gone. | "Publishing is a choice you make each time. Anything private never leaves your device." |
| 8 | 2:18–2:35 | **[READY]** `core/exportZip.ts`, `tests/export-independence.test.ts` | **Move my home** then **Download website ZIP**. Unzip it and serve the folder with a bare static server (`scripts/static-server.mjs`), with the network off: the site and its 3D door still work. Opening `index.html` straight from disk (`file://`) has not been checked, so do not film that. | "And it is yours to take. This ZIP is a plain static website. It opens offline and runs on any host, with or without us." |
| 9 | 2:35–2:45 | **[PARTIAL]** `server/presence.ts`, `PlaceScreen.tsx` | Open the plaza in two browser windows side by side: each shows the other's "Guest" avatar; one waves. Caption: "Two windows on one computer". | "Outside, other people can be in the same place, anonymously. You can leave whenever you like." |
| 10 | 2:45–2:55 | **[READY]** | `.kiro/` tree on screen (steering, specs, hooks), then the title card: "Little Internet. A little corner of the internet. Yours to keep." | "Built with Kiro: specs, steering and property tests. Little Internet." |

Total with shot 5b used in place of 5a: 2:55.

## Notes on specific shots

- **Shot 4:** the keyboard path (hold Space, release) and the mouse work without a camera and are the fallback.
- **Shot 5b:** the status of "collect and place" is the weakest part of the loop. It is a different object from the one in
  step 2, so the voiceover must not say the firework became a lamp.
- **Shot 6:** `Keep this wish` (in the Night window after a birthday wish) saves the wish text as a private entry. It is
  not the starlight picture. If you show it, say "wish".
- **Shot 9:** presence was checked with two headless browsers and a protocol script on one machine (`docs/v8/evidence/presence-proof.txt`).
  It has not run over a real network or between two devices. The "two windows" caption keeps that honest.
- **Shot 10:** show `.kiro/` only. Do not display `docs/kiro-log.md` as proof of how the agent worked; see
  `docs/v8/KNOWN_ISSUES.md` for what it does and does not prove.

## What to change when more is built

| If this gets built | Change |
|---|---|
| A firework or starlight piece can be kept as an object | Use shot 5a instead of 5b and let the voiceover in shot 6 say "your firework" |
| A real-camera rehearsal passes | Remove "mouse or hands" hedging in shot 4 and retag it **[READY]** |
| A deployed preview exists | Record shots 7 and 9 from it, and put the address on the title card |
| A real-phone run exists | Record shot 7 on the phone itself |
