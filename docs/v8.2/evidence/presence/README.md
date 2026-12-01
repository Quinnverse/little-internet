# Two people in the garden, for real

Date: 2026-12-01. Built app served by `server/index.ts` (port 8787), two separate browser contexts, headless Chromium.

## What was checked

- Alice and Bobby each arrived, picked a name, opened the map and walked through the arch into **Lantern garden**.
- The map already counted Bobby before he entered ("1 here"); once inside, both screens read **"2 here"**, and Alice's
  view shows Bobby's doll standing by the pond while her own stands on the stepping stones.
- No mock: this is `core/presence.ts` + `editor/presenceClient.ts` over a WebSocket, capacity 24, positions and
  animations only.

Still: `01-two-people-in-the-garden.png`.

## How the film gets "many people online" honestly

1. Run the real server: `npm run build && APP_DIR=dist PORT=8787 node server/index.ts`.
2. Open three or four windows (and a phone on the LAN) at `http://<host>:8787/`, each with its own name, all walking into
   the same public place.
3. Record one of them. Everything the camera sees is another client's real position — not a scripted extra.

If a shot ever has to be recorded on a build without the server, presence is simply absent, so the whole film is recorded
against the server build.
