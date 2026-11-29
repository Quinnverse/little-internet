import { heartOutline, type Pt } from './patterns.ts'

/**
 * The heart keepsake animation, as pure functions of time.
 *
 * 1. assemble: drifting points of light swirl in from all around and settle onto the outline and body of a heart;
 * 2. beat: the whole heart pulses twice, like a heartbeat;
 * 3. settle: the light cools into a small glass heart (the keepsake itself) which then breathes gently.
 */

export const HEART_TIMELINE = { assemble: 2.2, beat: 1.5, settle: 1.3 } as const
export const HEART_TOTAL = HEART_TIMELINE.assemble + HEART_TIMELINE.beat + HEART_TIMELINE.settle

export type HeartParticle = {
  /** Where it drifts in from (unit coordinates, y up), and where it ends. */
  sx: number; sy: number; tx: number; ty: number
  /** Seconds before it starts to move, and how it curls on the way. */
  delay: number; swirl: number
  size: number; hue: number
  /** Part of the filled body rather than the outline. */
  body: boolean
}

export function makeHeartParticles(n: number, rand: () => number = Math.random): HeartParticle[] {
  const out: HeartParticle[] = []
  const outline = heartOutline(Math.max(8, Math.round(n * 0.6)))
  const inner = (): Pt => {
    // a point inside the heart, by trying until it falls inside the outline's bounds
    for (let k = 0; k < 20; k++) {
      const x = rand() * 2 - 1, y = rand() * 2 - 1
      if (insideHeart(x, y)) return { x, y }
    }
    return { x: 0, y: 0.1 }
  }
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, r = 1.3 + rand() * 0.9
    const body = i >= outline.length
    const t = body ? inner() : outline[i]!
    out.push({
      sx: Math.cos(a) * r, sy: Math.sin(a) * r * 0.8,
      tx: t.x * 0.92, ty: t.y * 0.92,
      delay: rand() * 0.9, swirl: (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.5),
      size: body ? 0.5 + rand() * 0.8 : 0.8 + rand() * 1.1,
      hue: 338 + rand() * 24, body,
    })
  }
  return out
}

let hull: Pt[] | null = null
/** Whether a point of the unit square is inside the heart drawn by `heartOutline` (even-odd test against the outline). */
export function insideHeart(x: number, y: number): boolean {
  const h = (hull ??= heartOutline(120))
  let inside = false
  for (let i = 0, j = h.length - 1; i < h.length; j = i++) {
    const a = h[i]!, b = h[j]!
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

const ease = (u: number) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3

export function particleAt(p: HeartParticle, t: number): { x: number; y: number; alpha: number } {
  const A = HEART_TIMELINE.assemble
  const u = ease((t - p.delay) / (A - 0.9))
  const curl = (1 - u) * p.swirl
  const dx = p.tx - p.sx, dy = p.ty - p.sy
  const x = p.sx + dx * u + -dy * curl, y = p.sy + dy * u + dx * curl
  const fade = settleK(t)
  return { x, y, alpha: Math.min(1, 0.15 + u) * (1 - fade) }
}

/** 0 until the settle begins, then 1 by the time the glass heart is all that is left. */
export function settleK(t: number): number {
  const s = HEART_TIMELINE.assemble + HEART_TIMELINE.beat
  return ease((t - s) / HEART_TIMELINE.settle)
}

/** Two beats in the middle phase, then a slow breath. 1 is the resting size. */
export function beat(t: number, reduced = false): number {
  if (reduced) return 1
  const s = HEART_TIMELINE.assemble
  const local = t - s
  if (local < 0) return 1
  if (local < HEART_TIMELINE.beat) {
    const k = local / HEART_TIMELINE.beat
    const bump = (c: number, w: number) => Math.exp(-(((k - c) / w) ** 2))
    return 1 + 0.12 * bump(0.22, 0.09) + 0.09 * bump(0.5, 0.09)
  }
  return 1 + 0.035 * Math.sin((local - HEART_TIMELINE.beat) * 2.4)
}

/** How big the heart is drawn: full size while it forms, then shrinking into the small glass keepsake. */
export function heartScale(t: number): number {
  return 1 - 0.58 * settleK(t)
}
