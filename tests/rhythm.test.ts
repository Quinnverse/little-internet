import { describe, expect, it } from 'vitest'
import { MAX_LEVEL, TEMPOS, WINDOWS, beatMs, beatPhase, grade, offsetToBeat, press, startRhythm } from '../src/core/rhythm.ts'

describe('rhythm: the beat comes from the clock', () => {
  it('two devices with the same clock agree on the phase, whatever else they do', () => {
    const t = 1_795_900_123_456
    for (const bpm of Object.values(TEMPOS)) expect(beatPhase(t, bpm)).toBe(beatPhase(t, bpm))
  })

  it('the phase is 0 on a beat and rises to 1 before the next', () => {
    const p = beatMs(80)
    expect(beatPhase(p * 1000, 80)).toBeCloseTo(0, 6)
    expect(beatPhase(p * 1000 + p / 2, 80)).toBeCloseTo(0.5, 6)
    expect(beatPhase(p * 1000 + p - 1, 80)).toBeGreaterThan(0.99)
  })

  it('works for times before the epoch too (a device with a strange clock does not break it)', () => {
    const p = beatMs(60)
    expect(beatPhase(-p / 2, 60)).toBeCloseTo(0.5, 6)
    expect(Math.abs(offsetToBeat(-10, 60))).toBe(10)
  })

  it('offset is negative when early and positive when late, and never more than half a beat', () => {
    const p = beatMs(80)
    expect(offsetToBeat(p * 50 - 40, 80)).toBeCloseTo(-40, 6)
    expect(offsetToBeat(p * 50 + 40, 80)).toBeCloseTo(40, 6)
    for (let i = 0; i < 500; i++) expect(Math.abs(offsetToBeat(i * 37.7, 90))).toBeLessThanOrEqual(beatMs(90) / 2 + 1e-9)
  })

  it('grades by distance to the nearest beat, early or late', () => {
    const p = beatMs(80)
    const beat = p * 200
    expect(grade(beat, 80)).toBe('perfect')
    expect(grade(beat + WINDOWS.perfect, 80)).toBe('perfect')
    expect(grade(beat - WINDOWS.perfect, 80)).toBe('perfect')
    expect(grade(beat + WINDOWS.perfect + 20, 80)).toBe('good')
    expect(grade(beat - WINDOWS.good, 80)).toBe('good')
    expect(grade(beat + WINDOWS.good + 20, 80)).toBe('miss')
    expect(grade(beat + p / 2, 80)).toBe('miss')
  })

  it('the windows leave room on a slow tempo and never overlap on the fastest', () => {
    for (const bpm of Object.values(TEMPOS)) expect(WINDOWS.good * 2).toBeLessThan(beatMs(bpm))
  })
})

describe('rhythm: lighting the lawn has no way to fail', () => {
  it('perfect presses light one ring each, up to the top', () => {
    let r = startRhythm()
    for (let i = 0; i < MAX_LEVEL + 5; i++) r = press(r, 'perfect')
    expect(r.level).toBe(MAX_LEVEL)
  })

  it('good presses light a ring every second time', () => {
    let r = startRhythm()
    r = press(r, 'good')
    expect(r.level).toBe(0)
    r = press(r, 'good')
    expect(r.level).toBe(1)
  })

  it('a miss dims one ring, never more, and never below none', () => {
    let r = { level: 5, goods: 1 }
    r = press(r, 'miss')
    expect(r).toEqual({ level: 4, goods: 0 })
    expect(press(startRhythm(), 'miss').level).toBe(0)
  })

  it('a long run of misses can only take you back to a dark lawn, and playing again brings it back', () => {
    let r = { level: 3, goods: 0 }
    for (let i = 0; i < 20; i++) r = press(r, 'miss')
    expect(r.level).toBe(0)
    r = press(r, 'perfect')
    expect(r.level).toBe(1)
  })
})
