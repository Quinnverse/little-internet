/**
 * Firework patterns, as pure data.
 *
 * Nothing here knows about three.js, the DOM or the clock. `planBurst` turns "which pattern, how big, how hard" into a list
 * of sparks (offset, velocity, life, colour) around the burst point; `NightSky.burst` only has to spawn them. That keeps the
 * shapes testable in node and means the sky has one place where a firework is decided.
 *
 * Shape patterns (ring, spiral, heart, star, and the shape you draw yourself) are made by giving every spark a velocity
 * proportional to its place on the outline. The sparks share one drag, so the outline keeps its shape while it grows.
 */

export const PATTERNS = ['peony', 'ring', 'spiral', 'heart', 'willow', 'star', 'custom'] as const
export type PatternId = (typeof PATTERNS)[number]

export const isPattern = (v: unknown): v is PatternId => typeof v === 'string' && (PATTERNS as readonly string[]).includes(v)

export type Pt = { x: number; y: number }
export type Stroke = Pt[]

export const SIZE_DEFAULT = 0.5
export const CUSTOM_BUDGET = 180
export const CUSTOM_BUDGET_REDUCED = 90
export const MAX_STROKES = 32
export const MAX_STROKE_POINTS = 4000

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const clamp01 = (v: number) => clamp(Number.isFinite(v) ? v : 0, 0, 1)

/** How much bigger or smaller than the ordinary firework this one flies (speed, so the final radius scales with it). */
export function sizeScale(size: number): number {
  return 0.45 + 1.25 * clamp01(size)
}

/** How many sparks a size earns: a big firework is fuller, but not in proportion to its area (the pool is finite). */
export function sizeCount(size: number): number {
  return 0.65 + 0.7 * clamp01(size)
}

/** A word for the size, for the slider's read-out. */
export function sizeWord(size: number): 'small' | 'medium' | 'large' | 'huge' {
  const s = clamp01(size)
  return s < 0.25 ? 'small' : s < 0.55 ? 'medium' : s < 0.85 ? 'large' : 'huge'
}

// ------------------------------------------------------------------ shapes

/** Cleans, resamples to a fixed number of evenly spaced points, and normalises a hand-drawn stroke set to the unit square. */
export function strokeShape(strokes: readonly Stroke[], budget = CUSTOM_BUDGET): Pt[] {
  const cleaned: Stroke[] = []
  for (const s of strokes.slice(0, MAX_STROKES)) {
    const out: Stroke = []
    for (const p of s.slice(0, MAX_STROKE_POINTS)) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue
      const last = out[out.length - 1]
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 0.004) out.push({ x: p.x, y: p.y })
    }
    if (out.length >= 2) cleaned.push(out)
  }
  if (!cleaned.length) return []
  const lens = cleaned.map(pathLength)
  const total = lens.reduce((a, b) => a + b, 0)
  // A tap or a speck is not a shape.
  if (total < 0.08) return []
  const n = Math.max(2, Math.floor(budget))
  const pts: Pt[] = []
  // Points are shared out by length, every stroke gets at least two, and the total never goes over the budget.
  const share = lens.map((l) => Math.max(2, Math.round((l / total) * n)))
  while (share.reduce((x, y) => x + y, 0) > n) {
    const i = share.indexOf(Math.max(...share))
    if (share[i]! <= 2) break
    share[i]!--
  }
  cleaned.forEach((s, i) => pts.push(...resample(s, Math.min(share[i]!, n))))
  const capped = pts.length > n ? pts.filter((_, i) => i % Math.ceil(pts.length / n) === 0).slice(0, n) : pts
  return normalise(capped)
}

function pathLength(s: Stroke): number {
  let d = 0
  for (let i = 1; i < s.length; i++) d += Math.hypot(s[i]!.x - s[i - 1]!.x, s[i]!.y - s[i - 1]!.y)
  return d
}

