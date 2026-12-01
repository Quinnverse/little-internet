# The same picture, now on the website

Date: 2026-12-01, headless Chromium (SwiftShader), 1440×900, same session as `loop2`. Sandbox only.

## Walked

1. Hill → draw → **Keep this sky** → private album (as in `loop2`).
2. Home → **Bag** → **Journal**: the Life Archive lists *Photo 1*, December 2026, "The sky from the hill".
3. Click the entry → the entry sheet opens on **Edit entry · Photo**.
4. **Open to visitors** → **Save** → toast *"Saved. Visitors can see this entry."*
5. Home → **Computer** → **My Website**: the visitor page now has, in its Diary block, *The sky from the hill*,
   2026-12-01, with the drawn sky as a thumbnail — and a small "Something new: The sky from the hill" note.

So the chain now reads: made on the hill → kept privately → hung in the room → published on the personal site.
`01-saved-public.png`, `02-on-the-website.png`.

## Two things this exposed

- **The thumbnail is nearly black.** The kept picture is a screenshot of the hill at night; at 3 cm it reads as a dark
  rectangle with a pink smear. On the site it should be the drawn sky, not the night photograph — the same complaint as
  `loop/README.md` (what is kept is a picture of the sky, not the drawn object). Fixing that is the real "same artifact"
  work; the plumbing now exists end to end.
- **The site preview lives in an iframe.** Reading `document.body.innerText` reports nothing about the site; the first
  probe said "HAS SKY: false" while the screenshot clearly shows it. Any automated check of the published site has to
  read the frame, not the page — noted here so the next script does not chase a ghost.
