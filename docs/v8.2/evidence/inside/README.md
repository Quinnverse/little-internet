# Standing in the room, not looking at a model of it

Date: 2026-12-01, production build, headless Chromium (SwiftShader). 1280×720 and 390×844.

## What changed

The room camera used to pull back until the whole box fitted: `baseRadius` 7.2 (desktop) / 8.8–10.6 (phone), `basePol`
0.74 on a phone — a floor-plan angle from above and outside. That is why it read as a paper room: you could see the
outer walls, the cut-away roof, and the whole thing sat on a table like a doll's house.

Now the camera stands inside: radius 3.35 / 3.55, `pol` 1.24–1.28 (about eye height), target at 1.24–1.28 m, and the
room box clamp applies in **every** mode — the camera can no longer step outside the walls to get a wide shot.

Double-tapping the floor now teleports: the doll is placed at that cell with a ring pulse, instead of walking there
tap by tap. A single tap still walks, with the existing BFS around furniture.

Stills: `01-inside-wide.png`, `02-inside-phone.png`.

## What this exposed

- On a phone the new framing is convincing — desk, photo line, window, and the whole doll in frame.
- On a wide screen the foot of the bed takes the bottom third and the doll sits behind the tour card. The camera is
  inside now, but the *composition* still needs the eye-height target and the spawn point tuned per room.
- Furniture that stands between the camera and the doll fades (the occluder list already covers decor and big
  furniture); the bed does not, because the doll is standing on it rather than behind it.

## Not done yet, in the user's order

Website warmth + a guided decorating walkthrough; planting and a pet that needs you; tea, chess, piano, fishing instead
of only the meditation drum; a shared temple; gesture payoff with instant feedback (the 12-cell picker is not in the
shipped UI — needs the user's reference media to rebuild it as they described); the right-wall objects explained on
hover.
