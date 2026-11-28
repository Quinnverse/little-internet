/**
 * The beat on the exercise lawn.
 *
 * The beat comes from the wall clock (`Date.now()`), so everyone on the lawn is on the same beat without sending anything,
 * and it can be checked: the same time gives the same phase on any device. Pressing on the beat lights the lawn's rings one
 * by one. There is no score table, no timer and no way to fail: a press that misses only lets the light dim by one ring.
 *
 * Pure: no DOM, no clock except the time it is given.
 */

export const TEMPOS = { slow: 60, easy: 80, brisk: 100 } as const
export type Tempo = keyof typeof TEMPOS

/** Rings on the lawn that can be lit. */
export const MAX_LEVEL = 8

/** Half-width of the windows around the beat, in ms. Wide on purpose: this is for moving along, not for being right. */
export const WINDOWS = { perfect: 90, good: 190 } as const

export type Grade = 'perfect' | 'good' | 'miss'

export const beatMs = (bpm: number) => 60000 / bpm

/** 0 right after a beat, rising to just under 1 right before the next. */
export function beatPhase(nowMs: number, bpm: number): number {
  const p = beatMs(bpm)
  return (((nowMs % p) + p) % p) / p
}

/** Signed distance in ms to the nearest beat: negative means early, positive means late. */
export function offsetToBeat(nowMs: number, bpm: number): number {
  const p = beatMs(bpm)
  const m = ((nowMs % p) + p) % p
  return m <= p / 2 ? m : m - p
}

export function grade(nowMs: number, bpm: number): Grade {
  const d = Math.abs(offsetToBeat(nowMs, bpm))
  return d <= WINDOWS.perfect ? 'perfect' : d <= WINDOWS.good ? 'good' : 'miss'
}

/** What a press does to the number of lit rings. A perfect press lights one; a good one lights one every other time. */
export type Rhythm = { level: number; goods: number }
export const startRhythm = (): Rhythm => ({ level: 0, goods: 0 })

export function press(r: Rhythm, g: Grade): Rhythm {
  if (g === 'perfect') return { level: Math.min(MAX_LEVEL, r.level + 1), goods: 0 }
  if (g === 'good') {
    const goods = r.goods + 1
    return goods >= 2 ? { level: Math.min(MAX_LEVEL, r.level + 1), goods: 0 } : { level: r.level, goods }
  }
  return { level: Math.max(0, r.level - 1), goods: 0 }
}
