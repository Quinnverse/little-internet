import { describe, expect, it } from 'vitest'
import { MEMORY_KINDS } from '../src/core/room.ts'
import { canCollect, dayNumber, FINDS, findFor, localDate, todaysFind } from '../src/growth/finds.ts'
import { noteCandidates, noteFor, type GrowthState } from '../src/growth/notes.ts'
import type { Plant } from '../src/growth/schema.ts'

const D = 86_400_000, H = 3_600_000
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0, 0).getTime()
const dateStr = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * D).toISOString().slice(0, 10)

describe('the catalogue', () => {
  it('has at least eight items, each with a name, a short true flavour line and an existing memory kind', () => {
    expect(FINDS.length).toBeGreaterThanOrEqual(8)
    expect(new Set(FINDS.map((f) => f.id)).size).toBe(FINDS.length)
    for (const f of FINDS) {
      expect(f.en.length).toBeGreaterThan(2)
      expect(f.zh.length).toBeGreaterThan(0)
      expect(f.flavourEn.length).toBeGreaterThan(10)
      expect(f.flavourEn.length).toBeLessThanOrEqual(80)
      expect(f.flavourZh.length).toBeGreaterThan(0)
      expect(MEMORY_KINDS).toContain(f.kind)
      expect(f.id).toMatch(/^[a-z0-9_-]{1,40}$/)
    }
  })
  it('flavour lines describe the object only: no person, no event, no promise', () => {
    for (const f of FINDS) expect(f.flavourEn.toLowerCase()).not.toMatch(/friend|visitor|someone|you |your |gift|from a|left by|streak|come back|tomorrow/)
  })
})

describe('daily finds are deterministic by local calendar date and home', () => {
  it('same date and home give the same find, always', () => {
    for (let i = 0; i < 60; i++) expect(findFor(dateStr(i), 'home-a')!.id).toBe(findFor(dateStr(i), 'home-a')!.id)
  })
  it('neighbouring dates always differ (including across block boundaries)', () => {
    for (const home of ['home-a', 'home-b', 'x', 'a-very-long-home-id-1234']) {
      for (let i = 0; i < 400; i++) expect(findFor(dateStr(i), home)!.id).not.toBe(findFor(dateStr(i + 1), home)!.id)
    }
  })
  it('a run of as many days as there are items never repeats within an aligned block', () => {
    const n = FINDS.length
    const start = dayNumber('2026-01-01')!
    const first = Math.ceil(start / n) * n
    for (let b = 0; b < 12; b++) {
      const ids = Array.from({ length: n }, (_, i) => findFor(new Date((first + b * n + i) * D).toISOString().slice(0, 10), 'home-a')!.id)
      expect(new Set(ids).size).toBe(n)
    }
  })
  it('different homes see different sequences, and many different items turn up over time', () => {
    const a = Array.from({ length: 30 }, (_, i) => findFor(dateStr(i), 'home-a')!.id).join()
    const b = Array.from({ length: 30 }, (_, i) => findFor(dateStr(i), 'home-b')!.id).join()
    expect(a).not.toBe(b)
    expect(new Set(Array.from({ length: 60 }, (_, i) => findFor(dateStr(i), 'home-a')!.id)).size).toBe(FINDS.length)
  })
  it('refuses nonsense dates', () => {
    for (const bad of ['', 'x', '2026-13-01', '2026-02-30', '26-1-1']) expect(findFor(bad, 'h')).toBeNull()
    expect(dayNumber('2026-02-28')! + 1).toBe(dayNumber('2026-03-01'))
  })
  it('the local calendar date follows the owner\u2019s local day, not UTC', () => {
    expect(localDate(at(2026, 3, 9, 0))).toBe('2026-03-09')
    expect(localDate(at(2026, 3, 9, 23))).toBe('2026-03-09')
    expect(localDate(at(2026, 3, 10, 0))).toBe('2026-03-10')
  })
})

describe('keeping a find', () => {
  const now = at(2026, 6, 3)
  const today = localDate(now)
  const item = findFor(today, 'h')!
  it('is allowed once for today with today\u2019s item', () => {
    expect(canCollect([], today, item.id, 'h', now)).toEqual({ ok: true })
    const second = canCollect([{ date: today, itemId: item.id, postId: 'e1' }], today, item.id, 'h', now)
    expect(second.ok).toBe(false)
  })
  it('refuses a different item, and refuses any other date: missed days are simply gone', () => {
    const other = FINDS.find((f) => f.id !== item.id)!
    expect(canCollect([], today, other.id, 'h', now).ok).toBe(false)
    const yesterday = localDate(now - D)
    expect(canCollect([], yesterday, findFor(yesterday, 'h')!.id, 'h', now).ok).toBe(false)
    const tomorrow = localDate(now + D)
    expect(canCollect([], tomorrow, findFor(tomorrow, 'h')!.id, 'h', now).ok).toBe(false)
  })
  it('todaysFind reports whether today\u2019s date is already kept, and ignores other dates', () => {
    expect(todaysFind([], 'h', now).collected).toBeUndefined()
    expect(todaysFind([{ date: localDate(now - D), itemId: 'x', postId: 'p' }], 'h', now).collected).toBeUndefined()
    expect(todaysFind([{ date: today, itemId: item.id, postId: 'p' }], 'h', now).collected?.postId).toBe('p')
  })
})

