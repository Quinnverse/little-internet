import { describe, expect, it } from 'vitest'
import { ageMs, ageWords, DemoClock, returnLine, shownStage, stageAt, stageMovedSince, stageProgress, STAGE_START_HOURS, type Clock } from '../src/growth/growth.ts'
import type { Plant } from '../src/growth/schema.ts'

const H = 3_600_000, D = 24 * H
const T0 = Date.UTC(2026, 5, 1, 9, 0, 0)
const plant = (over: Partial<Plant> = {}): Plant => ({ id: 'p1', species: 'sunflower', plantedAt: new Date(T0).toISOString(), ...over })
const fixed = (t: number): Clock => ({ now: () => t })

describe('stage thresholds (real elapsed time since plantedAt)', () => {
  it('documents the thresholds in hours: 0, 12, 72, 168, 336', () => {
    expect([...STAGE_START_HOURS]).toEqual([0, 12, 72, 168, 336])
  })
  it('starts as a seed and moves exactly at each threshold', () => {
    const p = plant()
    expect(stageAt(p, T0)).toBe(0)
    expect(stageAt(p, T0 + 12 * H - 1)).toBe(0)
    expect(stageAt(p, T0 + 12 * H)).toBe(1)
    expect(stageAt(p, T0 + 3 * D - 1)).toBe(1)
    expect(stageAt(p, T0 + 3 * D)).toBe(2)
    expect(stageAt(p, T0 + 7 * D - 1)).toBe(2)
    expect(stageAt(p, T0 + 7 * D)).toBe(3)
    expect(stageAt(p, T0 + 14 * D - 1)).toBe(3)
    expect(stageAt(p, T0 + 14 * D)).toBe(4)
  })
  it('stays in bloom for any amount of time: it never dies, wilts or resets', () => {
    for (const days of [15, 100, 3650, 100000]) expect(stageAt(plant(), T0 + days * D)).toBe(4)
  })
  it('is monotonic: a later time never gives an earlier stage', () => {
    const p = plant()
    let last = -1
    for (let t = T0 - 5 * D; t < T0 + 40 * D; t += 37 * 60_000) {
      const s = stageAt(p, t)
      expect(s).toBeGreaterThanOrEqual(last)
      last = s
    }
  })
  it('a long absence is just a later time: the plant is further along, not worse', () => {
    expect(stageAt(plant(), T0 + 400 * D)).toBeGreaterThanOrEqual(stageAt(plant(), T0 + 2 * D))
  })
})

