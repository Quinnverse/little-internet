import { describe, expect, it } from 'vitest'
import { HEART_TIMELINE, HEART_TOTAL, beat, heartScale, insideHeart, makeHeartParticles, particleAt, settleK } from '../src/gesture/heart.ts'
import { heartOutline } from '../src/gesture/patterns.ts'

function seeded(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}

describe('heart animation', () => {
  const ps = makeHeartParticles(200, seeded(3))

  it('every particle starts away from the heart and ends exactly on it', () => {
    expect(ps).toHaveLength(200)
    for (const p of ps) {
      const start = Math.hypot(particleAt(p, 0).x, particleAt(p, 0).y)
      expect(start).toBeGreaterThan(0.9)
      const end = particleAt(p, HEART_TIMELINE.assemble)
      expect(end.x).toBeCloseTo(p.tx, 5)
      expect(end.y).toBeCloseTo(p.ty, 5)
    }
  })

  it('the outline particles sit on the heart outline and the body ones inside it', () => {
    const outline = heartOutline(200)
    for (const p of ps.filter((q) => !q.body)) {
      const d = Math.min(...outline.map((o) => Math.hypot(o.x * 0.92 - p.tx, o.y * 0.92 - p.ty)))
      expect(d).toBeLessThan(0.06)
    }
    const body = ps.filter((q) => q.body)
    expect(body.length).toBeGreaterThan(40)
    expect(body.every((q) => insideHeart(q.tx / 0.92, q.ty / 0.92))).toBe(true)
  })

  it('the shape test agrees with the outline: its centre is in, its corners and the far field are out', () => {
    expect(insideHeart(0, 0.1)).toBe(true)
    expect(insideHeart(0.9, 0.9)).toBe(false)
    expect(insideHeart(-0.9, -0.9)).toBe(false)
    expect(insideHeart(0, -0.95)).toBe(false)
  })

  it('moves in over time, beats twice, then settles to a smaller steady heart', () => {
    const p = ps[0]!
    const d = (t: number) => Math.hypot(particleAt(p, t).x - p.tx, particleAt(p, t).y - p.ty)
    expect(d(0.6)).toBeLessThan(d(0.2) + 1e-9)
    expect(d(1.4)).toBeLessThan(d(0.6))
    const peaks: number[] = []
    for (let t = HEART_TIMELINE.assemble; t < HEART_TIMELINE.assemble + HEART_TIMELINE.beat; t += 0.01) {
      const b = beat(t), pb = beat(t - 0.01), nb = beat(t + 0.01)
      if (b > pb && b > nb && b > 1.04) peaks.push(b)
    }
    expect(peaks).toHaveLength(2)
    expect(heartScale(0)).toBe(1)
    expect(heartScale(HEART_TOTAL)).toBeLessThan(0.5)
    expect(settleK(0)).toBe(0)
    expect(settleK(HEART_TOTAL + 5)).toBe(1)
    for (const q of ps) expect(particleAt(q, HEART_TOTAL).alpha).toBe(0)
  })

  it('with reduced motion nothing pulses', () => {
    for (let t = 0; t < HEART_TOTAL + 3; t += 0.1) expect(beat(t, true)).toBe(1)
  })
})
