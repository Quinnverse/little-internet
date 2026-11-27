import type { Hand, Pt } from './types.ts'

/**
 * One Euro filter (Casiez, Roussel & Vogel, CHI 2012), applied per hand landmark.
 *
 * Raw landmark coordinates jitter by a pixel or two between frames, which turns a steady hand into a
 * shaking pointer. Plain smoothing trades that jitter for lag, and lag is worse. One Euro adapts its
 * cutoff to speed: heavy smoothing while the hand is nearly still, almost none while it moves.
 *
 * Filtering happens before any geometry, so pinch distance, heart shape and hold timing all see the
 * same, steadier input. State is keyed by handedness, so the left hand can never drag the right one.
 */
export type SmoothConfig = {
  /** Cutoff (Hz) when the hand is still. Lower = steadier but lazier. */
  minCutoff: number
  /** How much movement raises the cutoff. Higher = follows fast motion more closely. */
  beta: number
  /** Cutoff (Hz) for the speed estimate itself. */
  dCutoff: number
  /** A hand that vanished this long starts fresh instead of sliding in from where it used to be. */
  resetAfterMs: number
}

/** Tuned for normalised 0..1 landmark coordinates sampled at ~20 fps. */
export const SMOOTH_DEFAULTS: SmoothConfig = { minCutoff: 1.5, beta: 3, dCutoff: 1, resetAfterMs: 600 }

const N = 21
const DIM = 3

type HandState = { x: Float32Array; dx: Float32Array; t: number }

const alpha = (cutoff: number, dt: number) => {
  const tau = 1 / (2 * Math.PI * Math.max(1e-3, cutoff))
  return 1 / (1 + tau / dt)
}

export class LandmarkSmoother {
  private cfg: SmoothConfig
  private state = new Map<string, HandState>()

  constructor(cfg: Partial<SmoothConfig> = {}) {
    this.cfg = { ...SMOOTH_DEFAULTS, ...cfg }
  }

  reset() {
    this.state.clear()
  }

  /** Same hands, steadier. Score and handedness are passed through untouched. */
  apply(hands: readonly Hand[], tMs: number): Hand[] {
    if (!hands.length) return []
    return hands.map((h) => {
      const key = h.handedness
      const flat = new Float32Array(N * DIM)
      for (let i = 0; i < N; i++) {
        const p = h.points[i] ?? { x: 0, y: 0, z: 0 }
        flat[i * DIM] = p.x
        flat[i * DIM + 1] = p.y
        flat[i * DIM + 2] = p.z ?? 0
      }
      const prev = this.state.get(key)
      const dt = prev ? Math.min(0.25, Math.max(1 / 120, (tMs - prev.t) / 1000)) : 0
      if (!prev || tMs - prev.t > this.cfg.resetAfterMs) {
        // First sighting, or the hand came back after a pause: trust the new position.
        this.state.set(key, { x: flat, dx: new Float32Array(N * DIM), t: tMs })
        return clone(h, flat)
      }
      const out = new Float32Array(N * DIM)
      const dx = new Float32Array(N * DIM)
      for (let i = 0; i < N * DIM; i++) {
        const raw = flat[i]!
        const speed = (raw - prev.x[i]!) / dt
        const aD = alpha(this.cfg.dCutoff, dt)
        const smoothSpeed = aD * speed + (1 - aD) * prev.dx[i]!
        dx[i] = smoothSpeed
        const cutoff = this.cfg.minCutoff + this.cfg.beta * Math.abs(smoothSpeed)
        const a = alpha(cutoff, dt)
        out[i] = a * raw + (1 - a) * prev.x[i]!
      }
      this.state.set(key, { x: out, dx, t: tMs })
      return clone(h, out)
    })
  }
}

function clone(h: Hand, flat: Float32Array): Hand {
  const points: Pt[] = []
  for (let i = 0; i < N; i++) points.push({ x: flat[i * DIM]!, y: flat[i * DIM + 1]!, z: flat[i * DIM + 2]! })
  return { points, score: h.score, handedness: h.handedness }
}
