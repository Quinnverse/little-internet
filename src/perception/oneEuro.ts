/**
 * One Euro filter (Casiez, Roussel & Vogel, CHI 2012), 2D.
 *
 * A plain low-pass has one trade-off: steady enough to write, or quick enough to follow a fast hand.
 * This filter changes its cutoff with the hand's speed: slow hand = heavy smoothing (kills landmark
 * jitter), fast hand = light smoothing (keeps the line under the fingertip). The parameters below
 * follow the hand-cursor practice used by open-source-hands / theremin: normalised 0..1 coordinates,
 * 20–60 Hz tracking, vector speed so a diagonal move opens both axes together.
 */

export type OneEuroParams = {
  /** Cutoff at rest, Hz. Lower = steadier but laggier. */
  minCutoff: number
  /** How much a fast move opens the filter, in cutoff Hz per coordinate unit/second. */
  beta: number
  /** Cutoff for the speed estimate, Hz. */
  dCutoff: number
}

/** Tuned for a fingertip in screen-normalised coordinates at 20–60 Hz. */
export const CURSOR_FILTER: OneEuroParams = { minCutoff: 1.1, beta: 5.5, dCutoff: 1.2 }
/** Slower resting cutoff for a pen: more jitter is removed, fast strokes still open the filter. */
export const DRAW_FILTER: OneEuroParams = { minCutoff: 0.9, beta: 3.0, dCutoff: 1.0 }
/** The fog pen moves in field cells, so it can take a little more rest smoothing. */
export const FOG_FILTER: OneEuroParams = { minCutoff: 0.8, beta: 2.6, dCutoff: 1.0 }

const MIN_DT = 1 / 1000
const MAX_DT = 0.1
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function alpha(cutoffHz: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * Math.max(0.05, cutoffHz))
  return 1 / (1 + tau / dt)
}

export class OneEuroFilter2D {
  private x = 0
  private y = 0
  private dx = 0
  private dy = 0
  private lastT = -1
  private ready = false
  private params: OneEuroParams

  constructor(params: OneEuroParams = CURSOR_FILTER) {
    this.params = params
  }

  /** First sample, or a re-acquired hand: pass through without dragging the old position. */
  snap(x: number, y: number, t: number): { x: number; y: number } {
    this.x = x
    this.y = y
    this.dx = 0
    this.dy = 0
    this.lastT = t
    this.ready = true
    return { x, y }
  }

  reset(): void {
    this.ready = false
    this.lastT = -1
    this.dx = 0
    this.dy = 0
  }

  filter(x: number, y: number, t: number): { x: number; y: number } {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: this.x, y: this.y }
    if (!this.ready) return this.snap(x, y, t)
    let dt = t - this.lastT
    this.lastT = t
    dt = clamp(dt, MIN_DT, MAX_DT)

    const { minCutoff, beta, dCutoff } = this.params
    const ad = alpha(dCutoff, dt)
    this.dx += ad * ((x - this.x) / dt - this.dx)
    this.dy += ad * ((y - this.y) / dt - this.dy)
    const speed = Math.hypot(this.dx, this.dy)
    const a = alpha(minCutoff + beta * speed, dt)
    this.x += a * (x - this.x)
    this.y += a * (y - this.y)
    return { x: this.x, y: this.y }
  }
}
