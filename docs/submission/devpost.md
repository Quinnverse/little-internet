> **Historical pack (v8.2).** The current Kiroween submission is documented in
> [`docs/final-cut/`](../final-cut/README.md). This folder is kept for provenance; the film path and test counts in it
> are older than the deployed final cut.

# Little Internet: the internet used to be a place we called home

**Kiroween / Resurrection — submission copy**

| | |
|---|---|
| Live app (judges) | https://preview-little.quinnverse.tech |
| The home the film publishes | https://preview-little.quinnverse.tech/@rowan/ |
| A second published home | https://preview-little.quinnverse.tech/@my-the-book-nook-0a397fd4/ |
| Film (2 min 52 s) | `docs/v8.2/final-film/v3/Little-Internet-Film-v3.mp4` |
| Source | this repository, branch `v8.2/final-experience` |
| Run it yourself | `npm ci && npm run build && PORT=8787 DATA_DIR=data APP_DIR=dist node server/index.ts` → http://localhost:8787 |

---

## Inspiration

GeoCities is gone, and with it the idea that a person could own a *place* on the web: a homepage
with a guestbook, a webring, a photograph of your desk, a diary nobody indexed. What replaced it is
a profile — rented, ranked, and identical for everyone.

I wanted to rebuild the thing that was lost, not the look of it. So Little Internet is a room you
can walk into, and the room is the editor for a website you actually own: one file you can download
and open on a laptop with the wifi off.

## What it does

**A room.** You arrive at a door, and it opens into a small cabin at night: a CRT, a desk lamp, a
window onto a hill, a bookshelf, a bed. Everything you make ends up on these walls.

**A sky you draw in.** Outside, at night, your hand is the brush. The camera tracks your hand
(MediaPipe, on-device, nothing uploaded); the index finger lays a ribbon of light across the sky, a
closed fist gathers light and then opens into a firework, two hands make a heart. What you draw
becomes a keepsake, and a keepsake can be hung in the room. It is still there after a reload.

**A journal with a private side.** The Life Archive is a notebook, not a table: serif titles,
hairlines, a month rule, a stamped "private". A private entry stays on your machine — the public
site, the public API and the exported ZIP are all built from a *public projection* that never
contains it.

**A website, in five looks.** The Web Atelier edits the same project the room does: blocks, colours,
fonts, pages, a phone preview. The `keepsake` look is the one in the film — warm paper, one accent,
photographs with white borders, a hero that names the owner.

**A page that leaves.** `Move my home → Download website ZIP` gives you a folder with
`index.html`, `style.css`, `site.js`, `room.js`, `site.json`, `feed.xml`, every post and every photo.
It is generated for `file://`: open `index.html` from your Downloads folder, with no server running,
and the site — including the little house and the guestbook — works.

**Other people.** Published homes are real addresses (`/@your-name/`), with a webring, a
neighbourhood walk and a guestbook where the owner approves every note.

## How it was built

- **Preact + TypeScript + Three.js.** The site generator is pure functions that return strings,
  which is why the export is genuinely static.
- **MediaPipe hand landmarker**, served from the app's own `/vision` folder and run in a worker. The
  camera frames never leave the browser.
- **One Node process** (`server/index.ts`): static files, `/api`, `/@slug/` published sites, and a
  WebSocket presence channel. Storage is a single SQLite file via the built-in `node:sqlite`.
- **A strict CSP on every exported page** (`default-src 'none'`), so "self-contained" is enforced by
  the browser rather than promised by me.

## The Kiro part

The repository is spec-first. `.kiro/specs/` holds twelve feature specs — `site-core`, `room3d`,
`web-atelier`, `boo-interaction`, `multimodal-perception`, `final-polish` and others — each with
`requirements.md`, `design.md` and `tasks.md`, and `.kiro/hooks/` runs the type checker before an
agent is allowed to stop. This final round added `final-polish`: requirements written before the
changes, tasks ticked as each change landed. The film shows those files as they are on disk — the
panel is read out of the repository at record time, not drawn.

## Challenges

**A ribbon, not a pencil line.** The first starlight was a trail of additive quads that read as a
dotted line. A gaussian falloff narrow enough to look like a filament is one pixel wide. The fix was
to rebuild the stroke as a strip with three power curves in the fragment shader (`pow(e,12)` core,
`pow(e,2.4)` body, `pow(e,1.15)` halo), width driven by hand speed, and a stroke that breaks when the
hand pauses so two drawings never join.

**An export that actually runs offline.** The ZIP was complete and still broken: the exported page's
CSP said `connect-src 'self'`, which does not include `blob:` on `file://`, so the house and the
guestbook silently failed. One keyword — `blob:` — is the difference between "there is a zip" and
"the zip works".

**A firework that did not erase the night.** The burst's flash lifted the sky, bleached the ridges
and washed out the frame at the moment the film needed it. Sky lift, ridge tint, burst light and
bloom are now separate numbers, tuned so the night stays night.

**Making privacy structural.** Private content is removed by one projection function that the site
generator, the publish API and the exporter all share — not by remembering to filter at each call
site. Property tests (`web-privacy.pbt`, `export-independence`, `portability.pbt`) generate random
projects and assert that no private text reaches an export, a public site or a published copy.

## What is verified, and what is not

Verified on the live URL: HTTPS; the WebSocket presence handshake (`welcome` in room `hill`); the
on-device model files served from the app (`face_landmarker.task`, `hand_landmarker.task`, 200); a
real publish (the Book Nook above); the published page loading for an anonymous visitor; the private
entry "A letter I am not sending" absent from the public `site.json` and the published HTML; and the
data still served after the container was restarted.

Not verified, and not faked:

- **Real hand footage.** The camera entry ships (`Paint with your hands`), but no film of a human
  hand tracking against the screen is included — the machine that built this had no one in front of
  it. The gesture beats in the film are the app's real input path driven by the same events a hand
  produces, and they are labelled as such, never presented as camera footage.
- **A phone camera.** The layout is checked at phone width; the rear camera on a real handset was not
  tested.
- **Access from outside mainland China.** Not tested from a non-mainland network.
- **One box, one certificate.** The app runs on a single Tencent Cloud host behind nginx with a
  Let's Encrypt certificate for `preview-little.quinnverse.tech`. There is no second region and no
  failover; if that host goes down the site goes down with it.

## What's next

A permanent home for the deployed app; a second and third homepage look to match `keepsake`; and a
"print my whole internet" export that bundles the room, the journal and the site as one folder you
could hand to someone on a USB stick.
