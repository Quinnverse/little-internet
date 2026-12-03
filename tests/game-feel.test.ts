import { describe, expect, it } from 'vitest'
import { chargedVoices } from '../src/gesture/sound.ts'
import { heartOutline, heartSchedule, rocketReach, rocketSpeedFor, swirlFor } from '../src/gesture/feel.ts'

describe('rocket: ease out, arrives where it was thrown', () => {
  it('with drag the start speed is higher, and distance covered in the flight equals the target', () => {
    const D = 7, dur = 0.55, drag = 0.35
    const v0 = rocketSpeedFor(D, dur, drag)
    expect(v0).toBeGreaterThan(D / dur)
    expect(v0 * rocketReach(dur, drag)).toBeCloseTo(D, 6)
  })
  it('no drag degrades to a straight line', () => {
    expect(rocketSpeedFor(5, 0.5, 0)).toBeCloseTo(10, 9)
    expect(rocketReach(0.5, 0)).toBeCloseTo(0.5, 9)
  })
  it('is safe for zero or negative durations', () => {
    expect(Number.isFinite(rocketSpeedFor(3, 0, 0.35))).toBe(true)
    expect(Number.isFinite(rocketReach(-1, 0.35))).toBe(true)
  })
})

describe('fist swirl', () => {
  it('grows with the hold, stays bounded, and is monotonic', () => {
    let prev = swirlFor(0, false)
    for (let l = 0.05; l <= 1.0001; l += 0.05) {
      const s = swirlFor(l, false)
      expect(s.ringRadius).toBeGreaterThanOrEqual(prev.ringRadius)
      expect(s.ringCount).toBeGreaterThanOrEqual(prev.ringCount)
      expect(s.inflowRadius).toBeLessThanOrEqual(prev.inflowRadius)
      expect(s.whiten).toBeGreaterThanOrEqual(prev.whiten)
      prev = s
    }
    const full = swirlFor(1, false)
    expect(full.inflow + full.ringCount).toBeLessThan(40)
  })
  it('clamps out-of-range and NaN levels', () => {
    expect(swirlFor(-3, false)).toEqual(swirlFor(0, false))
    expect(swirlFor(9, false)).toEqual(swirlFor(1, false))
    expect(Number.isFinite(swirlFor(NaN, false).ringRadius)).toBe(true)
  })
  it('reduced motion has no ring and fewer particles', () => {
    const r = swirlFor(1, true), n = swirlFor(1, false)
    expect(r.ringCount).toBe(0)
    expect(r.inflow).toBeLessThan(n.inflow)
  })
})

describe('heart draws itself', () => {
  it('outline is closed, symmetric-ish and ordered in time', () => {
    const pts = heartOutline(120)
    expect(pts).toHaveLength(120)
    const xs = pts.map((p) => p.x)
    expect(Math.min(...xs)).toBeCloseTo(-Math.max(...xs), 0)
    const sched = heartSchedule(120, false)
    expect(sched[0]).toBeLessThan(0.02)
    for (let i = 1; i < sched.length; i++) expect(sched[i]).toBeGreaterThanOrEqual(sched[i - 1]!)
    expect(sched.at(-1)!).toBeLessThanOrEqual(0.8 + 1e-9)
  })
  it('reduced motion shows the whole heart almost at once', () => {
    expect(Math.max(...heartSchedule(70, true))).toBeLessThan(0.25)
  })
})

describe('charged cue', () => {
  it('is short, quiet and softer under reduced motion', () => {
    const n = chargedVoices(false), r = chargedVoices(true)
    expect(n.length).toBeGreaterThan(0)
    for (const v of n) { expect('dur' in v ? v.dur : 0).toBeLessThan(0.8); expect(v.peak).toBeLessThan(0.05) }
    expect(Math.max(...r.map((v) => v.peak))).toBeLessThanOrEqual(Math.max(...n.map((v) => v.peak)))
  })
})
