# The film, shot by shot

2 min 17 s, 1280×720, 25 fps. Recorded in a real browser from the production build
(`PORT=4662 DATA_DIR=data-film APP_DIR=dist`), against an empty data directory, so every
publish and every export in the film is created on camera. No screen in it is a mock.

| time | on screen | narration |
|---|---|---|
| 0:01 | title | A small internet, for one person at a time. |
| 0:08 | title | You arrive at a door. It opens into a room you can arrange. |
| 0:13 | door | A lamp, a CRT, and a window onto the hill. |
| 0:17 | home | The room remembers everything you put in it. |
| 0:25 | star hill | Outside, at night, you draw with your hand. |
| 0:28 | star hill | Light gathers, and leaves a ribbon in the air. |
| 0:33 | firework | A fist opens into a firework. |
| 0:37 | kept | What you made is a keepsake. Hang it on the wall. |
| 0:42 | home again | It is still there after a reload. It is yours. |
| 0:49 | journal | Every evening is written down here, in your own words. |
| 0:55 | public | One entry stays private. That is a choice, not a setting. |
| 1:03 | site preview | The website is built in the same room. |
| 1:16 | atelier | Change the style, move a block, and it follows. |
| 1:19 | phone | It holds up on a phone. |
| 1:25 | published | Publish, and the page has an address. |
| 1:28 | public url | This is what a visitor types. |
| 1:33 | visitor site | Same page, from the outside. |
| 1:46 | move sheet | And then it leaves the platform entirely: a zip. |
| 1:52 | offline open | Opened from a folder, with no server anywhere. |
| 2:04 | kiro | The repository it was specified in. |
| 2:17 | end card | Little Internet. You own the house, the page, and the file. |

## Beats without a line

- `look around` (0:24) — the camera drifts across the room; no narration, the room is the point.
- `hung` (0:39) — the keepsake is pinned above the desk.
- `reloaded` (0:44) — the page is reloaded and the room comes back with the keepsake still there.
- `scrolled` (1:12) — the published homepage scrolled by hand: photographs, diary, guestbook.
- `exported` (1:49) — the ZIP finished downloading; the folder is unzipped on camera.
- `offline site` (1:58) — the exported home opened from `file://`, server not running.

## Audio

- Narration: macOS `say` (Samantha, 168 wpm), one clip per line, placed on the beat times from
  `timeline.json`, mixed with `amix` and limited to −1 dBFS.
- Captions: `Little-Internet-Film-v3.srt`, 21 cues, same text and timings.
