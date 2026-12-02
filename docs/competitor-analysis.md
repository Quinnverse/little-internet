# Competitor analysis — honest comparison

Purpose: answer the judge's likely question "isn't this just Neocities / Carrd,
plus a Tamagotchi?" with verifiable facts, not adjectives. Sources are the
products' own public pages, checked 2026-11-23. This document deliberately lists
where competitors are **better** — a one-sided table is not credible.

## What the competitors actually are (from their own pages)

- **Neocities** — "Create your own free website… a social network of 1,849,300
  web sites… bringing back the lost individual creativity of the web." In-browser
  HTML editor, file upload/CLI, custom domains, RSS feeds, tags as a web-ring-like
  discovery mechanism, its own CDN, open-source server. Hosts your site on
  `*.neocities.org`. (<https://neocities.org/>)
- **Carrd** — "Simple, free, fully responsive **one-page** sites for pretty much
  anything" — profiles, landing pages, portfolios. Templates; free tier up to 3
  sites, Pro ($19/yr) adds custom domains, **Download Sites** (HTML/CSS/JS/images),
  password protection, forms, embeds, analytics. (<https://carrd.co/>,
  <https://carrd.co/docs/pro/features>)
- **Tumblr / Instagram /朋友圈-style feeds** — publishing platforms; content
  lives on the platform, public-by-default social graph, metrics and social
  pressure. (General product category, no single source needed.)

## Feature comparison

| Capability | Little Internet | Neocities | Carrd | Social feed |
|---|---|---|---|---|
| Resurrection narrative (dead web culture) | explicit: GeoCities-era homepage | explicit: "bring back lost creativity" | implicit (not its pitch) | no |
| Build on a **phone** without HTML | core design | needs HTML editor / file upload | template editor, mobile-limited but possible | yes (app) |
| **Private by default** diary/notes, stays local | yes — core invariant, tested | no — it is a public host | no | no (public-ish) |
| Explicit per-item public switch | yes | n/a (whole site public) | whole-site password (Pro) | per-post, but public-first |
| **One-click export of whole site** to any static host | yes, public-only ZIP, same renderer as publish | files downloadable, but assembled by hand; no single portable bundle | Pro only "Download Sites" | no |
| Re-import exported site and keep editing | yes | not a product flow | no | no |
| Visitor ghost as content guide + local owner memory | yes | no | no | no |
| Voice time capsule (real recordings in export) | yes | only if you upload files yourself | no | limited |
| RSS + webring (prev/next/random) | yes | RSS yes, tags for discovery | no | no |
| Online publish URL | yes `/@username` | yes `*.neocities.org` | yes (or custom domain on Pro) | yes |
| Custom domain | no (roadmap) | yes | Pro | n/a |
| Free | yes | yes | 3 sites free | yes |

## Where competitors are genuinely stronger (do not hide this)

- Neocities has a **real community**, 1.8M sites, CDN, custom domains, and a
  mature discovery system. Little Internet has none of that; webring "random"
  works only against configured links, and our demo has no live users.
- Carrd is far better at polished one-page profiles/landing pages, forms, and
  custom domains. We do not compete on that.
- Both have brand recognition and years of trust; Little Internet is a 3-week
  hackathon project.

## The defensible difference (what the pitch must actually claim)

The difference is **not** "a website builder with a pet". It is this combination,
each part verifiable in the demo:

1. **Private-first**: the place you keep things is the same place you can open a
   door on. Nothing private leaves the device unless explicitly published.
   (Competitors are public hosts or public-first feeds.)
2. **Portable by construction**: one renderer produces the preview, the online
   site and the export ZIP; tests assert the artifact is byte-identical. Export
   → host elsewhere → ghost, diary and recordings still work. (Neocities/Carrd
   require manual file handling or a paid "download" feature; neither has a
   re-import-to-edit flow.)
3. **Living but bounded**: the ghost is a visitor guide and an on-device memory
   companion, not a pet with hunger/death mechanics. It comes along in the export.

A judge might still say "that is a nice combination, not a new technology".
That is a fair critique. The honest positioning is **product-level innovation**
(a new, verifiable way to own a private-then-public corner), not a claim of a
novel algorithm. Do not overclaim in the video.

## How this affects the Innovation score (realistic expectation)

- Including this comparison prevents the "just Neocities+Carrd" dismissal —
  worth roughly **+0.5 to +1** of headroom, not 2 points.
- The bigger Innovation gain comes from the **demo proving portability with the
  ghost still alive on a second host**, and from showing the privacy boundary
  live. A comparison table alone cannot do that.
- If time is short, prioritise the demo shot of "export → re-host → ghost works"
  over polishing this document.

## Sources

- <https://neocities.org/> (positioning, features, site count)
- <https://carrd.co/> and <https://carrd.co/docs/pro/features> (one-page focus,
  free/Pro split, Download Sites, password protection)
- Product-category characterisation of social feeds is general knowledge, not a
  claim about a specific named service; no user data or benchmarks are invented.
