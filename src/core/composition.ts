/**
 * A tiny, dependency-free frame model — the part of raea's design that fits a personal space.
 *
 * raea treats a picture as a pure function of a frame: `useCurrentFrame()` + `interpolate()`.
 * We borrow that contract, not the engine: every time-based moment in the home (the opening,
 * the doorstep, later the ritual and the fireworks) can be described by an integer frame and
 * read back by a QA script. No wall-clock timer is hidden inside the pure functions, so the
 * same frame always produces the same picture.
 */

export const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n))

export const clamp01 = (n: number): number => clamp(Number.isFinite(n) ? n : 0, 0, 1)

/** raea-style interpolation: clamped at both ends, so a late frame cannot overshoot. */
export function interpolate(frame: number, from: readonly [number, number], to: readonly [number, number]): number {
  const [a, b] = from
  if (b === a) return to[1]
  const t = clamp01((frame - a) / (b - a))
  return to[0] + (to[1] - to[0]) * t
}

export const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2
}

export type Scene = { id: string; frames: number }
export type SceneWindow = Scene & { start: number; end: number }

/** Lays scenes end to end on one frame clock; useful for inspecting any moment by frame number. */
export function timeline(scenes: readonly Scene[]): SceneWindow[] {
  let at = 0
  return scenes.map((s) => {
    const start = at
    const frames = Math.max(0, Math.round(s.frames))
    at += frames
    return { ...s, frames, start, end: at }
  })
}

export type Beat = { index: number; progress: number; localFrame: number }

/** Which beat owns this frame, and how far through it we are (0..1). */
export function beatAt(frame: number, beatFrames: number, count: number): Beat {
  const f = Math.max(0, Math.round(frame))
  const len = Math.max(1, Math.round(beatFrames))
  const n = Math.max(1, Math.round(count))
  const index = Math.min(n - 1, Math.floor(f / len))
  return { index, progress: clamp01((f - index * len) / len), localFrame: f - index * len }
}

/** A frame clock keeps animation deterministic and inspectable; the DOM only reflects it. */
export function frameAtTime(ms: number, fps: number): number {
  return Math.max(0, Math.floor((ms * Math.max(1, fps)) / 1000))
}
