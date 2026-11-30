/**
 * The little plant: pure logic, no storage, no DOM.
 *
 * Rules this file keeps:
 * - The owner's real time is the only source of truth. A plant has one date, `plantedAt`, and its stage is computed from the
 *   difference to "now". Nothing is counted, nothing is checked off.
 * - Time only moves a plant forward. Being away never hurts it; there is no wilting, no dying, no streak.
 * - The demo clock is an in-memory offset used for display only. It is never written anywhere.
 */
import type { Plant } from './schema.ts'

export type { Plant, CollectedFind, Growth } from './schema.ts'

const HOUR = 3_600_000
const DAY = 24 * HOUR

export type Clock = { now(): number }
export const realClock: Clock = { now: () => Date.now() }

/**
 * Stage thresholds, in hours of real time since planting. A stage begins at its threshold:
 *   0 seed     0 h  ≤ age < 12 h
 *   1 sprout   12 h ≤ age < 3 days
 *   2 small    3 d  ≤ age < 7 days
 *   3 leafy    7 d  ≤ age < 14 days
 *   4 blooming 14 d ≤ age (and stays there)
 */
export const STAGE_START_HOURS = [0, 12, 72, 168, 336] as const
export type Stage = 0 | 1 | 2 | 3 | 4
export const STAGE_COUNT = STAGE_START_HOURS.length
export const STAGE_KEYS = ['seed', 'sprout', 'small', 'leafy', 'blooming'] as const

export const STAGE_NOUN: Record<Stage, { en: string; zh: string }> = {
  0: { en: 'seed', zh: '种子' },
  1: { en: 'sprout', zh: '嫩芽' },
  2: { en: 'young plant', zh: '小苗' },
  3: { en: 'leafy plant', zh: '枝叶茂盛的植物' },
  4: { en: 'plant in bloom', zh: '正在开花的植物' },
}

export type Species = { id: string; en: string; zh: string; bloom: string; centre: string }
export const SPECIES: readonly Species[] = [
  { id: 'sunflower', en: 'Sunflower', zh: '向日葵', bloom: '#f6c343', centre: '#6b4423' },
  { id: 'lavender', en: 'Lavender', zh: '薰衣草', bloom: '#a78bda', centre: '#6d4fa3' },
  { id: 'daisy', en: 'Daisy', zh: '雏菊', bloom: '#fff4e0', centre: '#f0b429' },
  { id: 'poppy', en: 'Poppy', zh: '虞美人', bloom: '#e8604c', centre: '#3a2a2a' },
]
export const speciesOf = (id: string): Species => SPECIES.find((s) => s.id === id) ?? SPECIES[0]!

/** Milliseconds since planting. Never negative: a clock that is behind `plantedAt` (or a bad date) counts as zero. */
export function ageMs(plant: Pick<Plant, 'plantedAt'>, now: number): number {
  const t = Date.parse(plant.plantedAt)
  if (!Number.isFinite(t) || !Number.isFinite(now)) return 0
  return Math.max(0, now - t)
}

/** The stage at a moment. Monotonic in `now` (a later time never gives an earlier stage). */
export function stageAt(plant: Pick<Plant, 'plantedAt'>, now: number): Stage {
  const h = ageMs(plant, now) / HOUR
  let s = 0
  for (let i = 1; i < STAGE_START_HOURS.length; i++) if (h >= STAGE_START_HOURS[i]!) s = i
  return s as Stage
}

/**
 * The stage to show. The owner's last real visit (`lastSeen`) is a floor: if the clock has since been set back, the plant keeps
 * the stage it was already seen at instead of shrinking.
 */
export function shownStage(plant: Pick<Plant, 'plantedAt'>, now: number, lastSeen?: string): Stage {
  const seen = lastSeen ? Date.parse(lastSeen) : NaN
  const floor = Number.isFinite(seen) ? stageAt(plant, seen) : 0
  return Math.max(stageAt(plant, now), floor) as Stage
}

