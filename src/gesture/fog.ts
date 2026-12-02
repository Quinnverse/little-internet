/**
 * Condensation on a window, as pure logic.
 *
 * `FogField` is a coarse grid of "clarity": 0 is fully fogged, 1 is wiped clear. A brush raises clarity in a soft disc,
 * time lowers it again (the fog grows back), and growing back waits while the owner is still drawing. Droplets run down the
 * glass now and then and leave a thin clear line. Nothing here knows about canvases or the clock; the component feeds it time.
 */

export type Pt = { x: number; y: number }

/** How long a fully wiped place takes to fog over again, in seconds, for each setting. */
export const REGROW_SECONDS = { slow: 90, mid: 60, fast: 30 } as const
export type Regrow = keyof typeof REGROW_SECONDS
/** Default to the slow glass: a long line should still be there when the last word is finished. */
export const REGROW_DEFAULT: Regrow = 'slow'

/** Regrowth waits this long after the last wipe, so a line being written never fades under the pen. */
export const REGROW_PAUSE_S = 2

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const smoothstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

export class FogField {
  readonly w: number
  readonly h: number
  /** Clarity per cell, row by row from the top: 0 fogged, 1 clear. */
  readonly clarity: Float32Array
  /** Seconds since something was wiped. */
  idle = 99
  /** Bumped whenever the grid changed, so a renderer can skip frames. */
  version = 0

  constructor(w: number, h: number) {
    this.w = Math.max(2, Math.floor(w))
    this.h = Math.max(2, Math.floor(h))
    this.clarity = new Float32Array(this.w * this.h)
  }

  /** A grid `cols` wide with square cells for a canvas of this shape. */
  static forSize(width: number, height: number, cols = 160): FogField {
    return new FogField(cols, Math.max(2, Math.round((cols * height) / Math.max(1, width))))
  }

  /** Wipes a soft disc. Centre and radius are in cells; `strength` 0..1 is how clear the middle gets. */
  stamp(cx: number, cy: number, radius: number, strength = 1, touch = true): void {
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || !(radius > 0)) return
    const r = radius
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(this.w - 1, Math.ceil(cx + r))
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(this.h - 1, Math.ceil(cy + r))
    const s = clamp(strength, 0, 1)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
        if (d >= r) continue
        // Clear in the middle, soft toward the rim.
        const v = s * (1 - smoothstep(r * 0.45, r, d))
        const i = y * this.w + x
        if (v > this.clarity[i]!) this.clarity[i] = v
      }
    }
    if (touch) this.idle = 0
    this.version++
  }

  /** Wipes along a line, close enough that it is one stroke and not a row of dots. */
  line(a: Pt, b: Pt, radius: number, strength = 1): void {
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const n = Math.max(1, Math.ceil(len / Math.max(0.5, radius * 0.3)))
    for (let i = 0; i <= n; i++) this.stamp(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, radius, strength)
  }

  /** Time passes. The fog grows back, unless something was wiped a moment ago. `seconds` is how long a clear place takes to fog over. */
  update(dt: number, seconds: number = REGROW_SECONDS[REGROW_DEFAULT]): void {
    if (!(dt > 0)) return
    this.idle += dt
    if (this.idle < REGROW_PAUSE_S) return
    const k = dt / Math.max(1, seconds)
    let changed = false
    const c = this.clarity
    for (let i = 0; i < c.length; i++) {
      const v = c[i]!
      if (v > 0) { c[i] = v - k > 0.002 ? v - k : 0; changed = true }
    }
    if (changed) this.version++
  }

  /** Everything fogged again at once. */
  refog(): void {
    this.clarity.fill(0)
    this.version++
  }

  /** Share of the glass that is fogged, 0..1 (1 is untouched). */
  fogged(): number {
    let sum = 0
    for (const v of this.clarity) sum += 1 - v
    return sum / this.clarity.length
  }

  /** Whole cells that are clearly wiped (clarity above half). */
  clearCells(): number {
    let n = 0
    for (const v of this.clarity) if (v > 0.5) n++
    return n
  }

  at(x: number, y: number): number {
    const i = Math.floor(clamp(y, 0, this.h - 1)) * this.w + Math.floor(clamp(x, 0, this.w - 1))
    return this.clarity[i]!
  }
}