describe('Boo\u2019s note is true to the stored state', () => {
  const planted = at(2026, 6, 1, 9)
  const plant = (over: Partial<Plant> = {}): Plant => ({ id: 'p1', species: 'sunflower', plantedAt: new Date(planted).toISOString(), ...over })
  const state = (over: Partial<GrowthState> = {}): GrowthState => ({ plants: [plant()], finds: [], homeId: 'h', ...over })
  const all = (s: GrowthState, now: number) => noteCandidates(s, now, 'en').map((c) => c.text)

  it('states the real plant age in whole units', () => {
    expect(all(state(), planted + 3 * D + 2 * H)).toContain('Your young plant is 3 days old.')
    expect(all(state(), planted + 20 * H)).toContain('Your sprout is 20 hours old.')
    expect(all(state({ plants: [plant({ name: 'Mint' })] }), planted + 9 * D)).toContain('Mint is 9 days old.')
  })
  it('states the real stage', () => {
    expect(all(state(), planted + 1 * H)).toContain('The seed is resting in the soil.')
    expect(all(state(), planted + 8 * D)).toContain('It is a leafy plant now.')
  })
  it('says how long you were away without guilt, only when it is true (2 whole days or more)', () => {
    const seen = new Date(planted + 1 * H).toISOString()
    expect(all(state({ lastSeen: seen }), planted + 6 * D + 1 * H)).toContain('You were away 6 days; it kept growing.')
    expect(all(state({ lastSeen: seen }), planted + 1 * D).some((l) => l.includes('away'))).toBe(false)
    expect(all(state(), planted + 30 * D).some((l) => l.includes('away'))).toBe(false)
    expect(noteFor(state({ lastSeen: seen }), planted + 6 * D + 1 * H, 'en')).toBe('You were away 6 days; it kept growing.')
  })
  it('reports today\u2019s find only when it is really uncollected, and kept only when really kept', () => {
    const now = planted + 2 * D
    const item = findFor(localDate(now), 'h')!
    expect(all(state(), now).some((l) => l.includes(item.phraseEn) && l.includes('to find'))).toBe(true)
    const kept = state({ finds: [{ date: localDate(now), itemId: item.id, postId: 'e' }] })
    expect(all(kept, now).some((l) => l.includes('to find'))).toBe(false)
    expect(all(kept, now).some((l) => l.startsWith('You kept today'))).toBe(true)
    const yesterdayKept = state({ finds: [{ date: localDate(now - D), itemId: item.id, postId: 'e' }] })
    expect(all(yesterdayKept, now).some((l) => l.startsWith('You kept today'))).toBe(false)
  })
  it('with no plant it says there is room for a seed, nothing about time away or a plant', () => {
    const s = state({ plants: [], lastSeen: new Date(planted - 30 * D).toISOString() })
    const lines = all(s, planted)
    expect(lines).toContain('There is room for a seed whenever you like.')
    expect(lines.some((l) => /away|old|grown|kept growing/.test(l))).toBe(false)
  })
  it('is stable for the same state and day, and varies over days', () => {
    const s = state()
    expect(noteFor(s, planted + 2 * D, 'en')).toBe(noteFor(s, planted + 2 * D + 3 * H, 'en'))
    const seen = new Set(Array.from({ length: 40 }, (_, i) => noteFor(s, planted + i * D, 'en')))
    expect(seen.size).toBeGreaterThan(5)
  })
  it('never mentions friends, visitors or anyone else, and never nags, in either language', () => {
    const bad = /friend|visitor|neighbo|someone|everyone|others|people|guest|they |streak|missed|miss you|don.t forget|hurry|overdue|lost|died|dead|wilt|\u670b\u53cb|\u8bbf\u5ba2|\u90bb\u5c45|\u522b\u4eba|\u8fde\u7eed|\u9519\u8fc7|\u67af/i
    const fixtures: GrowthState[] = [
      state(), state({ plants: [] }), state({ plants: [plant({ name: 'Mint' })] }),
      state({ lastSeen: new Date(planted - 2 * D).toISOString() }),
      state({ finds: [{ date: localDate(planted + 5 * D), itemId: 'feather', postId: 'e' }] }),
    ]
    for (const s of fixtures) for (let i = 0; i < 60; i++) for (const lang of ['en', 'zh'] as const) {
      for (const demo of [false, true]) {
        const line = noteFor(s, planted + i * 5 * D + i * H, lang, { demo })
        expect(line.length).toBeGreaterThan(5)
        expect(line).not.toMatch(bad)
      }
      for (const c of noteCandidates(s, planted + i * D, lang)) expect(c.text).not.toMatch(bad)
    }
  })
  it('in demo time Boo never talks about today\u2019s find (finds follow the real date)', () => {
    for (let i = 0; i < 60; i++) {
      const line = noteFor(state(), planted + i * D, 'en', { demo: true })
      expect(line).not.toMatch(/find|kept today/i)
    }
  })
  it('in demo time every line says so and the away line (which needs the real clock) is never used', () => {
    const seen = new Date(planted + 1 * H).toISOString()
    const line = noteFor(state({ lastSeen: seen }), planted + 10 * D, 'en', { demo: true })
    expect(line.startsWith('(Demo time) ')).toBe(true)
    expect(line).not.toContain('away')
    expect(noteFor(state(), planted, 'zh', { demo: true }).startsWith('\uff08\u6f14\u793a\u65f6\u95f4\uff09')).toBe(true)
  })
})
