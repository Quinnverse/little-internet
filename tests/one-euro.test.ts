import { describe, expect, it } from 'vitest'
import { DRAW_FILTER, OneEuroFilter2D } from '../src/perception/oneEuro.ts'

describe('One Euro filter', () => {
  it('passes the first sample through, then follows a steady point without drifting', () => {
    const f = new OneEuroFilter2D(DRAW_FILTER)
    expect(f.filter(0.4, 0.6, 0)).toEqual({ x: 0.4, y: 0.6 })
    for (let i = 1; i < 20; i++) f.filter(0.4, 0.6, i / 20)
    const p = f.filter(0.4, 0.6, 1.0)
    expect(p.x).toBeCloseTo(0.4, 5)
    expect(p.y).toBeCloseTo(0.6, 5)
  })

  it('removes an alternating landmark jitter while the hand is held still', () => {
    const f = new OneEuroFilter2D(DRAW_FILTER)
    let rawMin = Infinity, rawMax = -Infinity, outMin = Infinity, outMax = -Infinity
    for (let i = 0; i < 90; i++) {
      const x = 0.5 + (i % 2 ? 0.012 : -0.012)
      if (i >= 10) { rawMin = Math.min(rawMin, x); rawMax = Math.max(rawMax, x) }
      const p = f.filter(x, 0.5, i / 30)
      if (i >= 10) { outMin = Math.min(outMin, p.x); outMax = Math.max(outMax, p.x) }
    }
    expect(outMax - outMin).toBeLessThan((rawMax - rawMin) * 0.35)
  })

  it('opens up for a fast sweep so the line stays near the fingertip', () => {
    const f = new OneEuroFilter2D(DRAW_FILTER)
    let p = { x: 0.2, y: 0.5 }
    for (let i = 0; i <= 12; i++) p = f.filter(0.2 + i * 0.03, 0.5, i / 30)
    expect(Math.abs(p.x - (0.2 + 12 * 0.03))).toBeLessThan(0.08)
  })

  it('snaps on re-acquire instead of drawing a line from the old place', () => {
    const f = new OneEuroFilter2D(DRAW_FILTER)
    f.filter(0.2, 0.2, 0)
    const p = f.snap(0.8, 0.8, 0.1)
    expect(p).toEqual({ x: 0.8, y: 0.8 })
    expect(f.filter(0.8, 0.8, 0.2).x).toBeCloseTo(0.8, 5)
  })

  it('survives duplicate and stalled timestamps', () => {
    const f = new OneEuroFilter2D(DRAW_FILTER)
    f.filter(0.2, 0.2, 0)
    expect(Number.isFinite(f.filter(0.3, 0.3, 0).x)).toBe(true)
    expect(Number.isFinite(f.filter(0.4, 0.4, 10).x)).toBe(true)
  })
})
