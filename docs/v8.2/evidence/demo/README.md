# One take, end to end

Date: 2026-12-01, headless Chromium (SwiftShader), 1280×720, **production build** (`vite build` + `vite preview`, port 4173).
Recording: `.shots/video5/*.webm`, one browser session, no reload (`framenavigated` fired once).

## The take

| # | What happens | Where in the film |
|---|---|---|
| 1 | Dusk, a house on a hill, a name field. "Qiyun", then the door. | 0:00 |
| 2 | The room arrives whole — walls, desk, window, bed, Boo in front of you. "Welcome home." | 0:12 |
| 3 | The window ring lights the room; the tour moves to the desk. | 0:28 |
| 4 | The map, then **Star hill** at night. | 0:40 |
| 5 | One stroke across the sky. "Keep this sky." | 0:50 |
| 6 | *Kept in your private album.* | 1:05 |
| 7 | **Bag → Journal**: the entry, then **Open to visitors → Save**: *"Saved. Visitors can see this entry."* | 1:20 |
| 8 | **Bag → Photo album**: the picture pinned on the board, **Hang in the room**. | 1:45 |
| 9 | Back in the room: it is on the corkboard above the desk, in a white frame. | 2:05 |
| 10 | **Computer → My Website**: the Diary block holds *The sky from the hill*, 2026-12-01, with the picture. | 2:20 |

Stills: `01-arrival` … `08-on-the-site`. The video is not in git (20 MB); the stills are.

## What this take changed

- **A kept picture is now a picture, not a screenshot of a place.** `snapshotCanvas` takes a `crop`; the hill keeps
  x 0.04–0.96, y 0.02–0.70, so the album, the wall and the website show the sky you drew on instead of a dark wide
  photograph with a stripe of pink in the middle.
- **"Hang in the room" hangs on a wall.** `setPostObject` now prefers a free `wall-*` slot for photos before falling back
  to desk/shelf, so a room whose wall spots are taken no longer puts the picture flat on the desk and calls it hung.
- **Leaving the room no longer restarts the welcome.** The tour remembers its index (`boo-at:<slug>`), so coming back
  from the map or the hill resumes at the desk instead of teaching "you're home" a second time.

## Still wrong, seen in this take

- **The wide shot does not show the picture.** In the desk close-up the frame is on the board; in the dollhouse overview
  the board is empty. Something hides wall objects at that camera distance — worth fixing before submission, because
  the overview is the shot the film opens on.
- The drawing on the wall is still a texture of the sky, not the stroke itself; at A6 size the title is unreadable.
- The thumbnail in the site's Diary is better than the black block it used to be, but it is still a photograph of night.
