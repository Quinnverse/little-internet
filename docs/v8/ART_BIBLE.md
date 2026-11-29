# Art bible (what is built, and what is not)

This describes the look the code produces today and the rules that keep new things consistent with it. It is not a vision
document. Where something is a gap, it says so. Every value below is in the source, in the file named next to it.

## What we are going for

A small, warm, slightly nocturnal place you can leave on in the background. Soft low-poly shapes, a handful of colours per
scene, light that does most of the work, and nothing that looks like an office tool. The references the owner supplied
(Heartopia, The Sims 4, Animal Crossing, Sky) set the **mood and the amount of life per screen**, not the shapes: we do not
copy their art, and we cannot reach their level of finish with generated geometry.

**Authored assets are now in.** The people are KayKit Adventurers (CC0), cleaned and cut down by `scripts/assets/build-people.mjs`.
KayKit's furniture and Halloween packs are CC0 and look right beside them (checked in a render), so they are the intended source
for the rest of the furniture and the Halloween theme. A single maker per category is deliberate: mixing makers is what makes a
scene look pasted together. Poly Haven and ambientCG models are photoscans and do not match this look.

**What is still generated.** Everything outdoors is built from primitives and a procedural canvas texture (no image, model or font
files), so it reads as stylised low-poly. A step up in finish needs authored, licensed models and textures (trees, props,
buildings, a character with real faces and clothes) or an artist. That is not something this environment can produce, and it
is the main reason the world will not match the references yet.

## Proportions and camera

- 1 unit is about 1 m. People are fitted to a measured height (`fitScale` on the posed skin): 1.25 outdoors, 0.95 indoors where
  an armchair is about 0.95. (The old capsule figure was about 1.2.) Arches are 3.1 to the top of the post, lamp posts 2.2 to 2.6, benches 0.5 to the seat
  (`room3d/outdoor.ts`). So the figure is about a third of an arch's height. That is deliberate-looking in the screenshots (a
  small person in a big, quiet place) but it was not a decision anyone made; if the world should feel more intimate, either
  the avatar grows or the arches, lamps and trees shrink.
- Outdoors the camera follows from behind at a pitch of about 0.66 rad, 8 to 24 units away, and **fades any tree between it
  and the player** (`fadeBlockingTrees`). On a narrow screen the field of view widens from 42 to 50 degrees.
- Indoors the room is a 6 x 6 floor seen from the front corner. New furniture is placed by height so it is not hidden
  behind something taller (`bestFreeCell` in `core/room.ts`).

## Colour

Outdoor palette (`PALETTE` and `SKY` in `room3d/outdoor.ts`):

| Role | Day | Night |
| --- | --- | --- |
| Grass (horizon gradient, multiplied by a grain texture) | `#7fae6a` to `#5f8f55` | `#4f7a52` to `#3c6244` |
| Path stones | `#d9c3a0` | `#a89a88` (warm grey; it was a blue-violet that clashed with everything) |
| Leaves | `#5f9a5a` `#78b068` `#4f8650` | `#3d6e56` `#478062` `#356350` |
| Water | `#6fb7c9` | `#1d3a52` |
| Lantern light | `#ffb866` | `#ffb866` |

Rules that came from looking at screenshots, not from taste:

1. **Night is not blue.** The first night light was a saturated blue (`#6a78c8`) and tinted every neutral surface violet.
   Night ambient is now a soft blue-grey (`#8a96c0` over a warm `#2e2a2a` ground) and the moon `#c8d0f0`.
2. **Greys are warm.** Rocks and stones are brownish grey, with a little moss green. Never blue grey.
3. **Warm light, cool shadow.** Lamps and lanterns are `#ffb866` to `#ffe08a`; ambient is cool. That contrast is the mood.
4. **No white emissive.** Flowers once glowed white at night so they were visible, which turned every colour white. Night
   colours are lifted a little in lightness instead.
5. Do not let a texture and a vertex colour multiply into mud: the grass texture is kept close to white
   (`room3d/scenery.ts`, `grassTexture`) and the ground's own colour decides the hue.

## Shapes and materials

Flat-shaded low-poly, no outlines. Rounded things (bushes, canopies) are icosahedra with detail 1; trunks are 7 to 8 sided
cylinders; stones are dodecahedra squashed in height. Materials are `MeshStandardMaterial` with roughness near 1; only lights,
water and glows are brighter than their colour.

## Plants and ground (scenery.ts)

Several kinds, in drifts, never an even sprinkle: bushes (some flowering), flower drifts on stems in per-place palettes,
rocks, pines and birches in a belt near the edge, grass tufts. Tufts and flowers lean in one shared wind uniform. Plants are
kept off paths, arches, seats, the spawn point and big fixtures (`scatterOk`). Trees register with the camera fade.

## Per place

| Place | Landmarks (built) | What is still missing |
| --- | --- | --- |
| Yard | the house (Blender kit), lamps, bushes, flowers, tree belt | seasons, a garden bed to plant in |
| Plaza | fountain, benches, eight lamp posts, two market stalls (empty, no goods, no signs), a notice board with blank paper | real content on the board and stalls (community posts); buildings around the edge |
| Garden | pond with lily pads and lotus, eight real lanterns, six stone lanterns (decoration), cushions, reeds, rocks | water reflections, wind in the reeds, different seat heights, an ambient bed beyond the synthesised one |
| Lawn | beat rings, four pads, a wooden deck, two lines of bunting, flower drifts | movement on the deck, anything to do on it, a sky of its own |
| Hill | night sky dome, ridgelines, fireflies, fireworks, a jar | ground detail, shooting stars, a wider range of weather |

## Sound

Everything is synthesised in the browser (`editor/ui/sfx.ts`): door, stamp, paper, lamp, chime, whoosh, boom, a soft tick for
the beat. No audio files. This keeps the build small and the licensing clean and also keeps it from sounding like more than a
sketch. Recorded ambience would be the single biggest immersion gain per effort.

## UI

Rounded dark glass over the scene for HUD and panels (`rgba(14,16,36,.72)` with a blur); warm cream chips for actions; one
orange for the primary action. Round icon buttons top-right. Hint text at the bottom. In places, the buttons that exist are the
ones that can be used where you stand (Sit and Light appear only next to a seat or a lantern). The home has a four-item dock.
**Gaps:** the home's panels (Decorate, settings, journal) are still the cream "sheet" style and read as software more than
as part of the world; a diegetic redesign of the main panels is not done.

## Rules for adding things

1. Put it in `scenery.ts` or the place's section of `outdoor.ts`; build it from primitives; give it a night material.
2. Check it on a desktop viewport and a 390 px phone viewport, at night and by day, with the avatar standing at the spawn
   point. Look at the picture. Do not rely on the tests for how it looks.
3. If it needs a label or a number, it must be true. Blank boards stay blank until there is real content.
4. No external fonts, images or models unless their licence is in `docs/LICENSES.md`.
