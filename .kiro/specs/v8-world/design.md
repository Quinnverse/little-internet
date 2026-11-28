# Design: V8 world

- **World as data** (`src/world/places.ts`): place ids, portals, obstacles, seats, `resolveMove`. Nothing in it draws.
- **Outdoor renderer** (`src/room3d/outdoor.ts`): built in code, no downloads, loaded as its own chunk so the home's first
  screen is unchanged.
- **Presence** (`server/presence.ts`, `src/core/presence.ts`, `src/editor/presenceClient.ts`): native WebSocket (`ws`) on
  `/presence`, in-memory rooms, 24 per place, 10 Hz state, token bucket, 1 KB frames. Chosen over Socket.IO and Colyseus for the
  lowest complexity that meets the loop. Same-id reconnect hands the seat over (rename, dropped connection).
- **Hands**: `Starlight` and `FireflyGame` are pure controllers (hands in, events out) over one shared tracker (`pool.ts`,
  kept 60 s after the last user stops).
- **Keeps** (`src/core/keeps.ts`, `privateHome.keeps`): one list, capped at 300, oldest dropped.
- **Deploy** (`deploy/`): own compose project `li-v8`, volume `li-v8-data`, port 18091 on 127.0.0.1, nginx vhost with a
  WebSocket upgrade on `/presence`.

Trade-offs taken: in-memory rooms mean a server restart empties the places (acceptable for presence, wrong for anything that
must last); clock-derived breathing prompts are shared without being measured from anyone.
