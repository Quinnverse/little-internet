import { z } from 'zod'

/**
 * Moments: the part of a home that keeps time. Three small things, all local and all private —
 *   calendar: the days that matter (a birthday, the day you moved in), counted down honestly;
 *   rites:    small rituals you can do again and again (light a candle, open the window), each one
 *             remembering the days you actually did it;
 *   reels:    the shelf of films, tapes and songs you keep, each with the note you wrote on it.
 *
 * None of this is published: the website projection never reads it. A moment is for the owner,
 * the way a note on a corkboard is.
 */

const id = z.string().min(1).max(64)
const DAY = /^\d{4}-\d{2}-\d{2}$/
const day = z.string().regex(DAY, 'expected YYYY-MM-DD')

export const RITE_KINDS = ['candle', 'tea', 'window', 'record', 'bath', 'letter'] as const
export type RiteKind = (typeof RITE_KINDS)[number]

export const REEL_KINDS = ['film', 'tape', 'song'] as const
export type ReelKind = (typeof REEL_KINDS)[number]

const CalendarSchema = z.object({
  id,
  title: z.string().trim().min(1).max(60),
  /** The first occurrence. A yearly day is re-read against this month and day every year. */
  date: day,
  yearly: z.boolean().default(true),
  note: z.string().max(280).default(''),
})

const RiteSchema = z.object({
  id,
  kind: z.enum(RITE_KINDS),
  note: z.string().max(140).default(''),
  /** Local days (YYYY-MM-DD) on which this rite was really done. Kept newest-last, at most 120. */
  days: z.array(day).max(120).default([]),
})

const ReelSchema = z.object({
  id,
  title: z.string().trim().min(1).max(60),
  kind: z.enum(REEL_KINDS).default('film'),
  note: z.string().max(400).default(''),
  /** Where the cover sits on the shelf, in degrees. A gradient, not a poster: nothing is copied. */
  hue: z.number().int().min(0).max(359).default(28),
})

export const MomentsSchema = z.object({
  calendar: z.array(CalendarSchema).max(120).default([]),
  rites: z.array(RiteSchema).max(12).default([]),
  reels: z.array(ReelSchema).max(200).default([]),
})

export type CalendarDay = z.infer<typeof CalendarSchema>
export type Rite = z.infer<typeof RiteSchema>
export type Reel = z.infer<typeof ReelSchema>
export type Moments = z.infer<typeof MomentsSchema>

export const EMPTY_MOMENTS: Moments = { calendar: [], rites: [], reels: [] }

/** A save from before moments existed loads with an empty shelf, never with a crash. */
export function migrateMoments(input: unknown): Moments {
  if (!input || typeof input !== 'object') return { calendar: [], rites: [], reels: [] }
  return input as Moments
}