/** 0..1 progress to the next stage (1 once it is blooming). For a gentle progress hint only. */
export function stageProgress(plant: Pick<Plant, 'plantedAt'>, now: number): number {
  const s = stageAt(plant, now)
  if (s === 4) return 1
  const a = STAGE_START_HOURS[s]! * HOUR, b = STAGE_START_HOURS[s + 1]! * HOUR
  return Math.min(1, Math.max(0, (ageMs(plant, now) - a) / (b - a)))
}

/** The age in plain words, rounded DOWN so it is never more than the truth ("3 days" means at least three whole days). */
export function ageWords(ms: number, lang: 'en' | 'zh'): string {
  const zh = lang === 'zh'
  const m = Math.max(0, ms)
  if (m < HOUR) return zh ? '不到一小时' : 'less than an hour'
  if (m < DAY) { const h = Math.floor(m / HOUR); return zh ? `${h} 小时` : h === 1 ? '1 hour' : `${h} hours` }
  const d = Math.floor(m / DAY)
  if (d < 14) return zh ? `${d} 天` : d === 1 ? '1 day' : `${d} days`
  if (d < 60) { const w = Math.floor(d / 7); return zh ? `${w} 周` : `${w} weeks` }
  if (d < 730) { const mo = Math.floor(d / 30); return zh ? `${mo} 个月` : mo === 1 ? '1 month' : `${mo} months` }
  const y = Math.floor(d / 365)
  return zh ? `${y} 年` : `${y} years`
}

/**
 * A display-only clock that can be moved ahead, for the video and for testing. It lives in memory: it is not saved, it is not
 * written into `plantedAt` or any other stored field, and a reload resets it. The UI must label anything it drives "demo time".
 */
export class DemoClock implements Clock {
  private offset = 0
  private readonly listeners = new Set<() => void>()
  private readonly base: Clock
  constructor(base: Clock = realClock) { this.base = base }
  /** Moves the shown time ahead by whole days, up to a year in total. Going back is only done by `reset`. */
  advanceDays(days: number): void {
    if (!Number.isFinite(days) || days <= 0) return
    this.offset = Math.min(366 * DAY, this.offset + Math.floor(days) * DAY)
    this.emit()
  }
  reset(): void {
    if (this.offset === 0) return
    this.offset = 0
    this.emit()
  }
  get offsetDays(): number { return this.offset / DAY }
  get active(): boolean { return this.offset > 0 }
  now(): number { return this.base.now() + this.offset }
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  private emit() { for (const l of [...this.listeners]) l() }
}
export const demoClock = new DemoClock()

/**
 * What changed since the owner was last here: the one plant that moved furthest to a new stage, or null. Stage at `lastSeen`
 * vs stage now. Nothing is returned when nothing changed, on a first visit (no `lastSeen`), or when the clock is behind it.
 */
export function stageMovedSince(plants: readonly Plant[], lastSeen: string | undefined, now: number): { plant: Plant; from: Stage; to: Stage } | null {
  const seen = lastSeen ? Date.parse(lastSeen) : NaN
  if (!Number.isFinite(seen) || now <= seen) return null
  let best: { plant: Plant; from: Stage; to: Stage } | null = null
  for (const plant of plants) {
    const from = stageAt(plant, seen), to = stageAt(plant, now)
    if (to > from && (!best || to - from > best.to - best.from)) best = { plant, from, to }
  }
  return best
}

/** The one extra true line for the welcome-back moment, or null. */
export function returnLine(plants: readonly Plant[], lastSeen: string | undefined, now: number): { en: string; zh: string } | null {
  const m = stageMovedSince(plants, lastSeen, now)
  if (!m) return null
  const who = m.plant.name?.trim()
  const noun = STAGE_NOUN[m.to]
  return {
    en: who ? `Since you were last here, ${who} has grown into a ${noun.en}.` : `Since you were last here, your plant has grown into a ${noun.en}.`,
    zh: who ? `你上次来过之后，${who}长成了${noun.zh}。` : `你上次来过之后，你的植物长成了${noun.zh}。`,
  }
}
