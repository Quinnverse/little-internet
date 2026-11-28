/**
 * The world clock: the one place that decides what time it is *inside the home*.
 *
 * Before this existed the HUD clock, the 3D light and the Settings chips each worked it out on their
 * own from different fields (`privateHome.period` and `room.light`), so a home could show "15:10
 * afternoon" over a night window. Everything that shows or reacts to time of day now asks here.
 *
 * Pure and DOM-free. The only thing it reads from the outside is the `now` it is given.
 */

export type Period = 'morning' | 'afternoon' | 'dusk' | 'midnight'
/** What the owner chose. `auto` follows the local clock of whoever is looking. */
export type PeriodSetting = Period | 'auto'
export type LightSetting = 'auto' | 'day' | 'night'

/** The clock face a pinned period shows. Fixed so a pinned room never reads like a different time of day. */
export const PERIOD_CLOCK: Record<Period, { hour: number; minute: number }> = {
  morning: { hour: 7, minute: 12 },
  afternoon: { hour: 14, minute: 12 },
  dusk: { hour: 18, minute: 12 },
  midnight: { hour: 23, minute: 40 },
}

/** Which part of the day an hour belongs to. One definition for the HUD, the light and the window. */
export function periodOfHour(hour: number): Period {
  if (hour >= 5 && hour < 10) return 'morning'
  if (hour >= 10 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 20) return 'dusk'
  return 'midnight'
}

/**
 * Resolves the two stored fields into one setting.
 *
 * A pinned `period` wins. `auto` (or no period) defers to the older `room.light` so a home that only
 * ever said `light: 'night'` (the demos, public visitors, the Decorate chips) is still a night home.
 */
export function effectivePeriod(period: string | undefined, light: LightSetting | string | undefined): PeriodSetting {
  if (period === 'morning' || period === 'afternoon' || period === 'dusk' || period === 'midnight') return period
  if (light === 'night') return 'midnight'
  if (light === 'day') return 'afternoon'
  return 'auto'
}

export type WorldTime = {
  hour: number
  minute: number
  period: Period
  isNight: boolean
  /** `local` follows the real clock; `pinned` was chosen by the owner or the home. */
  source: 'local' | 'pinned'
}

export function worldTime(setting: PeriodSetting, now: Date): WorldTime {
  if (setting === 'auto') {
    const hour = now.getHours()
    const period = periodOfHour(hour)
    return { hour, minute: now.getMinutes(), period, isNight: period === 'midnight', source: 'local' }
  }
  const { hour, minute } = PERIOD_CLOCK[setting]
  return { hour, minute, period: setting, isNight: setting === 'midnight', source: 'pinned' }
}

/** Convenience for callers that hold the raw stored fields. */
export function worldTimeOf(period: string | undefined, light: LightSetting | string | undefined, now: Date): WorldTime {
  return worldTime(effectivePeriod(period, light), now)
}

const ZH = ['深夜', '深夜', '深夜', '深夜', '深夜', '清晨', '清晨', '清晨', '上午', '上午', '上午', '上午', '正午', '午后', '午后', '午后', '午后', '黄昏', '黄昏', '黄昏', '夜里', '夜里', '夜里', '深夜']
const EN = ['late night', 'late night', 'late night', 'late night', 'late night', 'early morning', 'early morning', 'early morning', 'morning', 'morning', 'morning', 'morning', 'noon', 'afternoon', 'afternoon', 'afternoon', 'afternoon', 'dusk', 'dusk', 'dusk', 'evening', 'evening', 'evening', 'late night']

/** "21:40 · evening" says more than "21:40". */
export function dayPart(hour: number, zh: boolean): string {
  const h = Math.min(23, Math.max(0, Math.floor(hour)))
  return (zh ? ZH : EN)[h]!
}

/** "HH:MM", 24h, no locale surprises. */
export function formatClock(t: Pick<WorldTime, 'hour' | 'minute'>): string {
  return `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`
}