export function newId(prefix = 'm'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${rand}`
}

// ------------------------------------------------------------------ time

const DAY_MS = 86_400_000
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** Local calendar day as YYYY-MM-DD. Never UTC: a birthday is a local day. */
export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/**
 * How many days from today until a day's next occurrence. 0 means today, negative only for a
 * one-off day already past. Yearly days roll to next year on their own.
 */
export function daysUntil(date: string, today = new Date(), yearly = true): number {
  const parts = date.split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return Number.NaN
  const [y, m, d] = parts as [number, number, number]
  const from = startOfDay(today)
  let target = new Date(y, m - 1, d).getTime()
  if (yearly) {
    const thisYear = new Date(today.getFullYear(), m - 1, d).getTime()
    target = thisYear >= from ? thisYear : new Date(today.getFullYear() + 1, m - 1, d).getTime()
  }
  return Math.round((target - from) / DAY_MS)
}

/** The days that still matter, soonest first. A one-off day in the past is left out. */
export function upcoming(calendar: readonly CalendarDay[], today = new Date(), limit = 3): { day: CalendarDay; inDays: number }[] {
  return calendar
    .map((day) => ({ day, inDays: daysUntil(day.date, today, day.yearly) }))
    .filter((x) => Number.isFinite(x.inDays) && x.inDays >= 0)
    .sort((a, b) => a.inDays - b.inDays || a.day.title.localeCompare(b.day.title))
    .slice(0, limit)
}

/** The next day that matters, or null when the calendar is empty. */
export function nextMoment(calendar: readonly CalendarDay[], today = new Date()): { day: CalendarDay; inDays: number } | null {
  return upcoming(calendar, today, 1)[0] ?? null
}

/** Every day, annotated, for the full list: what is still ahead comes first, soonest at the top;
 *  days already past sit at the bottom, most recent first. */
export function annotate(calendar: readonly CalendarDay[], today = new Date()): { day: CalendarDay; inDays: number }[] {
  return calendar
    .map((day) => ({ day, inDays: daysUntil(day.date, today, day.yearly) }))
    .sort((a, b) => {
      const av = a.inDays
      const bv = b.inDays
      if (!Number.isFinite(av)) return 1
      if (!Number.isFinite(bv)) return -1
      const aPast = av < 0
      const bPast = bv < 0
      if (aPast !== bPast) return aPast ? 1 : -1
      return aPast ? bv - av : av - bv
    })
}

// ------------------------------------------------------------------ calendar ops

export function addDay(list: readonly CalendarDay[], input: { title: string; date: string; yearly?: boolean; note?: string }): CalendarDay[] {
  const entry: CalendarDay = {
    id: newId('day'),
    title: input.title.trim(),
    date: input.date,
    yearly: input.yearly ?? true,
    note: (input.note ?? '').trim(),
  }
  return [...list, entry]
}

export function removeDay(list: readonly CalendarDay[], idToRemove: string): CalendarDay[] {
  return list.filter((d) => d.id !== idToRemove)
}

export function editDay(list: readonly CalendarDay[], idToEdit: string, patch: Partial<Omit<CalendarDay, 'id'>>): CalendarDay[] {
  return list.map((d) => (d.id === idToEdit ? { ...d, ...patch } : d))
}

// ------------------------------------------------------------------ rites

/** A rite you have not made yours yet is offered, not forced: the shelf starts with all six. */
export function defaultRites(): Rite[] {
  return RITE_KINDS.map((kind) => ({ id: `rite-${kind}`, kind, note: '', days: [] }))
}

export function riteDoneOn(rite: Rite, key = todayKey()): boolean {
  return rite.days.includes(key)
}

export function toggleRite(rite: Rite, key = todayKey()): Rite {
  const has = rite.days.includes(key)
  const days = has ? rite.days.filter((d) => d !== key) : [...rite.days, key].slice(-120)
  return { ...rite, days }
}

export function toggleRiteIn(list: readonly Rite[], idToToggle: string, key = todayKey()): Rite[] {
  return list.map((r) => (r.id === idToToggle ? toggleRite(r, key) : r))
}

export function setRiteNote(list: readonly Rite[], idToEdit: string, note: string): Rite[] {
  return list.map((r) => (r.id === idToEdit ? { ...r, note: note.slice(0, 140) } : r))
}

/** How many of the last `days` local days had at least one rite done. Used for the quiet streak line. */
export function riteDaysThisWeek(rites: readonly Rite[], today = new Date()): number {
  const keys = new Set<string>()
  for (const r of rites) for (const d of r.days) keys.add(d)
  let n = 0
  for (let i = 0; i < 7; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
    if (keys.has(todayKey(d))) n++
  }
  return n
}

// ------------------------------------------------------------------ reels

const REEL_HUES = [18, 34, 48, 128, 168, 196, 218, 262, 292, 330]

export function addReel(list: readonly Reel[], input: { title: string; kind?: ReelKind; note?: string }): Reel[] {
  const reel: Reel = {
    id: newId('reel'),
    title: input.title.trim(),
    kind: input.kind ?? 'film',
    note: (input.note ?? '').trim(),
    hue: REEL_HUES[list.length % REEL_HUES.length]!,
  }
  return [...list, reel]
}

export function removeReel(list: readonly Reel[], idToRemove: string): Reel[] {
  return list.filter((r) => r.id !== idToRemove)
}

export function setReelNote(list: readonly Reel[], idToEdit: string, note: string): Reel[] {
  return list.map((r) => (r.id === idToEdit ? { ...r, note: note.slice(0, 400) } : r))
}
