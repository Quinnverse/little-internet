/**
 * Daily finds: one small thing turns up each local calendar day, the same thing for the same date and home, with no network.
 *
 * Gentle on purpose: a day you did not open the app is simply gone. There is no catch-up, no counter, no streak, and only
 * today's find can be kept. Each date's find can be kept once.
 */
import type { MemoryKind } from '../core/room.ts'
import type { CollectedFind } from './schema.ts'

export type FindItem = {
  id: string
  kind: MemoryKind
  en: string
  zh: string
  /** A short line about the object itself. It describes the thing, never anything the owner or anyone else did. */
  flavourEn: string
  flavourZh: string
  /** "a smooth stone": for sentences. */
  phraseEn: string
}

export const FINDS: readonly FindItem[] = [
  { id: 'smooth-stone', kind: 'shell', en: 'Smooth stone', zh: '光滑的石头', phraseEn: 'a smooth stone', flavourEn: 'A smooth grey stone, pleasant to hold.', flavourZh: '一块光滑的灰石头，握在手里很舒服。' },
  { id: 'seed-pod', kind: 'flower', en: 'Seed pod', zh: '种子荚', phraseEn: 'a seed pod', flavourEn: 'A dry little pod that rattles when shaken.', flavourZh: '一个干干的小荚，一摇就沙沙响。' },
  { id: 'feather', kind: 'book', en: 'Feather', zh: '羽毛', phraseEn: 'a feather', flavourEn: 'A light feather, a bit soft at the tip.', flavourZh: '一根很轻的羽毛，尖端软软的。' },
  { id: 'sea-glass', kind: 'shell', en: 'Sea glass', zh: '海玻璃', phraseEn: 'a piece of sea glass', flavourEn: 'A frosted green piece of glass with worn edges.', flavourZh: '一片磨砂的绿色玻璃，边角被磨圆了。' },
  { id: 'pressed-leaf', kind: 'postcard', en: 'Pressed leaf', zh: '压平的叶子', phraseEn: 'a pressed leaf', flavourEn: 'A flat leaf with every vein still showing.', flavourZh: '一片压平的叶子，叶脉清清楚楚。' },
  { id: 'acorn-cap', kind: 'shell', en: 'Acorn cap', zh: '橡果帽', phraseEn: 'an acorn cap', flavourEn: 'A tiny brown cap, the right size for a thumb.', flavourZh: '一顶小小的棕色帽子，刚好盖住拇指。' },
  { id: 'bus-ticket', kind: 'ticket', en: 'Paper ticket', zh: '纸票', phraseEn: 'a paper ticket', flavourEn: 'A soft paper ticket with the destination worn away.', flavourZh: '一张软软的纸票，目的地已经磨掉了。' },
  { id: 'blank-tape', kind: 'cassette', en: 'Blank tape', zh: '空白磁带', phraseEn: 'a blank tape', flavourEn: 'A cassette with nothing recorded on it yet.', flavourZh: '一盘还什么都没录的磁带。' },
  { id: 'old-snapshot', kind: 'photo', en: 'Faded snapshot', zh: '褪色的快照', phraseEn: 'a faded snapshot', flavourEn: 'A small photograph, gone soft at the edges.', flavourZh: '一张小照片，边缘已经泛软。' },
  { id: 'candle-stub', kind: 'candle', en: 'Candle stub', zh: '蜡烛头', phraseEn: 'a candle stub', flavourEn: 'The last inch of a candle, still smelling faintly of wax.', flavourZh: '蜡烛的最后一小截，还有一点蜡味。' },
  { id: 'dried-flower', kind: 'flower', en: 'Dried flower', zh: '干花', phraseEn: 'a dried flower', flavourEn: 'A small flower, dried and still a little yellow.', flavourZh: '一朵小花，晒干了，还留着一点黄。' },
]
export const findById = (id: string): FindItem | undefined => FINDS.find((f) => f.id === id)

const pad = (n: number) => String(n).padStart(2, '0')
/** The local calendar date of a moment, as YYYY-MM-DD. */
export const localDate = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
/** Whole days since 1970-01-01 for a calendar date, or null when it is not a real date. */
export function dayNumber(date: string): number | null {
  const m = DATE_RE.exec(date)
  if (!m) return null
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  const t = Date.UTC(y, mo - 1, d)
  const back = new Date(t)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null
  return Math.round(t / 86_400_000)
}

/** FNV-1a, 32-bit. */
export function hash32(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return h >>> 0
}
/** mulberry32: a small seeded PRNG returning [0, 1). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const N = FINDS.length
/** The home's shuffled order of the catalogue for one block of N consecutive days. */
function blockOrder(homeId: string, block: number): number[] {
  const rnd = seeded(hash32(`${homeId}|finds|${block}`))
  const a = Array.from({ length: N }, (_, i) => i)
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!] }
  return a
}

/**
 * The find for a date in this home. Days are grouped in blocks of as many days as there are items; inside a block every day gets
 * a different item (the home's own shuffle), and the first day of a block never repeats the previous day's item. So neighbouring
 * dates always differ, the same date gives the same find, and no network or stored state is involved.
 * Returns null for a date that is not a real calendar date.
 */
export function findFor(date: string, homeId: string): FindItem | null {
  const day = dayNumber(date)
  if (day === null) return null
  const block = Math.floor(day / N), pos = ((day % N) + N) % N
  const order = blockOrder(homeId, block)
  // Avoid a repeat across a block boundary by swapping the first two. The previous block's LAST slot is never changed by this rule.
  const prevLast = blockOrder(homeId, block - 1)[N - 1]!
  if (order[0] === prevLast) [order[0], order[1]] = [order[1]!, order[0]!]
  return FINDS[order[pos]!]!
}

/** Today's find as seen from a moment, with whether it has been kept. */
export function todaysFind(finds: readonly CollectedFind[], homeId: string, nowMs: number): { date: string; item: FindItem; collected: CollectedFind | undefined } {
  const date = localDate(nowMs)
  const item = findFor(date, homeId)!
  return { date, item, collected: finds.find((f) => f.date === date) }
}

/** A find can be kept only for today's date, with that date's item, and only once. */
export function canCollect(finds: readonly CollectedFind[], date: string, itemId: string, homeId: string, nowMs: number): { ok: true } | { ok: false; reason: string } {
  if (date !== localDate(nowMs)) return { ok: false, reason: 'Only today\u2019s find can be kept.' }
  if (findFor(date, homeId)?.id !== itemId) return { ok: false, reason: 'That is not the find for this date.' }
  if (finds.some((f) => f.date === date)) return { ok: false, reason: 'Today\u2019s find is already kept.' }
  return { ok: true }
}