/** `n` points at equal arc length along the stroke, the first and last included. */
export function resample(s: Stroke, n: number): Pt[] {
  if (s.length === 0) return []
  if (s.length === 1 || n <= 1) return [{ ...s[0]! }]
  const total = pathLength(s)
  if (total === 0) return [{ ...s[0]! }]
  const out: Pt[] = []
  let seg = 1, acc = 0
  for (let k = 0; k < n; k++) {
    const target = (k / (n - 1)) * total
    while (seg < s.length - 1 && acc + Math.hypot(s[seg]!.x - s[seg - 1]!.x, s[seg]!.y - s[seg - 1]!.y) < target) {
      acc += Math.hypot(s[seg]!.x - s[seg - 1]!.x, s[seg]!.y - s[seg - 1]!.y)
      seg++
    }
    const a = s[seg - 1]!, b = s[seg]!
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const f = clamp((target - acc) / len, 0, 1)
    out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f })
  }
  return out
}

/** Centre on the middle of the bounding box and scale so the longer side spans -1..1; the aspect ratio is kept. */
export function normalise(pts: readonly Pt[]): Pt[] {
  if (!pts.length) return []
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y) }
  const half = Math.max(x1 - x0, y1 - y0) / 2 || 1
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  return pts.map((p) => ({ x: (p.x - cx) / half, y: (p.y - cy) / half }))
}

/** The closed outline of a heart, in the unit square, point 0 at the dip. */
export function heartOutline(n: number): Pt[] {
  const raw: Pt[] = []
  for (let i = 0; i < n; i++) {
    const t = Math.PI + (i / n) * Math.PI * 2
    raw.push({ x: 16 * Math.sin(t) ** 3, y: 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) })
  }
  return normalise(raw)
}

/** A five-pointed star, drawn along its edges so the lines are as dense as the points. */
export function starOutline(n: number, inner = 0.4): Pt[] {
  const v: Pt[] = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1 : inner, a = Math.PI / 2 + (i * Math.PI) / 5
    v.push({ x: Math.cos(a) * r, y: Math.sin(a) * r })
  }
  const per = Math.max(1, Math.round(n / 10))
  const out: Pt[] = []
  for (let i = 0; i < 10; i++) {
    const a = v[i]!, b = v[(i + 1) % 10]!
    for (let k = 0; k < per; k++) out.push({ x: a.x + ((b.x - a.x) * k) / per, y: a.y + ((b.y - a.y) * k) / per })
  }
  return out
}

export function ringOutline(n: number, r = 1): Pt[] {
  return Array.from({ length: n }, (_, i) => ({ x: Math.cos((i / n) * Math.PI * 2) * r, y: Math.sin((i / n) * Math.PI * 2) * r }))
}

/** `arms` arms, each winding `turns` times from the middle out. */
export function spiralArms(n: number, arms = 3, turns = 1.4): Pt[] {
  const per = Math.max(2, Math.round(n / arms))
  const out: Pt[] = []
  for (let a = 0; a < arms; a++) {
    for (let i = 0; i < per; i++) {
      const u = (i + 1) / per
      const th = (a / arms) * Math.PI * 2 + u * turns * Math.PI * 2
      out.push({ x: Math.cos(th) * u, y: Math.sin(th) * u })
    }
  }
  return out
}

// ------------------------------------------------------------------ the plan

/** One spark of a firework, relative to where it goes off. Velocity and offset are in world units (metres of sky). */
export type BurstSpark = {
  p: [number, number, number]
  v: [number, number, number]
  life: number
  hue: number
  size: number
  drag: number
  grav: number
  trail: boolean
  /** Sub-sparks a trailing spark drops per second (default of the sky when omitted). */
  tr?: number
  still: boolean
  /** Seconds after the burst before this spark appears (the late crackle). */
  delay: number
}

export type BurstPlan = {
  pattern: PatternId
  sparks: BurstSpark[]
  /** The colour and strength of the flash that lights the sky and the ground. */
  flash: { hue: number; strength: number }
  /** The pattern that was actually made (a custom shape with nothing drawn falls back to a peony). */
  made: PatternId
  /** About how far from the centre the outline ends up, in world units. */
  radius: number
}

export type BurstOpts = {
  pattern?: PatternId
  /** 0..1, from the orb between two hands, the slider, or the default. */
  size?: number
  /** 0..1, how charged the fist was; a small spark is a small, thin firework. */
  power?: number
  reduced?: boolean
  /** The shape the owner drew in the sky, in aspect-corrected sky units (any scale). */
  strokes?: readonly Stroke[]
  rand?: () => number
  /** Base hue, 0..360. Random warm or cool when omitted. */
  hue?: number
}

