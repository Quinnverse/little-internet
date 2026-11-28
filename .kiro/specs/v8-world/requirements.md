# Requirements: V8 world (places, presence, play)

Status of each requirement is in `tasks.md`. A requirement is only marked done when it was exercised, and the evidence kind is
named (unit, protocol script, headless browser, real device). Nothing here is checked on a real phone yet.

1. **Places.** The owner can walk between home, yard, plaza, lantern garden, exercise lawn and star hill. Character, bag and
   collection survive the move. Every place is reachable from every other.
2. **Real presence.** Two independent clients in the same public place see each other, sync position and basic actions
   (wave, heart, cheer, lantern, firework), leave, reconnect, and the displayed count is the number of open connections.
   No invented players, counts or events.
3. **Privacy of presence.** The default public name is anonymous. Showing the home title is a per-device opt-in. Position and
   emotes are shared; video, hands, faces and private home data never are. Block and report exist.
4. **Gesture play.** Starlight and fireflies share one hand feed and one model. The camera is only used after consent, stops
   and releases the stream when the owner stops it, and every gesture has a mouse or touch alternative.
5. **Keeps.** What the owner catches or makes is saved in `privateHome` (never in a site export or a presence message).
6. **No pressure.** No streaks, timers, forced tasks or penalties for absence. No push notifications.
7. **Honest labels.** Results from headless, synthetic or software-rendered runs are never reported as real-device results.
8. **Isolated preview.** The preview runs in its own container, volume and port and never touches other Quinnverse sites.
