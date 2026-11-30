import { describe, expect, it } from 'vitest'
import {
  CUSTOM_BUDGET, MAX_STROKES, PATTERNS, StrokeCollector, heartOutline, normalise, planBurst, resample, sizeCount, sizeScale, sizeWord, spiralArms, starOutline, strokeShape,
  type BurstSpark, type PatternId, type Pt,
} from '../src/gesture/patterns.ts'
import { creationTags } from '../src/gesture/creations.ts'
import { burstVoices, chargeParams, launchVoices } from '../src/gesture/sound.ts'

/** A small seeded generator so a failing run can be repeated. */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}
const circle = (n: number, r = 1, cx = 0, cy = 0): Pt[] => Array.from({ length: n }, (_, i) => ({ x: cx + Math.cos((i / (n - 1)) * Math.PI * 2) * r, y: cy + Math.sin((i / (n - 1)) * Math.PI * 2) * r }))

/** Where a spark ends up, ignoring gravity: its offset plus the distance its speed carries it against drag. */
const rest = (b: BurstSpark) => ({ x: b.p[0] + b.v[0] / (6 * b.drag), y: b.p[1] + b.v[1] / (6 * b.drag) })
const radii = (sparks: BurstSpark[]) => sparks.map((b) => Math.hypot(rest(b).x, rest(b).y))
const pct = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))]!

describe('size mapping', () => {
  it('grows with the size, stays in range and survives bad input', () => {
    let last = -1
    for (let s = 0; s <= 1.0001; s += 0.05) {
      expect(sizeScale(s)).toBeGreaterThan(last)
      last = sizeScale(s)
    }
    expect(sizeScale(-5)).toBe(sizeScale(0))
    expect(sizeScale(7)).toBe(sizeScale(1))
    expect(Number.isFinite(sizeScale(NaN))).toBe(true)
    expect(sizeScale(1) / sizeScale(0)).toBeGreaterThan(3)
    expect(sizeCount(1)).toBeGreaterThan(sizeCount(0))
    expect(sizeWord(0)).toBe('small')
    expect(sizeWord(0.4)).toBe('medium')
    expect(sizeWord(0.7)).toBe('large')
    expect(sizeWord(1)).toBe('huge')
  })

  it.each(PATTERNS.filter((p) => p !== 'custom'))('%s: a bigger size reaches further out', (pattern) => {
    const reach = (size: number) => pct(radii(planBurst({ pattern, size, rand: seeded(3) }).sparks.filter((b) => b.delay === 0)), 0.9)
    expect(reach(0.95)).toBeGreaterThan(reach(0.05) * 2.2)
  })

  it('a bigger firework has more sparks, a reduced-motion one has fewer, a weak charge has fewer', () => {
    const n = (o: Parameters<typeof planBurst>[0]) => planBurst({ rand: seeded(5), ...o }).sparks.length
    expect(n({ pattern: 'peony', size: 1 })).toBeGreaterThan(n({ pattern: 'peony', size: 0 }))
    expect(n({ pattern: 'peony', reduced: true })).toBeLessThan(n({ pattern: 'peony' }) / 2)
    expect(n({ pattern: 'peony', power: 0.1 })).toBeLessThan(n({ pattern: 'peony', power: 1 }))
  })
})

describe('the patterns really are different', () => {
  const feature = (pattern: PatternId) => {
    const plan = planBurst({ pattern, size: 0.5, rand: seeded(11), hue: 30 })
    const body = plan.sparks.filter((b) => b.delay === 0)
    const r = radii(body)
    const mean = r.reduce((a, b) => a + b, 0) / r.length
    const sd = Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / r.length)
    const ys = body.map((b) => rest(b).y)
    return [mean / 3, sd / mean, body.filter((b) => b.trail).length / body.length, ys.reduce((a, b) => a + b, 0) / ys.length / 3, plan.sparks.reduce((a, b) => a + b.life, 0) / plan.sparks.length / 3]
  }
  it('no two of the six presets share a profile (radius spread, trails, centre of mass, life)', () => {
    const names = PATTERNS.filter((p) => p !== 'custom')
    expect(names.length).toBeGreaterThanOrEqual(6)
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const a = feature(names[i]!), b = feature(names[j]!)
      const d = Math.hypot(...a.map((v, k) => v - b[k]!))
      expect(d, `${names[i]} vs ${names[j]}`).toBeGreaterThan(0.04)
    }
  })

  it('a ring is thin (its outline sits at one radius), a peony is a filled ball', () => {
    const cv = (xs: number[]) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) / m }
    const ring = planBurst({ pattern: 'ring', rand: seeded(4) }).sparks.filter((b) => b.size === 1.35)
    const peony = planBurst({ pattern: 'peony', rand: seeded(4) }).sparks.filter((b) => b.delay === 0 && !b.trail)
    expect(ring.length).toBeGreaterThan(60)
    expect(cv(radii(ring))).toBeLessThan(0.1)
    expect(cv(radii(peony))).toBeGreaterThan(0.2)
  })

  it('a willow drops trails and hangs longer than a peony; a heart is wider than it is symmetrical top to bottom', () => {
    expect(feature('willow')[2]!).toBeGreaterThan(feature('peony')[2]!)
    expect(feature('willow')[4]!).toBeGreaterThan(feature('peony')[4]!)
    const h = planBurst({ pattern: 'heart', rand: seeded(2) }).sparks.filter((b) => b.delay === 0 && !b.still)
    const top = h.filter((b) => rest(b).y > 0).length, bottom = h.length - top
    expect(top).toBeGreaterThan(bottom * 0.8)
  })

  it('every pattern fits in the pool and stays inside a sensible budget', () => {
    for (const p of PATTERNS) {
      const plan = planBurst({ pattern: p, size: 1, power: 1, rand: seeded(1), strokes: [circle(60)] })
      expect(plan.sparks.length).toBeGreaterThan(40)
      expect(plan.sparks.length).toBeLessThan(900)
      for (const s of plan.sparks) {
        expect(Number.isFinite(s.life) && s.life > 0).toBe(true)
        expect(s.v.every(Number.isFinite)).toBe(true)
      }
    }
  })
})

