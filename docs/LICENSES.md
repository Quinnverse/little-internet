# Licences and asset provenance

Checked 2026-11-24 from `node_modules/*/package.json` (versions in `package-lock.json`). This is an engineering
check, not legal advice.

## Project
MIT (`LICENSE`, "Copyright (c) 2026 Quinnverse"). OSI-approved.

## Shipped in the app or in published sites (runtime)
| Package | Version | Licence |
|---|---|---|
| three | 0.187.0 | MIT |
| preact | 11.2.0 | MIT |
| zod | 4.6.7 | MIT |
| fflate | 0.8.3 | MIT |

## Development and test only (not shipped)
vite 8.3.8 (MIT), typescript 7.0.2 (Apache-2.0), vitest 5.1.1 (MIT), fast-check 4.11.0 (MIT),
playwright 1.65.1 (Apache-2.0), jsdom 31.0.1 (MIT), @gltf-transform/* and meshoptimizer (MIT, asset pipeline only).
Run `npm ls --all` for transitive packages; a full SBOM scan has **not** been run.

## Assets
| Asset | Source | Licence / status |
|---|---|---|
| 3D models in `assets/models/` (42 shipped, 59 reviewed in `assets/review/`) | Written by the project in Blender Python (`assets/blender/build_props.py`) | Original work, MIT with the repo |
| Pixel stickers (`src/core/pixels.ts`) | Drawn as character grids in code | Original, MIT |
| Demo photos, book covers, night skyline, badges (`src/demo/`) | Generated procedurally in code | Original, MIT |
| App icons (`public/`) | `scripts/make-icons.mjs` | Original, MIT |
| Demo text (diary entries, bios) | Written for this project; owners are fictional and labelled as demos | Original, MIT |
| Quoted line | One sentence from George Eliot's *Middlemarch* (1871, public domain) appears in a demo entry; book titles and authors are named only | public domain |
| Fonts | Only system font stacks; no web fonts are loaded | n/a |
| Hunyuan3D-2 bookcase | **Removed** from the repository (licence excludes EU, UK, South Korea). Still in git history; never used by the app | Do not reuse |
| `截图合集.pdf` in the repo root | Owner-provided screenshots of unknown provenance | **Removed** from the branch; provenance was never established. Still in earlier git history; not shipped |

## GeoCities and historical sites
The product is inspired by the culture of early personal homepages, webrings and 88×31 badges. No historical page,
image, GIF or text from GeoCities archives or other sites is copied or shipped.

The locally served MediaPipe Face Landmarker float16 v1 bundle is by Google (Apache-2.0). Its SHA-256 is
`64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`.
[Google model file](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) · [Task and model cards](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker).

## V6 room update

The CRT controls, vents and speaker grille and the grooved record player are authored in the project's Blender source and distributed under the repository MIT licence. House selection illustrations and browser-synthesised room tone come from this project's earlier experience-integration branch. Owner recordings, album art and photographs are local user media. The reference videos, commercial album covers and game art are not included in the build.

The small wood albedo in `src/room3d/textures/wood-table.jpg` is a resized derivative of Wood Table 001. Photography by Dimitrios Savva, processing by Rico Cilliers. The shipped file is embedded in the room renderer, including offline exports. [Source asset](https://polyhaven.com/a/wood_table_001) · [Poly Haven CC0 asset license](https://polyhaven.com/license).

## V8 additions (checked 2026-11-28 from `node_modules/*/package.json`)

| Item | Version | Licence |
|---|---|---|
| `ws` (WebSocket server, runtime on the server only) | 8.23.1 | MIT |
| `@mediapipe/tasks-vision` (hand and face tracking, loaded only when the owner turns the camera on) | 1.2.3 | Apache-2.0 |

Hand model `public/vision/hand_landmarker.task` (7,819,105 bytes, SHA-256
`fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`) is Google's MediaPipe Hand Landmarker bundle; its model
card lists Apache-2.0 (the card was not re-read this session). The outdoor places, the sky, the fireflies and the sounds are
built in code and synthesised in the browser: no new image, audio or model files were added for V8.

## V8 people (checked 2026-11-29 by reading the licence file in each repository)

| Asset | Source | Licence |
| --- | --- | --- |
| The five people in `public/people/` (body, head and limbs on a 41-bone skeleton) and the 21 shared animations in `animations.glb` | **KayKit : Adventurers Character Pack 1.0**, Kay Lousberg, https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 | **CC0 1.0** (the pack's `LICENSE.txt` says so in so many words; credit is requested but not required, and is given here: Kay Lousberg, www.kaylousberg.com) |

What was changed: the weapons, shields, tools, hats, helmets and capes were removed; the 76 animations were cut to the 21 the game
plays and renamed; geometry was quantised. The scripts that did it are `scripts/assets/build-people.mjs` and the inspection tools
beside it. The source pack is not in the repository; its path is given to the script.

## V8 furniture (checked 2026-11-29 by reading `LICENSE.txt` in the pack)

| Asset | Source | Licence |
| --- | --- | --- |
| `assets/models/kk_armchair_pillows.glb`, `kk_lamp_standing.glb`, `kk_chair_stool.glb`, `kk_cactus_medium_A.glb`, `kk_bed_single_A.glb`, `kk_couch_pillows.glb`: the armchair, floor lamp, stool, cactus, bed and couch | **KayKit : Furniture Bits 1.0**, Kay Lousberg, https://github.com/KayKit-Game-Assets/KayKit-Furniture-Bits-1.0 | **CC0 1.0** (the pack's `LICENSE.txt`; credit requested, not required, and given here: Kay Lousberg, www.kaylousberg.com) |

What was changed: each piece was exported on its own, re-centred on the middle of its floor, and quantised by
`scripts/assets/build-furniture.mjs`. Every model's source, licence, size and seat anchors are in `src/room3d/assets.ts`, and a
test fails if an entry has no source or licence. The Blender models they replace stay embedded as the fallback.

Considered and not used, with the reason: KayKit's Halloween Bits are CC0 too (licence file read) and are the likely next step for
the Halloween theme. Kenney and poly.pizza refused downloads from this environment (HTTP 403), so nothing from them was checked or
used. Poly Haven and ambientCG were reachable; their models are photoscans and would not match the stylised look.

## Film narration and music (added 2026-12-02)

| Asset | Source | Licence |
| --- | --- | --- |
| Narration voice | **Alba** (en_GB, medium), a Piper voice trained on the University of Edinburgh CSTR Alba corpus, via https://huggingface.co/rhasspy/piper-voices | **CC BY 4.0**. Attribution: "Alba voice, University of Edinburgh, CSTR (CC BY 4.0), synthesised with Piper." The narration in the film is **synthetic speech**, not a person. |
| Speech engine | Piper TTS (used offline at build time to render the audio files; not shipped in the app) | see the Piper project |
| Music bed | Generated in code by `scripts/final-cut/compose.mjs` | none needed |