/** The thin bright line where the fog meets clear glass: strongest at half clarity. 0 for clear and fogged. */
export const wetEdge = (clarity: number): number => clamp(4 * clarity * (1 - clarity), 0, 1)

/**
 * Smooths a pointer path. Raw pointer events are sparse and jittery; this turns them into points along a gentle curve
 * (each new point bends the line through the midpoints of the last ones) no further apart than `step`.
 */
export class StrokeSmoother {
  private p0: Pt | null = null
  private m0: Pt | null = null
  private step: number

  constructor(step = 1) { this.step = step }

  begin(p: Pt): Pt[] {
    this.p0 = { ...p }
    this.m0 = { ...p }
    return [{ ...p }]
  }

  add(p: Pt): Pt[] {
    if (!this.p0 || !this.m0) return this.begin(p)
    const m1 = { x: (this.p0.x + p.x) / 2, y: (this.p0.y + p.y) / 2 }
    const out = this.curve(this.m0, this.p0, m1)
    this.p0 = { ...p }
    this.m0 = m1
    return out
  }

  /** The pen lifted: finish the line at the last point. */
  end(): Pt[] {
    if (!this.p0 || !this.m0) return []
    const out = this.curve(this.m0, this.p0, this.p0)
    this.p0 = this.m0 = null
    return out
  }

  private curve(a: Pt, c: Pt, b: Pt): Pt[] {
    const len = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y)
    const n = Math.max(1, Math.ceil(len / this.step))
    const out: Pt[] = []
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t
      out.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y })
    }
    return out
  }
}

export type Droplet = { x: number; y: number; r: number; vy: number; pause: number; alive: boolean; /** Where it stops running, as a row of the grid. */ end: number }

/**
 * Drops that gather on the glass and run down it, stopping and starting, each leaving a thin clear line.
 * At most a few at a time and one every several seconds: it should be noticed, not watched.
 */
export class Droplets {
  drops: Droplet[] = []
  private next: number
  private rand: () => number
  private maxDrops: number

  constructor(rand: () => number = Math.random, maxDrops = 3) {
    this.rand = rand
    this.maxDrops = maxDrops
    this.next = 2 + rand() * 4
  }

  update(dt: number, field: FogField): void {
    this.next -= dt
    if (this.next <= 0) {
      this.next = 9 + this.rand() * 14
      if (this.drops.length < this.maxDrops) {
        const y = 2 + this.rand() * field.h * 0.3
        this.drops.push({ x: 4 + this.rand() * (field.w - 8), y, r: 0.8 + this.rand() * 0.6, vy: 0, pause: 0.6 + this.rand() * 1.2, alive: true, end: Math.min(field.h - 1, y + field.h * (0.25 + this.rand() * 0.4)) })
      }
    }
    for (const d of this.drops) {
      d.pause -= dt
      if (d.pause > 0) { d.vy *= 0.8; continue }
      if (d.vy < 0.05) { d.vy = field.h * (0.05 + this.rand() * 0.08); }
      // it runs for a little, then catches on the fog and waits
      if (this.rand() < dt * 0.9) d.pause = 0.5 + this.rand() * 1.6
      const y0 = d.y
      d.y += d.vy * dt
      d.x += (this.rand() - 0.5) * dt * 1.4
      // A running drop does not count as the owner drawing, so it never holds the regrowth back.
      field.stamp(d.x, (y0 + d.y) / 2, d.r, 0.55, false)
      field.stamp(d.x, d.y, d.r * 1.15, 0.65, false)
      if (d.y >= d.end) d.alive = false
    }
    this.drops = this.drops.filter((d) => d.alive)
  }
}
