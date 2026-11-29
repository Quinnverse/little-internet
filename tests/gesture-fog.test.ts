import { describe, expect, it } from 'vitest'
import { Droplets, FogField, REGROW_PAUSE_S, REGROW_SECONDS, StrokeSmoother, wetEdge } from '../src/gesture/fog.ts'

function seeded(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}
/** Lets `seconds` pass in 50 ms steps. */
function wait(f: FogField, seconds: number, regrow: number = REGROW_SECONDS.mid, drops?: Droplets) {
  for (let t = 0; t < seconds; t += 0.05) { f.update(0.05, regrow); drops?.update(0.05, f) }
}

describe('fog field', () => {
  it('starts fully fogged and sizes its grid to the screen', () => {
    const f = FogField.forSize(1600, 900, 160)
    expect(f.w).toBe(160)
    expect(f.h).toBe(90)
    expect(f.fogged()).toBe(1)
    expect(f.clearCells()).toBe(0)
  })

  it('a wipe is clear in the middle, soft toward the rim, and leaves the rest alone', () => {
    const f = new FogField(60, 40)
    f.stamp(30, 20, 8)
    expect(f.at(30, 20)).toBeCloseTo(1, 1)
    expect(f.at(30 + 6, 20)).toBeLessThan(f.at(30 + 3, 20))
    expect(f.at(30 + 6, 20)).toBeGreaterThan(0)
    expect(f.at(30 + 9, 20)).toBe(0)
    expect(f.at(2, 2)).toBe(0)
    expect(f.fogged()).toBeGreaterThan(0.9)
  })

  it('survives strokes at and past the edges, and bad numbers', () => {
    const f = new FogField(20, 20)
    f.stamp(-5, -5, 4); f.stamp(30, 30, 4); f.stamp(0, 0, 6); f.stamp(NaN, 3, 3); f.stamp(5, 5, 0); f.stamp(5, 5, -2)
    expect(Number.isFinite(f.fogged())).toBe(true)
    expect(f.at(0, 0)).toBeGreaterThan(0.5)
    expect(f.at(10, 10)).toBe(0)
  })

  it('a fast stroke is one unbroken clear line, not a row of dots', () => {
    const f = new FogField(120, 60)
    f.line({ x: 10, y: 30 }, { x: 110, y: 30 }, 4)
    for (let x = 10; x <= 110; x++) expect(f.at(x, 30), `x=${x}`).toBeGreaterThan(0.9)
  })

  it('the fog grows back: fully at the set time, half-way at half the time, and nothing grows before the pause is over', () => {
    for (const secs of Object.values(REGROW_SECONDS)) {
      const f = new FogField(30, 30)
      f.stamp(15, 15, 5)
      wait(f, REGROW_PAUSE_S - 0.2, secs)
      expect(f.at(15, 15)).toBeCloseTo(1, 1)
      wait(f, 0.2 + secs * 0.5, secs)
      expect(f.at(15, 15)).toBeGreaterThan(0.4)
      expect(f.at(15, 15)).toBeLessThan(0.6)
      wait(f, secs * 0.5 + 0.3, secs)
      expect(f.at(15, 15)).toBe(0)
      expect(f.fogged()).toBe(1)
    }
  })

  it('20 s fogs faster than 40 s', () => {
    const run = (secs: number) => { const f = new FogField(30, 30); f.stamp(15, 15, 5); wait(f, 14, secs); return f.at(15, 15) }
    expect(run(REGROW_SECONDS.fast)).toBeLessThan(run(REGROW_SECONDS.slow))
  })

  it('regrowth waits while the owner is still drawing, and picks up after they stop', () => {
    const f = new FogField(30, 30)
    // Ten seconds of writing, a wipe every half second.
    for (let i = 0; i < 20; i++) { f.stamp(5 + i, 15, 3); wait(f, 0.5) }
    expect(f.at(5, 15)).toBeCloseTo(1, 1) // the first mark is ten seconds old and has not faded at all
    wait(f, REGROW_SECONDS.mid + REGROW_PAUSE_S + 1)
    expect(f.fogged()).toBe(1)
  })

  it('refog covers everything at once; version changes when the glass does', () => {
    const f = new FogField(20, 20)
    const v0 = f.version
    f.stamp(10, 10, 5)
    expect(f.version).toBeGreaterThan(v0)
    f.refog()
    expect(f.fogged()).toBe(1)
    const v1 = f.version
    f.update(0, 30)
    f.update(-1, 30)
    expect(f.version).toBe(v1)
  })

  it('wet edge is brightest in the middle of an edge and absent on fog and on clear glass', () => {
    expect(wetEdge(0)).toBe(0)
    expect(wetEdge(1)).toBe(0)
    expect(wetEdge(0.5)).toBe(1)
    expect(wetEdge(0.25)).toBeLessThan(wetEdge(0.5))
    expect(wetEdge(-3)).toBe(0)
  })
})