describe('a clock that goes backwards', () => {
  it('age is clamped at zero and the stage is a seed, never negative or undefined', () => {
    const p = plant()
    expect(ageMs(p, T0 - 10 * D)).toBe(0)
    expect(stageAt(p, T0 - 10 * D)).toBe(0)
    expect(stageProgress(p, T0 - 10 * D)).toBe(0)
  })
  it('garbage dates or times do not throw or produce NaN', () => {
    expect(stageAt(plant({ plantedAt: 'nonsense' }), T0)).toBe(0)
    expect(stageAt(plant(), Number.NaN)).toBe(0)
    expect(ageMs(plant(), Infinity)).toBe(0)
  })
  it('the last real visit is a floor, so a clock set back after a visit does not shrink the plant', () => {
    const p = plant()
    const seen = new Date(T0 + 20 * D).toISOString()
    expect(stageAt(p, T0 + 1 * D)).toBe(1)
    expect(shownStage(p, T0 + 1 * D, seen)).toBe(4)
    expect(shownStage(p, T0 + 1 * D, undefined)).toBe(1)
    expect(shownStage(p, T0 + 30 * D, seen)).toBe(4)
  })
  it('progress to the next stage stays within 0..1', () => {
    for (const t of [T0 - D, T0, T0 + 5 * H, T0 + 2 * D, T0 + 9 * D, T0 + 99 * D]) {
      const v = stageProgress(plant(), t)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })
})

describe('age in plain words is never more than the truth', () => {
  it('rounds down', () => {
    expect(ageWords(30 * 60_000, 'en')).toBe('less than an hour')
    expect(ageWords(5 * H + 59 * 60_000, 'en')).toBe('5 hours')
    expect(ageWords(1 * D + 23 * H, 'en')).toBe('1 day')
    expect(ageWords(3 * D + 23 * H, 'en')).toBe('3 days')
    expect(ageWords(15 * D, 'en')).toBe('2 weeks')
    expect(ageWords(90 * D, 'en')).toBe('3 months')
    expect(ageWords(800 * D, 'en')).toBe('2 years')
    expect(ageWords(3 * D, 'zh')).toBe('3 天')
    expect(ageWords(-5, 'en')).toBe('less than an hour')
  })
})

describe('clock abstraction and the demo clock', () => {
  it('stage is computed from an injected clock', () => {
    const p = plant()
    expect(stageAt(p, fixed(T0 + 8 * D).now())).toBe(3)
  })
  it('the demo clock moves display time ahead in whole days, resets, and is capped', () => {
    const c = new DemoClock(fixed(T0))
    expect(c.active).toBe(false)
    expect(c.now()).toBe(T0)
    c.advanceDays(1)
    c.advanceDays(3)
    expect(c.offsetDays).toBe(4)
    expect(c.now()).toBe(T0 + 4 * D)
    c.advanceDays(-5); c.advanceDays(Number.NaN); c.advanceDays(0)
    expect(c.offsetDays).toBe(4)
    c.advanceDays(100000)
    expect(c.offsetDays).toBe(366)
    c.reset()
    expect(c.active).toBe(false)
    expect(c.now()).toBe(T0)
  })
  it('notifies subscribers on change only', () => {
    const c = new DemoClock(fixed(T0))
    let n = 0
    const off = c.subscribe(() => n++)
    c.reset(); expect(n).toBe(0)
    c.advanceDays(1); c.reset(); expect(n).toBe(2)
    off(); c.advanceDays(1); expect(n).toBe(2)
  })
  it('using the demo clock never changes stored data', () => {
    const plants = [plant(), plant({ id: 'p2', name: 'Mint', plantedAt: new Date(T0 + D).toISOString() })]
    const before = JSON.stringify(plants)
    const frozen = structuredClone(plants)
    const c = new DemoClock(fixed(T0 + 2 * D))
    for (const days of [1, 3, 7]) {
      c.advanceDays(days)
      for (const p of plants) { stageAt(p, c.now()); shownStage(p, c.now()); stageProgress(p, c.now()) }
      returnLine(plants, new Date(T0).toISOString(), c.now())
    }
    c.reset()
    expect(JSON.stringify(plants)).toBe(before)
    expect(plants).toEqual(frozen)
  })
})

describe('what moved since the last visit', () => {
  const planted = plant()
  const seen = (ms: number) => new Date(ms).toISOString()
  it('says nothing when nothing changed, on a first visit, or when the clock is behind the last visit', () => {
    expect(stageMovedSince([planted], seen(T0 + 1 * D), T0 + 2 * D)).toBeNull()
    expect(stageMovedSince([planted], undefined, T0 + 20 * D)).toBeNull()
    expect(stageMovedSince([planted], seen(T0 + 5 * D), T0 + 1 * D)).toBeNull()
    expect(returnLine([], seen(T0), T0 + 30 * D)).toBeNull()
    expect(returnLine([planted], seen(T0 + 15 * D), T0 + 99 * D)).toBeNull()
  })
  it('reports the furthest move, as one true line', () => {
    const m = stageMovedSince([planted], seen(T0 + 1 * H), T0 + 8 * D)
    expect(m).toMatchObject({ from: 0, to: 3 })
    const line = returnLine([planted], seen(T0 + 1 * H), T0 + 8 * D)!
    expect(line.en).toBe('Since you were last here, your plant has grown into a leafy plant.')
    expect(line.zh).toContain('长成了')
  })
  it('uses the name when there is one, and never mentions anyone else or a missed day', () => {
    const l = returnLine([plant({ name: 'Mint' })], seen(T0), T0 + 4 * D)!
    expect(l.en).toBe('Since you were last here, Mint has grown into a young plant.')
    for (const bad of ['friend', 'visitor', 'someone', 'neighbo', 'streak', 'missed', 'died', 'wilt', 'lost']) expect(l.en.toLowerCase()).not.toContain(bad)
  })
})