describe('outlines', () => {
  it('heart, star and spiral stay in the unit square', () => {
    for (const pts of [heartOutline(80), starOutline(100), spiralArms(90)]) {
      expect(pts.length).toBeGreaterThan(30)
      const m = Math.max(...pts.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]))
      expect(m).toBeLessThanOrEqual(1.0001)
      expect(m).toBeGreaterThan(0.9)
    }
  })
  it('the heart has its point at the bottom and two lobes at the top', () => {
    const h = heartOutline(120)
    const low = h.reduce((a, b) => (b.y < a.y ? b : a))
    expect(Math.abs(low.x)).toBeLessThan(0.1)
    const top = h.filter((p) => p.y > 0.3)
    expect(top.some((p) => p.x < -0.3)).toBe(true)
    expect(top.some((p) => p.x > 0.3)).toBe(true)
  })
})

describe('the shape you draw', () => {
  it('a circle stays a circle: centred, unit size, within the point budget', () => {
    const shape = strokeShape([circle(400, 0.3, 0.5, -0.2)])
    expect(shape.length).toBeLessThanOrEqual(CUSTOM_BUDGET)
    expect(shape.length).toBeGreaterThan(CUSTOM_BUDGET * 0.8)
    for (const p of shape) expect(Math.abs(Math.hypot(p.x, p.y) - 1)).toBeLessThan(0.02)
    const cx = shape.reduce((a, p) => a + p.x, 0) / shape.length
    expect(Math.abs(cx)).toBeLessThan(0.05)
  })

  it('keeps the aspect ratio: a long thin line is long, not stretched square', () => {
    const shape = strokeShape([[{ x: 0, y: 0 }, { x: 2, y: 0.5 }]])
    expect(Math.max(...shape.map((p) => Math.abs(p.x)))).toBeCloseTo(1, 5)
    expect(Math.max(...shape.map((p) => Math.abs(p.y)))).toBeCloseTo(0.25, 5)
  })

  it('resamples evenly along the line, however unevenly it was drawn', () => {
    const uneven = [{ x: 0, y: 0 }, { x: 0.01, y: 0 }, { x: 0.02, y: 0 }, { x: 1, y: 0 }]
    const r = resample(uneven, 11)
    expect(r).toHaveLength(11)
    for (let i = 1; i < r.length; i++) expect(r[i]!.x - r[i - 1]!.x).toBeCloseTo(0.1, 5)
  })

  it('shares the budget between strokes by their length and never goes over it', () => {
    const long = Array.from({ length: 300 }, (_, i) => ({ x: i / 300, y: 0 }))
    const short = Array.from({ length: 300 }, (_, i) => ({ x: i / 3000, y: 1 }))
    const shape = strokeShape([long, short], 100)
    expect(shape.length).toBeLessThanOrEqual(100)
    expect(shape.length).toBeGreaterThan(80)
    expect(strokeShape(Array.from({ length: MAX_STROKES + 6 }, (_, i) => circle(50, 0.2 + i * 0.01)), 40).length).toBeLessThanOrEqual(40)
  })

  it('a tap, a speck, NaN or no strokes make no shape, and a custom firework then falls back to a peony', () => {
    expect(strokeShape([])).toEqual([])
    expect(strokeShape([[{ x: 0.3, y: 0.3 }]])).toEqual([])
    expect(strokeShape([[{ x: 0.3, y: 0.3 }, { x: 0.301, y: 0.3 }]])).toEqual([])
    expect(strokeShape([[{ x: NaN, y: 0 }, { x: 1, y: Infinity }]])).toEqual([])
    const plan = planBurst({ pattern: 'custom', strokes: [], rand: seeded(1) })
    expect(plan.made).toBe('peony')
    expect(plan.pattern).toBe('custom')
  })

  it('a custom firework is made of that shape, and the reduced-motion version has fewer points', () => {
    const strokes = [circle(200, 0.4)]
    const plan = planBurst({ pattern: 'custom', strokes, rand: seeded(7) })
    expect(plan.made).toBe('custom')
    const outline = plan.sparks.filter((b) => b.delay === 0 && !b.still)
    expect(outline.length).toBeLessThanOrEqual(CUSTOM_BUDGET)
    const r = radii(outline)
    expect(pct(r, 0.9) - pct(r, 0.1)).toBeLessThan(0.45)
    const reduced = planBurst({ pattern: 'custom', strokes, reduced: true, rand: seeded(7) }).sparks.length
    expect(reduced).toBeLessThan(plan.sparks.length * 0.6)
  })

  it('normalise handles one point and nothing', () => {
    expect(normalise([])).toEqual([])
    expect(normalise([{ x: 3, y: 4 }])).toEqual([{ x: 0, y: 0 }])
  })
})

