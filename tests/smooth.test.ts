import { describe, expect, it } from 'vitest'
import { LandmarkSmoother } from '../src/perception/smooth.ts'
import type { Hand } from '../src/perception/types.ts'

const hand = (x: number, y = 0.5, handedness: 'Left' | 'Right' = 'Right', score = 0.9): Hand => ({
  points: Array.from({ length: 21 }, (_, i) => ({ x: x + i * 0.001, y, z: 0 })),
  score,
  handedness,
})

const std = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)
}

describe('One Euro smoothing of hand landmarks', () => {
  it('steadies a hand that is not moving, without freezing it', () => {
    const s = new LandmarkSmoother()
    const raw: number[] = []
    const out: number[] = []
    // 60 frames at 20 fps of a still hand with ±1 cm of landmark noise.
    for (let i = 0; i < 60; i++) {
      const jitter = i % 2 ? 0.01 : -0.01
      raw.push(jitter)
      const [h] = s.apply([hand(0.4 + jitter)], 1000 + i * 50)
      out.push(h!.points[0]!.x - 0.4)
    }
    const tailRaw = std(raw.slice(20))
    const tailOut = std(out.slice(20))
    expect(tailOut).toBeLessThan(tailRaw * 0.5)
  })

  it('follows a real movement closely (no visible rubber band)', () => {
    const s = new LandmarkSmoother()
    s.apply([hand(0.2)], 1000)
    let last = 0
    // A hand sweeping 0.2 → 0.7 in half a second, at 20 fps.
    for (let i = 1; i <= 10; i++) {
      const t = 1000 + i * 50
      const x = 0.2 + (0.5 * i) / 10
      const [h] = s.apply([hand(x)], t)
      last = h!.points[0]!.x
    }
    expect(Math.abs(last - 0.7)).toBeLessThan(0.06)
  })

  it('keeps the two hands apart', () => {
    const s = new LandmarkSmoother()
    for (let i = 0; i < 20; i++) {
      s.apply([hand(0.2, 0.5, 'Left'), hand(0.75, 0.5, 'Right')], 1000 + i * 50)
    }
    // Now only the left hand moves fast; the right hand must stay where it was.
    for (let i = 1; i <= 10; i++) {
      const [l, r] = s.apply([hand(0.2 + i * 0.05, 0.5, 'Left'), hand(0.75, 0.5, 'Right')], 2000 + i * 50)
      expect(Math.abs(r!.points[0]!.x - 0.75)).toBeLessThan(0.01)
      expect(l!.points[0]!.x).toBeGreaterThan(0.2)
    }
  })

  it('starts fresh when a hand comes back somewhere else', () => {
    const s = new LandmarkSmoother()
    s.apply([hand(0.2)], 1000)
    const [h] = s.apply([hand(0.8)], 1000 + 900)
    expect(Math.abs(h!.points[0]!.x - 0.8)).toBeLessThan(0.02)
  })

  it('passes score and handedness through', () => {
    const s = new LandmarkSmoother()
    const [h] = s.apply([hand(0.5, 0.5, 'Left', 0.77)], 1000)
    expect(h!.score).toBe(0.77)
    expect(h!.handedness).toBe('Left')
    expect(h!.points).toHaveLength(21)
  })
})