const SHAPE_DRAG = 0.5
/** Speed of a unit-radius outline spark so that, with `SHAPE_DRAG`, the outline reaches about this many world units. */
const SHAPE_REACH = 3.3
const speedFor = (reach: number, drag: number) => reach * drag * 6

export function planBurst(o: BurstOpts = {}): BurstPlan {
  const rand = o.rand ?? Math.random
  const power = clamp01(o.power ?? 1)
  const size = clamp01(o.size ?? SIZE_DEFAULT)
  const sc = sizeScale(size)
  const reduced = !!o.reduced
  const k = (reduced ? 0.35 : 1) * (0.35 + 0.65 * power) * sizeCount(size)
  const wanted = o.pattern ?? 'peony'
  let pattern: PatternId = wanted
  let custom: Pt[] = []
  if (wanted === 'custom') {
    custom = strokeShape(o.strokes ?? [], reduced ? CUSTOM_BUDGET_REDUCED : CUSTOM_BUDGET)
    if (!custom.length) pattern = 'peony'
  }
  const warm = rand() < 0.5
  const hue = o.hue ?? (warm ? 20 + rand() * 30 : 190 + rand() * 70)
  const sparks: BurstSpark[] = []
  const add = (s: Partial<BurstSpark> & Pick<BurstSpark, 'v' | 'life' | 'hue' | 'size'>) =>
    sparks.push({ p: [0, 0, 0], drag: 0.45, grav: 0.9, trail: false, still: false, delay: 0, ...s })
  const sphere = (r: number): [number, number, number] => {
    const u = rand() * 2 - 1, th = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u)
    return [Math.cos(th) * s * r, u * r, Math.sin(th) * s * r]
  }
  const jitter = (r: number, spread = 0.12) => r * (1 - spread / 2 + rand() * spread)
  const lateCrackle = (count: number, reach: number, h: number) => {
    for (let i = 0; i < count; i++) {
      const [x, y, z] = sphere(reach * (0.35 + 0.65 * rand()))
      add({ p: [x, y, z * 0.4], v: [0, 0, 0], life: 0.35 + rand() * 0.25, hue: h + (rand() - 0.5) * 30, size: 0.7, drag: 0.5, grav: 0.3, delay: 0.5 + rand() * 1.1 })
    }
  }
  let radius = 2.4 * sc
  let flashHue = 40
  /** Spreads an outline over the sky plane (a touch of depth keeps it from looking printed). */
  const outline = (pts: readonly Pt[], r: number, life: number, h: (i: number) => number, sz: number, extra: Partial<BurstSpark> = {}, spin = 0) => {
    const sp = speedFor(SHAPE_REACH * sc * r, SHAPE_DRAG)
    pts.forEach((q, i) => {
      const vx = q.x * sp - q.y * sp * spin, vy = q.y * sp + q.x * sp * spin
      add({ v: [jitter(vx, 0.04), jitter(vy, 0.04), (rand() - 0.5) * 0.4], life: life * (0.85 + rand() * 0.3), hue: h(i), size: sz, drag: SHAPE_DRAG, grav: 0.32, ...extra })
    })
  }
  const n = (base: number) => Math.max(8, Math.round(base * k))

  switch (pattern) {
    case 'ring': {
      flashHue = hue
      const yaw = (rand() - 0.5) * 0.9
      outline(ringOutline(n(110)), 1, 2.8, () => hue, 1.35)
      outline(ringOutline(n(52), 0.55), 1, 2.6, () => hue + 150, 1.1)
      // Depth: a share of the sideways speed goes into z, so the ring is turned a little, as a real shell would be.
      for (const s of sparks) s.v[2] = s.v[0] * Math.sin(yaw) * 0.6
      for (let i = 0; i < n(26); i++) add({ v: sphere(jitter(1.2)), life: 2.2, hue: 46, size: 1.0, drag: 0.6, grav: 0.5, still: true })
      lateCrackle(n(26), 3.2 * sc, 190)
      radius = SHAPE_REACH * sc
      break
    }
    case 'spiral': {
      flashHue = hue
      const arms = spiralArms(n(150), 3, 1.25)
      outline(arms, 1, 2.9, (i) => hue + (i % Math.max(1, Math.round(arms.length / 3))) * 0.8, 1.25, {}, 0.28)
      for (let i = 0; i < n(30); i++) add({ v: sphere(jitter(1.4)), life: 2.0, hue: 48, size: 1.1, drag: 0.6, grav: 0.4, still: true })
      lateCrackle(n(20), 3 * sc, hue)
      radius = SHAPE_REACH * sc
      break
    }
    case 'heart': {
      flashHue = 345
      outline(heartOutline(n(120)), 1, 3.0, () => 342 + rand() * 14, 1.45)
      outline(heartOutline(n(46)), 0.56, 2.8, () => 352, 1.15)
      for (let i = 0; i < n(30); i++) add({ v: sphere(jitter(1.1)), life: 2.4, hue: 20, size: 1.0, drag: 0.6, grav: 0.4, still: true })
      lateCrackle(n(22), 3 * sc, 345)
      radius = SHAPE_REACH * sc
      break
    }
    case 'star': {
      flashHue = 48
      outline(starOutline(n(150)), 1, 2.8, (i) => (i % 5 === 0 ? 55 : 42), 1.4)
      outline(starOutline(n(60), 0.4).map((p) => ({ x: p.x * 0.5, y: p.y * 0.5 })), 1, 2.6, () => 270, 1.1)
      lateCrackle(n(34), 3.2 * sc, 52)
      radius = SHAPE_REACH * sc
      break
    }
    case 'willow': {
      flashHue = 40
      // Long gold threads that leave a trail as they fall: slow out, heavy down.
      for (let i = 0; i < n(34); i++) add({ v: sphere(jitter(5.2 * sc, 0.4)), life: 4.4 + rand() * 0.8, hue: 36 + rand() * 12, size: 1.35, drag: 0.55, grav: 1.5, trail: true, tr: 16 })
      for (let i = 0; i < n(110); i++) add({ v: sphere(jitter(4.6 * sc, 0.5)), life: 3.6 + rand() * 1.2, hue: 40 + rand() * 10, size: 0.95, drag: 0.7, grav: 1.1 })
      for (let i = 0; i < n(40); i++) add({ v: sphere(jitter(8.5 * sc)), life: 1.2, hue: 46, size: 1.4, drag: 0.5, grav: 1.4 })
      lateCrackle(n(30), 3 * sc, 44)
      radius = 2.7 * sc
      break
    }
    case 'custom': {
      flashHue = hue
      // The drawn shape appears where it was drawn (a little inside its final size) and opens out, so it reads at once.
      const sp = speedFor(SHAPE_REACH * sc * 0.95, SHAPE_DRAG)
      const total = custom.length
      custom.forEach((q, i) => {
        add({
          p: [q.x * sc * 0.6, q.y * sc * 0.6, 0],
          v: [jitter(q.x * sp, 0.04), jitter(q.y * sp, 0.04), (rand() - 0.5) * 0.3],
          life: 3.0 * (0.85 + rand() * 0.3),
          hue: hue + (i / Math.max(1, total)) * 70,
          size: 1.45, drag: SHAPE_DRAG, grav: 0.3,
        })
      })
      for (let i = 0; i < n(30); i++) add({ v: sphere(jitter(1.3)), life: 2.0, hue: 46, size: 1.0, drag: 0.6, grav: 0.4, still: true })
      lateCrackle(n(24), 3 * sc, hue)
      radius = SHAPE_REACH * sc * 0.95
      break
    }
    default: {
      // peony: the round one. A white-gold flash, a coloured body, slow embers, a few heavy ones that fall with trails.
      // Every layer is drawn a little larger than the last version: at 720p the old sparks were 3–4 px points, which
      // read as confetti. The gold shell now carries short trails, so the burst is a sphere of streaks, not dots.
      pattern = 'peony'
      flashHue = hue
      // the hot core: dies in half a second, and is the reason the burst "pops" before it spreads
      for (let i = 0; i < n(54); i++) add({ v: sphere(jitter(2.8 * sc)), life: 0.55 + rand() * 0.25, hue: 48, size: 2.4, drag: 1.6, grav: 0.3 })
      // the gold shell: bright, fast, short-lived, each spark dragging a streak behind it
      for (let i = 0; i < n(170); i++) add({ v: sphere(jitter(9.5 * sc)), life: 1.7 * (0.8 + rand() * 0.4), hue: 44, size: 1.9, grav: 1.3, trail: rand() < 0.16, tr: 48 })
      // the coloured body: slower, larger, the colour you actually name the firework by
      for (let i = 0; i < n(130); i++) add({ v: sphere(jitter(6.4 * sc, 0.3)), life: 2.8 * (0.8 + rand() * 0.4), hue, size: 1.7, grav: 0.95, trail: rand() < 0.1, tr: 36 })
      // the slow embers that hang in the air after the rest has gone
      for (let i = 0; i < n(64); i++) add({ v: sphere(jitter(4.2 * sc, 0.3)), life: 4.2 * (0.8 + rand() * 0.4), hue: hue + 36, size: 1.1, drag: 0.75, grav: 0.38 })
      // a handful of heavy comets that fall out of the shell and keep going
      for (let i = 0; i < n(16); i++) {
        const th = rand() * Math.PI * 2, r = (3 + rand() * 3) * sc
        add({ v: [Math.cos(th) * r, (2 + rand() * 3) * sc, Math.sin(th) * r], life: 3.4, hue: 36, size: 2.0, drag: 0.25, grav: 2.2, trail: true, tr: 34 })
      }
      lateCrackle(n(34), 2.6 * sc, hue)
      radius = 2.4 * sc
    }
  }
  return {
    pattern: wanted,
    made: pattern,
    sparks,
    flash: { hue: flashHue, strength: clamp01((0.35 + 0.65 * power) * (0.55 + 0.6 * size)) },
    radius,
  }
}

