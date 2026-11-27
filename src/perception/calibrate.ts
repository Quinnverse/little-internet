/**
 * Calibration, as arithmetic.
 *
 * The guide can only say "this line lit up once". Calibration answers a different question: on *this* hand, in
 * *this* light, how often does each gesture actually come through? Two numbers per gesture are enough — how many
 * times it fired, and how many times you tried and it did not. Nothing is inferred: every count here comes from a
 * real recogniser event or from the owner saying "that one didn't work".
 *
 * Kept on this device, like the guide and the tuning. Never part of a project, never sent anywhere.
 */
import { GESTURES } from './types.ts'

/** The four discrete gestures plus the pinch that becomes the pen. */
export const CALIB_KINDS = [...GESTURES, 'pinch'] as const
export type CalibKind = (typeof CALIB_KINDS)[number]

/** The order a person would try them in, easiest first. Same set as CALIB_KINDS, only gentler to read. */
export const CALIB_ORDER: readonly CalibKind[] = ['wave', 'open_palm', 'thumbs_up', 'heart', 'pinch']

export type Tally = {
  /** Times the recogniser really fired this gesture. */
  fired: number
  /** Times the owner tried it and nothing happened. */
  missed: number
  /** Fires the owner disowned within a few seconds: "that one was not me". Always a subset of `fired`. */
  noise: number
  /** Best confidence seen, 0..1. */
  best: number
  /** Sum of confidences, for the average. */
  sum: number
}

export type Calibration = Record<CalibKind, Tally>

const ZERO: Tally = { fired: 0, missed: 0, noise: 0, best: 0, sum: 0 }

export const NEW_CALIBRATION: Calibration = Object.fromEntries(CALIB_KINDS.map((k) => [k, ZERO])) as Calibration

/** Which row an event belongs to, or null for the events that are not gestures. */
export function kindOfEvent(eventType: string): CalibKind | null {
  if (eventType === 'pinch_start') return 'pinch'
  return (CALIB_KINDS as readonly string[]).includes(eventType) ? (eventType as CalibKind) : null
}

/** One real detection. Confidence is clamped, because a broken tracker must not poison the average. */
export function record(cal: Calibration, kind: CalibKind, confidence: number): Calibration {
  const c = Math.min(1, Math.max(0, Number.isFinite(confidence) ? confidence : 0))
  const t = cal[kind]
  return { ...cal, [kind]: { ...t, fired: t.fired + 1, best: Math.max(t.best, c), sum: t.sum + c } }
}

/** "I did it and nothing happened." A miss is evidence too, so it counts against the rate. */
export function recordMiss(cal: Calibration, kind: CalibKind): Calibration {
  return { ...cal, [kind]: { ...cal[kind], missed: cal[kind].missed + 1 } }
}

/** Fires the owner stands behind: what fired, minus what they disowned. Never negative. */
export function good(t: Tally): number {
  return Math.max(0, t.fired - t.noise)
}

/**
 * "That one was not me." Taken back from the fires, never from thin air: a disowned fire has to be a fire. It
 * lowers both the precision (fewer of the fires were real) and the recall (it was not actually a successful try).
 */
export function recordNoise(cal: Calibration, kind: CalibKind): Calibration {
  const t = cal[kind]
  if (t.fired <= t.noise) return cal
  return { ...cal, [kind]: { ...t, noise: t.noise + 1 } }
}

/** Recall, in plain words: when you tried it, how often did it come? Disowned fires do not count as a try. */
export function rate(t: Tally): number | null {
  const ok = good(t)
  const tries = ok + t.missed
  return tries === 0 ? null : ok / tries
}

/** Precision: when it fired, how often was that really you? Null until something fired. */
export function precision(t: Tally): number | null {
  return t.fired === 0 ? null : good(t) / t.fired
}

export function average(t: Tally): number | null {
  return t.fired === 0 ? null : t.sum / t.fired
}

/** How much of the vocabulary has been tried at least once. */
export function coverage(cal: Calibration): { tried: number; total: number; fired: number; missed: number; noise: number } {
  let tried = 0
  let fired = 0
  let missed = 0
  let noise = 0
  for (const k of CALIB_KINDS) {
    const t = cal[k]
    if (t.fired + t.missed > 0) tried++
    fired += t.fired
    missed += t.missed
    noise += Math.min(t.noise, t.fired)
  }
  return { tried, total: CALIB_KINDS.length, fired, missed, noise }
}

/** Restores saved counts without trusting them: anything absurd collapses to zero. */
export function readCalibration(raw: unknown): Calibration {
  const out = { ...NEW_CALIBRATION }
  if (!raw || typeof raw !== 'object') return out
  const o = raw as Record<string, unknown>
  const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(1e6, Math.floor(v)) : 0)
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(1e7, v) : 0)
  const frac = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(1, v) : 0)
  for (const k of CALIB_KINDS) {
    const t = o[k] as Partial<Tally> | undefined
    if (!t || typeof t !== 'object') continue
    const fired = int(t.fired)
    out[k] = { fired, missed: int(t.missed), noise: Math.min(int(t.noise), fired), best: frac(t.best), sum: num(t.sum) }
  }
  return out
}