describe('stroke smoothing', () => {
  const jittery = Array.from({ length: 40 }, (_, i) => ({ x: i * 3, y: 20 + (i % 2 ? 2 : -2) }))
  it('keeps the points close together, starts at the first point and ends at the last', () => {
    const s = new StrokeSmoother(1)
    const pts = [...s.begin(jittery[0]!), ...jittery.slice(1).flatMap((p) => s.add(p)), ...s.end()]
    expect(pts[0]).toEqual(jittery[0])
    expect(pts.at(-1)!.x).toBeCloseTo(jittery.at(-1)!.x, 5)
    expect(pts.at(-1)!.y).toBeCloseTo(jittery.at(-1)!.y, 5)
    for (let i = 1; i < pts.length; i++) expect(Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y)).toBeLessThanOrEqual(1.6)
  })
  it('rounds off the zig-zag: the smoothed line wobbles less than the raw one', () => {
    const s = new StrokeSmoother(1)
    const pts = [...s.begin(jittery[0]!), ...jittery.slice(1).flatMap((p) => s.add(p)), ...s.end()]
    const range = (ys: number[]) => Math.max(...ys) - Math.min(...ys)
    expect(range(pts.slice(10, -10).map((p) => p.y))).toBeLessThan(range(jittery.map((p) => p.y)))
  })
  it('add without begin starts a stroke, end without a stroke is empty', () => {
    const s = new StrokeSmoother(2)
    expect(s.end()).toEqual([])
    expect(s.add({ x: 1, y: 1 })).toHaveLength(1)
    expect(s.end().length).toBeGreaterThan(0)
  })
})

describe('droplets', () => {
  it('a drop now and then, never more than the limit, running down and leaving a thin clear line', () => {
    const f = new FogField(100, 60)
    const d = new Droplets(seeded(5), 3)
    let most = 0
    for (let t = 0; t < 60; t += 0.05) { d.update(0.05, f); most = Math.max(most, d.drops.length) }
    expect(most).toBeGreaterThan(0)
    expect(most).toBeLessThanOrEqual(3)
    expect(f.clearCells()).toBeGreaterThan(10)
    expect(f.clearCells()).toBeLessThan(f.w * f.h * 0.15)
  })
  it('drops move down, and leave the glass at the bottom', () => {
    const f = new FogField(60, 40)
    const d = new Droplets(seeded(9))
    let ys: number[] = []
    for (let t = 0; t < 12 && !ys.length; t += 0.05) { d.update(0.05, f); ys = d.drops.map((x) => x.y) }
    expect(ys.length).toBeGreaterThan(0)
    const y0 = d.drops[0]!.y
    for (let t = 0; t < 3; t += 0.05) d.update(0.05, f)
    expect(d.drops[0]!.y).toBeGreaterThan(y0)
    for (let t = 0; t < 120; t += 0.05) d.update(0.05, f)
    expect(d.drops.every((x) => x.y <= f.h)).toBe(true)
  })
  it('a running drop does not hold back the regrowth that follows the owner writing', () => {
    const f = new FogField(60, 40)
    const d = new Droplets(seeded(2), 4)
    f.stamp(30, 30, 4)
    wait(f, REGROW_SECONDS.mid + REGROW_PAUSE_S + 1, REGROW_SECONDS.mid, d)
    expect(f.at(30, 30)).toBeLessThan(0.05)
  })
})