// ------------------------------------------------------------------ the drawn shape, collected

/**
 * What the owner has drawn in the sky since the last firework. Coordinates are stored with x multiplied by the screen's
 * aspect, so a circle drawn on a wide screen is still a circle when it is fired. Pure; the sky only draws sparks.
 */
export class StrokeCollector {
  private done: Stroke[] = []
  private cur: Stroke | null = null

  add(x: number, y: number, aspect = 1): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    const p = { x: x * aspect, y }
    if (!this.cur) {
      if (this.done.length >= MAX_STROKES) this.done.shift()
      this.cur = []
    }
    const last = this.cur[this.cur.length - 1]
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < 0.008) return
    if (this.cur.length < MAX_STROKE_POINTS) this.cur.push(p)
  }

  lift(): void {
    if (this.cur && this.cur.length >= 2) this.done.push(this.cur)
    this.cur = null
  }

  /** Finished strokes plus the one being drawn. */
  strokes(): Stroke[] {
    return this.cur && this.cur.length >= 2 ? [...this.done, this.cur] : [...this.done]
  }

  /** Whether there is enough drawn to make a shape of. */
  get ready(): boolean {
    return strokeShape(this.strokes(), 24).length > 0
  }

  get count(): number {
    return this.strokes().length
  }

  clear(): void {
    this.done = []
    this.cur = null
  }
}

