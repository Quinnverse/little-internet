# Impact pitch — the "quiet corner" argument

Judges ask, for Impact: *does this solve a real problem for a real audience, based
on what is demonstrated? Would someone actually use it?* This document gives an
honest pitch. It separates **the claim** from **what is actually demonstrated**
so the video does not overclaim.

## The one-sentence problem

> Most of what ordinary people write online is written for an audience of
> performers: feeds reward the polished post, not the private note. A quiet,
> personal record — the thing a diary is for — has nowhere to live that is both
> private by default and genuinely owned.

Note: this is a product thesis, not a measured market statistic. Do not invent
numbers ("X% of people…") in the video. State it as an observation and then
**show** the product addressing it.

## Who it is for

- Someone who wants to record life (notes, photos, voice, outfit log, small
  thoughts) without maintaining a public persona.
- Someone who wants to share *selected* things with visitors, on their own terms,
  without an account or a follower graph.
- Someone who worries that platform accounts/services disappear and take their
  memories with them.

This is deliberately narrower than "everyone". A credible niche beats a vague
"for everybody" in the Impact score.

## How the product addresses it (all demoable)

| Problem | Product behaviour | Where it is proven |
|---|---|---|
| Recording feels like performing | New entries are **Private** by default; no likes, no feed, no follower count | E2E "new entry defaults to private"; diary screenshot |
| Sharing should be a choice | Per-entry "Open to visitors"; only public items enter the published artifact | publish PBT + E2E "visitor does not see private entry" |
| Ownership should survive the platform | One-click export ZIP, re-import to keep editing, publish artifact == export artifact | PBT + publish test + export→re-host demo |
| A personal space should feel lived-in | Room skin + ghost that greets visitors and remembers the owner's notes locally | ghost E2E, screenshots |
| Time capsule / memory | Voice recordings are real files, included in export with correct MIME | E2E "public message plays on independent host" |

## What is demonstrated vs what is claimed (be honest on stage)

**Demonstrated in the app + tests (safe to say in the video):**
- Private-by-default and the public switch actually change the generated output.
- Publishing produces a live URL; unpublishing makes the origin return 410.
- Export produces a standalone site; the ghost, entries and audio work on a
  second static host; re-import restores editability.

**Claimed but not yet measured (say as motivation, not as data):**
- That people *want* a private-first corner ("we believe…", "the problem we set
  out to address…"). Do not say "users love X" — no user study has run.
- Any retention or daily-use claim. Friends-only and pet-care loops were
  deliberately cut, so there is no engagement mechanic to demonstrate.

## The one gap that costs Impact, and how to close it

The current build has **no real user evidence** — `docs/user-testing/results-template.md`
is intentionally empty and the device checklist is NOT TESTED. Judges notice
"would someone actually use this?" is unanswered.

Cheapest honest fix (can be done before the deadline, ~1 hour):
1. Run the 5-minute task script in `docs/user-testing/task-script.md` with **3–5
   real people** (no invented participants).
2. Record only: task completion, where they got stuck, whether they understood
   private vs public, and one verbatim quote about what they liked.
3. Fill `docs/user-testing/results-template.md` with those real results. If no
   sessions happen, leave it as NOT TESTED — a blank honest template is better
   than fabricated "users loved it" data, which is a disqualification risk.

In the pitch, one real line ("three of four testers understood the private
boundary on first try") is worth more than a paragraph of adjectives — but only
if it actually happened.

## Suggested 25-second pitch (Impact)

> "We started from an observation: the things people most want to write down are
> usually the things they least want to perform. Feed-shaped apps are built for
> the polished post, not the private note. Little Internet is a small home for
> that kind of writing on your phone — private by default, with a door you open
> only for what you choose to share. And because it exports the whole place as
> plain static files, it stays yours even if our platform disappears. Here is a
> note that never left this phone, and here is the one I chose to publish — you
> can see the difference in the address bar."

Then **show** the private entry failing to appear in the visitor view. That
single shot is the Impact argument; narration alone is not.

## What NOT to say

- "Users are happier / more engaged" — no measurement.
- "It has a vibrant community" — there is no community; the webring links are
  configured, not a live user base. If seeded demo sites are used, label them
  as examples in the submission.
- "It brings someone back from the dead" — the project saves a person's own
  recorded words; it does not simulate a person. Keep that boundary.
