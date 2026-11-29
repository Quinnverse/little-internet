import { describe, expect, it } from 'vitest'
import { addKeep } from '../src/core/keeps.ts'
import { awayPhrase, seasonOf, welcomeBack } from '../src/core/welcome.ts'
import { createProject } from '../src/editor/commands.ts'
import type { Project } from '../src/core/schema.ts'

const base = (): Project => createProject({ title: 'T', slug: 't', style: 'blank', ghostName: 'Boo', ghostColor: 'white' })
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0)
const withDate = (p: Project, day: string, name: string): Project => ({ ...p, privateHome: { ...p.privateHome, dates: [...(p.privateHome?.dates ?? []), { id: 'dt1', day, name }] } })
const withFlies = (p: Project, n: number): Project => { for (let i = 0; i < n; i++) p = addKeep({ id: 'k' + i, kind: 'firefly', place: 'hill', at: '2026-01-01T00:00:00.000Z' })(p); return p }
const text = (p: Project, last: Date | null, now: Date) => welcomeBack(p, last, now).map((n) => n.en)

describe('welcome back: only true things, said gently', () => {
  it('says nothing on a first visit, when there is nothing to compare with', () => {
    expect(welcomeBack(base(), null, at(2026, 11, 29))).toEqual([])
  })

  it('says nothing when it has only been a few minutes', () => {
    expect(welcomeBack(base(), at(2026, 11, 29, 11), at(2026, 11, 29, 12))).toEqual([])
  })

  it('says nothing when the last visit is in the future (a clock that went backwards must not invent a past)', () => {
    expect(welcomeBack(base(), at(2027, 1, 1), at(2026, 11, 29))).toEqual([])
  })

  it('describes the time away in plain words, never as a count of missed anything', () => {
    const h = 3600_000, d = 24 * h
    expect(awayPhrase(10 * 60_000)).toBeNull()
    expect(awayPhrase(3 * h)?.en).toBe('about 3 hours')
    expect(awayPhrase(3 * d)?.en).toBe('3 days')
    expect(awayPhrase(21 * d)?.en).toBe('3 weeks')
    expect(awayPhrase(200 * d)?.en).toBe('7 months')
    expect(awayPhrase(800 * d)?.en).toBe('2 years')
  })

  it('a long absence is welcomed, not scolded: no streak, no “missed”, no “days since”, no “you have not”', () => {
    const lines = text(base(), at(2024, 1, 1), at(2026, 11, 29)).join(' ').toLowerCase()
    expect(lines.length).toBeGreaterThan(0)
    for (const bad of ['streak', 'missed', 'miss ', 'days in a row', 'you have not', "you haven't", 'overdue', 'lost', 'expired', 'hurry']) expect(lines).not.toContain(bad)
    expect(lines).toContain('welcome back')
  })

  it('an owner-written date that falls today is always said, even after an hour away', () => {
    const p = withDate(base(), '2020-11-29', 'Moved in')
    const out = welcomeBack(p, at(2026, 11, 29, 9), at(2026, 11, 29, 12))
    expect(out.map((n) => n.en)).toEqual(['Today is “Moved in”, 6 years on.'])
    expect(out[0]!.from).toBe('you')
  })

  it('a date that is not today is not said (after nine days away you are only welcomed)', () => {
    const out = welcomeBack(withDate(base(), '2020-12-01', 'Later'), at(2026, 11, 20), at(2026, 11, 29))
    expect(out.some((n) => n.id.startsWith('date-'))).toBe(false)
    expect(out.map((n) => n.id)).toEqual(['welcome'])
  })

  it('after a long absence the greeting comes first, ahead of the season and the jar', () => {
    const out = welcomeBack(withFlies(base(), 2), at(2026, 8, 1), at(2026, 11, 29))
    expect(out[0]!.id).toBe('welcome')
    expect(out.map((n) => n.id)).toContain('season')
  })

  it('the season is mentioned only when it has really changed since the last visit, and is marked as the world’s', () => {
    expect(seasonOf(0)).toBe('winter')
    expect(seasonOf(2)).toBe('spring')
    expect(seasonOf(7)).toBe('summer')
    expect(seasonOf(10)).toBe('autumn')
    const changed = welcomeBack(base(), at(2026, 8, 20), at(2026, 9, 10))
    expect(changed.find((n) => n.id === 'season')?.from).toBe('world')
    const same = welcomeBack(base(), at(2026, 9, 1), at(2026, 9, 12))
    expect(same.find((n) => n.id === 'season')).toBeUndefined()
  })

  it('the jar is remembered only after a few days, only if there is something in it, and says the true number', () => {
    const p = withFlies(base(), 4)
    expect(welcomeBack(p, at(2026, 11, 28), at(2026, 11, 29)).find((n) => n.id === 'jar')).toBeUndefined()
    expect(text(p, at(2026, 11, 20), at(2026, 11, 29)).join(' ')).toContain('your 4 fireflies')
    expect(welcomeBack(base(), at(2026, 11, 20), at(2026, 11, 29)).find((n) => n.id === 'jar')).toBeUndefined()
  })

  it('a year ago today quotes a real post by its title, and only if there is one from that day', () => {
    const p = { ...base(), posts: [{ id: 'p1', slug: 'a', title: 'Rainy walk', body: '', createdAt: '2025-11-29T08:00:00.000Z', visibility: 'private', imageIds: [], kind: 'note', tags: [], fields: {}, starred: false }] } as unknown as Project
    expect(text(p, at(2026, 11, 20), at(2026, 11, 29))).toContain('A year ago today you wrote “Rainy walk”.')
    expect(text(base(), at(2026, 11, 20), at(2026, 11, 29)).join(' ')).not.toContain('A year ago')
  })

  it('never more than three lines, and nothing about friends is ever claimed', () => {
    let p = withFlies(withDate(withDate(base(), '2019-11-29', 'A'), '2018-11-29', 'B'), 5)
    p = { ...p, posts: [{ id: 'p1', slug: 'a', title: 'T', body: '', createdAt: '2025-11-29T08:00:00.000Z', visibility: 'private', imageIds: [], kind: 'note', tags: [], fields: {}, starred: false }] } as unknown as Project
    const out = welcomeBack(p, at(2026, 8, 1), at(2026, 11, 29))
    expect(out.length).toBeLessThanOrEqual(3)
    const all = out.map((n) => n.en + n.zh).join(' ').toLowerCase()
    for (const w of ['friend', 'wrote to you', 'sent you', 'liked', '朋友', '想你']) expect(all).not.toContain(w)
  })

  it('is deterministic and does not change its input', () => {
    const p = withFlies(base(), 3)
    const before = JSON.stringify(p)
    const a = welcomeBack(p, at(2026, 11, 1), at(2026, 11, 29))
    const b = welcomeBack(p, at(2026, 11, 1), at(2026, 11, 29))
    expect(a).toEqual(b)
    expect(JSON.stringify(p)).toBe(before)
  })
})
