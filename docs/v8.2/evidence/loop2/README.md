# One picture through the loop, second half

Date: 2026-12-01, headless Chromium (SwiftShader), 1440×900, fresh home "Qiyun". Sandbox only.

## What was walked, in one session, in this order

1. Front door → Move in → the welcome → skip ("I'll look around").
2. World map (via the guide's own `li-guide-go` event) → **Star hill**.
3. Drag a stroke across the sky → the "Keep this sky" button appears → click → *"Kept in your private album"*
   (`01-kept-on-the-hill.png`).
4. Home (same event) → **Bag** → **Photo album**: the entry is there, dated 2026-12-01, titled *The sky from the hill*,
   1/1 (`02-album-has-it.png`).
5. **Pin this photo** → it appears on the cork board with Size / Angle / Use tape / layer / Unpin controls
   (`03-pinned-to-the-board.png`).

So the middle of the loop is real: a thing made on the hill survives the trip home, is private, and can be put on a wall.

## What was added

`src/editor/ui/MemoryWall.tsx` — when the selected pin came from an entry, a **Hang in the room** button now sits next to
Unpin. It calls `setPostObject(postId, 'photo', …)`, which is the same command the growth sheet already uses, so the
picture becomes a real object on a wall slot instead of only existing on the cork board.

## What is verified, and what is not

| Step | Status |
|---|---|
| keep on the hill → private album | **walked**, screenshots |
| album → cork board | **walked**, screenshot |
| board → "Hang in the room" → a frame on the 3D wall | **command covered by `tests/photo-hangs-in-room.test.ts` (4 tests: wall slot, second photo takes another slot, unpin cleans up, unknown entry refused). The button click itself did not land in two headless runs** — `Pin this photo` silently did nothing in one of them, so there was no selection to hang. Not claimed as walked. |
| the room, the diary entry, the website and the export all showing the same picture | **not walked** |
| publish / independent visit / export open | **not walked** |

The flaky `Pin this photo` click is itself worth a look before the video: a button that works once and not the next time
will cost a take.