describe('StrokeCollector', () => {
  it('multiplies x by the aspect so a circle on a wide screen is still round, and ignores jitter', () => {
    const c = new StrokeCollector()
    for (const p of circle(120, 0.4)) c.add(p.x / 1.6, p.y, 1.6)
    c.lift()
    const shape = strokeShape(c.strokes())
    const w = Math.max(...shape.map((p) => p.x)) - Math.min(...shape.map((p) => p.x))
    const h = Math.max(...shape.map((p) => p.y)) - Math.min(...shape.map((p) => p.y))
    expect(w / h).toBeCloseTo(1, 1)
    const d = new StrokeCollector()
    for (let i = 0; i < 50; i++) d.add(0.1, 0.1)
    d.lift()
    expect(d.ready).toBe(false)
  })

  it('is ready only once enough is drawn, can be cleared, and keeps the most recent strokes', () => {
    const c = new StrokeCollector()
    expect(c.ready).toBe(false)
    for (const p of circle(60, 0.3)) c.add(p.x, p.y)
    expect(c.ready).toBe(true) // the stroke still being drawn counts
    c.lift()
    expect(c.count).toBe(1)
    c.clear()
    expect(c.ready).toBe(false)
    for (let k = 0; k < MAX_STROKES + 3; k++) { for (const p of circle(10, 0.1, k * 0.1)) c.add(p.x, p.y); c.lift() }
    expect(c.count).toBe(MAX_STROKES)
  })
})

describe('what is kept', () => {
  it('creation tags always start with creation, drop duplicates and tags a post may not carry', () => {
    expect(creationTags(['star'])).toEqual(['creation', 'star'])
    expect(creationTags(['creation', 'fog', 'fog', 'has space', 'a,b', ''])).toEqual(['creation', 'fog'])
  })
})

describe('sound plans', () => {
  it('every pattern has its own voice and none is empty', () => {
    const sig = (p: PatternId) => JSON.stringify(burstVoices(p, 0.5))
    const all = PATTERNS.map(sig)
    expect(new Set(all).size).toBe(PATTERNS.length)
    for (const p of PATTERNS) expect(burstVoices(p, 0.5).length).toBeGreaterThan(1)
  })
  it('bigger is louder and lower; reduced motion drops the thump and the crackle and is quieter', () => {
    const thump = (size: number) => burstVoices('peony', size).find((v) => v.kind === 'thump') as Extract<ReturnType<typeof burstVoices>[number], { kind: 'thump' }>
    expect(thump(1).peak).toBeGreaterThan(thump(0).peak)
    expect(thump(1).from).toBeLessThan(thump(0).from)
    for (const p of PATTERNS) {
      const calm = burstVoices(p, 1, true)
      expect(calm.some((v) => v.kind === 'thump' || (v.kind === 'noise' && v.filter === 'highpass'))).toBe(false)
      const peak = (vs: ReturnType<typeof burstVoices>) => Math.max(...vs.map((v) => v.peak))
      expect(peak(calm)).toBeLessThanOrEqual(peak(burstVoices(p, 1)))
    }
  })
  it('charge rises with the level and a harder throw sounds heavier', () => {
    expect(chargeParams(1).freq).toBeGreaterThan(chargeParams(0).freq)
    expect(chargeParams(1).gain).toBeGreaterThan(chargeParams(0).gain)
    expect(chargeParams(1, true).gain).toBeLessThan(chargeParams(1).gain)
    expect(launchVoices(1)[0]!.peak).toBeGreaterThan(launchVoices(0)[0]!.peak)
    expect(launchVoices(1, true)[0]!.peak).toBeLessThan(launchVoices(1)[0]!.peak)
  })
})
