import { describe, expect, it } from 'vitest'
import { beatAt, clamp01, easeInOut, frameAtTime, interpolate, timeline } from '../src/core/composition.ts'

describe('composition frames', () => {
  it('interpolates inside a range and clamps outside it', () => {
    expect(interpolate(0, [0, 10], [0, 100])).toBe(0)
    expect(interpolate(5, [0, 10], [0, 100])).toBe(50)
    expect(interpolate(10, [0, 10], [0, 100])).toBe(100)
    expect(interpolate(99, [0, 10], [0, 100])).toBe(100)
    expect(interpolate(-9, [0, 10], [0, 100])).toBe(0)
    expect(interpolate(5, [3, 3], [7, 9])).toBe(9)
  })

  it('keeps easing inside 0..1', () => {
    expect(easeInOut(-1)).toBe(0)
    expect(easeInOut(0.5)).toBe(0.5)
    expect(easeInOut(2)).toBe(1)
    expect(clamp01(Number.NaN)).toBe(0)
  })

  it('lays scenes end to end without gaps', () => {
    const w = timeline([
      { id: 'town', frames: 30 },
      { id: 'house', frames: 60 },
      { id: 'key', frames: 30 },
    ])
    expect(w.map((s) => [s.start, s.end])).toEqual([
      [0, 30],
      [30, 90],
      [90, 120],
    ])
  })

  it('returns the same beat and progress for the same frame', () => {
    expect(beatAt(0, 126, 3)).toEqual({ index: 0, progress: 0, localFrame: 0 })
    expect(beatAt(63, 126, 3)).toEqual({ index: 0, progress: 0.5, localFrame: 63 })
    expect(beatAt(126, 126, 3)).toEqual({ index: 1, progress: 0, localFrame: 0 })
    expect(beatAt(9999, 126, 3)).toEqual({ index: 2, progress: 1, localFrame: 9999 - 252 })
  })

  it('turns elapsed time into an integer frame', () => {
    expect(frameAtTime(0, 30)).toBe(0)
    expect(frameAtTime(1000, 30)).toBe(30)
    expect(frameAtTime(1234, 30)).toBe(37)
    expect(frameAtTime(100, 0)).toBe(0) // invalid fps falls back to 1
  })
})