/** A small outline of a pattern for the picker's buttons, as points in -1..1. Custom shows a loose scribble. */
export function patternPreview(pattern: PatternId, n = 48): Pt[] {
  switch (pattern) {
    case 'ring': return [...ringOutline(n), ...ringOutline(Math.round(n / 2), 0.5)]
    case 'spiral': return spiralArms(n, 3, 1.25)
    case 'heart': return heartOutline(n)
    case 'star': return starOutline(n)
    case 'willow': return Array.from({ length: n }, (_, i) => {
      const a = (i % 8) / 8 * Math.PI * 2, t = Math.floor(i / 8) / (n / 8)
      return { x: Math.cos(a) * (0.2 + t * 0.8), y: Math.sin(a) * (0.2 + t * 0.8) - t * t * 0.7 }
    })
    case 'custom': return Array.from({ length: n }, (_, i) => {
      const t = (i / n) * Math.PI * 2
      return { x: Math.sin(2 * t) * 0.9, y: Math.sin(3 * t + 0.6) * 0.8 }
    })
    default: return Array.from({ length: n }, (_, i) => {
      const u = 1 - (2 * (i + 0.5)) / n, th = i * 2.399963
      const s = Math.sqrt(1 - u * u)
      return { x: Math.cos(th) * s, y: u }
    })
  }
}
