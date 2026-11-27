import { describe, expect, it } from 'vitest'
import { addMomentDay, createProject, removeMomentDay, setMoments } from '../src/editor/commands.ts'
import {
  addDay,
  addReel,
  annotate,
  daysUntil,
  defaultRites,
  nextMoment,
  removeDay,
  removeReel,
  riteDaysThisWeek,
  setReelNote,
  setRiteNote,
  todayKey,
  toggleRite,
  toggleRiteIn,
  upcoming,
} from '../src/core/moments.ts'
import { ProjectSchema } from '../src/core/schema.ts'

const base = () =>
  createProject({ title: 'Home', slug: 'home', style: 'blank', ghostName: 'Boo', ghostColor: 'white' })

describe('moments: counting down honestly', () => {
  it('says today when the day is today, and rolls a yearly day into next year', () => {
    const today = new Date(2026, 10, 28) // 28 Nov 2026, local
    expect(daysUntil('2026-11-28', today, true)).toBe(0)
    expect(daysUntil('2025-11-28', today, true)).toBe(0) // the year in a yearly day is ignored
    expect(daysUntil('2026-12-01', today, true)).toBe(3)
    // The day itself has passed this year, so a yearly day counts to next year's.
    expect(daysUntil('2026-11-01', today, true)).toBe(338)
  })

  it('keeps a one-off day in the past negative, and leaves it out of what is upcoming', () => {
    const today = new Date(2026, 10, 28)
    expect(daysUntil('2026-11-20', today, false)).toBe(-8)
    const list = [
      { id: 'a', title: 'Past', date: '2026-11-20', yearly: false, note: '' },
      { id: 'b', title: 'Soon', date: '2026-12-02', yearly: false, note: '' },
      { id: 'c', title: 'Today', date: '2026-11-28', yearly: false, note: '' },
    ]
    expect(upcoming(list, today, 5).map((x) => x.day.title)).toEqual(['Today', 'Soon'])
    expect(nextMoment(list, today)?.day.title).toBe('Today')
    expect(annotate(list, today).map((x) => x.day.title)).toEqual(['Today', 'Soon', 'Past'])
  })

  it('handles a calendar with nothing in it', () => {
    expect(nextMoment([], new Date(2026, 0, 1))).toBeNull()
    expect(upcoming([], new Date(2026, 0, 1))).toEqual([])
  })

  it('reads a leap day forwards without inventing a day', () => {
    const today = new Date(2026, 1, 27) // 27 Feb 2026, a year without a 29th
    // The 29th rolls to 1 Mar, so from the 27th there are two days, not one and not zero.
    expect(daysUntil('2026-02-29', today, true)).toBe(2)
    const leap = new Date(2028, 1, 27) // 2028 has a 29th
    expect(daysUntil('2028-02-29', leap, true)).toBe(2)
  })
})

describe('moments: the calendar list', () => {
  it('adds a trimmed day and removes it by id', () => {
    const one = addDay([], { title: '  搬家那天  ', date: '2026-11-28' })
    expect(one).toHaveLength(1)
    expect(one[0]!.title).toBe('搬家那天')
    expect(one[0]!.yearly).toBe(true)
    expect(removeDay(one, one[0]!.id)).toHaveLength(0)
  })

  it('does not touch the array it was given', () => {
    const list = addDay([], { title: 'A', date: '2026-01-01' })
    const after = addDay(list, { title: 'B', date: '2026-02-01' })
    expect(list).toHaveLength(1)
    expect(after).toHaveLength(2)
  })
})

describe('moments: small rites', () => {
  it('offers all six rites, each with a stable id', () => {
    const rites = defaultRites()
    expect(rites).toHaveLength(6)
    expect(rites.map((r) => r.id)).toEqual(rites.map((r) => `rite-${r.kind}`))
    expect(rites.every((r) => r.days.length === 0)).toBe(true)
  })

  it('toggles a day on and off without duplicating it', () => {
    const rite = defaultRites()[0]!
    const done = toggleRite(rite, '2026-11-28')
    expect(done.days).toEqual(['2026-11-28'])
    expect(toggleRite(done, '2026-11-28').days).toEqual([])
    expect(toggleRiteIn([rite], rite.id, '2026-11-28')[0]!.days).toEqual(['2026-11-28'])
  })

  it('keeps at most 120 days', () => {
    let rite = defaultRites()[0]!
    for (let i = 0; i < 150; i++) {
      const d = new Date(2026, 0, 1 + i)
      rite = { ...rite, days: toggleRite(rite, todayKey(d)).days }
    }
    expect(rite.days.length).toBe(120)
  })

  it('counts the days this week that had a rite, without double counting two rites on one day', () => {
    const today = new Date(2026, 10, 28)
    const [a, b] = defaultRites()
    const list = [
      { ...a!, days: ['2026-11-28', '2026-11-27'] },
      { ...b!, days: ['2026-11-28', '2026-11-20'] },
    ]
    expect(riteDaysThisWeek(list, today)).toBe(2) // the 20th is outside the window
  })

  it('caps a note instead of throwing', () => {
    const rite = defaultRites()[0]!
    const long = 'x'.repeat(200)
    expect(setRiteNote([rite], rite.id, long)[0]!.note.length).toBe(140)
  })
})

describe('moments: the reel shelf', () => {
  it('gives each reel a different cover and lets the note be edited', () => {
    const one = addReel([], { title: '夏天' })
    const two = addReel(one, { title: '冬天', kind: 'song' })
    expect(two).toHaveLength(2)
    expect(two[0]!.hue).not.toBe(two[1]!.hue)
    expect(two[1]!.kind).toBe('song')
    const edited = setReelNote(two, two[0]!.id, '反复看的那一部')
    expect(edited[0]!.note).toBe('反复看的那一部')
    expect(removeReel(edited, two[0]!.id)).toHaveLength(1)
  })
})

describe('moments: saved with the home, never published', () => {
  it('loads an older save with empty moments instead of failing', () => {
    const p = base()
    const { moments: _drop, ...older } = p
    const parsed = ProjectSchema.parse(older)
    expect(parsed.moments).toEqual({ calendar: [], rites: [], reels: [] })
  })

  it('round-trips a day through the schema', () => {
    const p = setMoments((m) => ({ ...m, calendar: addDay(m.calendar, { title: '生日', date: '1998-04-12' }) }))(base())
    const parsed = ProjectSchema.parse(p)
    expect(parsed.moments.calendar[0]!.title).toBe('生日')
    expect(parsed.moments.calendar[0]!.yearly).toBe(true)
  })

  it('rejects a day that is not a real date string', () => {
    const p = setMoments((m) => ({ ...m, calendar: [{ ...addDay([], { title: 'X', date: '2026-01-01' })[0]!, date: '12/04/1998' }] }))(base())
    expect(ProjectSchema.safeParse(p).success).toBe(false)
  })

  it('commands are pure: adding then removing leaves the project as it was', () => {
    const p = base()
    const added = addMomentDay({ title: '搬家', date: '2026-11-28' })(p)
    expect(added.moments.calendar).toHaveLength(1)
    expect(p.moments.calendar).toHaveLength(0)
    const back = removeMomentDay(added.moments.calendar[0]!.id)(added)
    expect(back.moments.calendar).toHaveLength(0)
  })

  it('never leaks a moment into the public website projection', async () => {
    const { publicProjection } = await import('../src/core/privacy.ts')
    const p = setMoments((m) => ({
      ...m,
      calendar: addDay(m.calendar, { title: '非常私人的一天', date: '2026-11-28' }),
      reels: addReel(m.reels, { title: '私人片单' }),
    }))(base())
    const site = JSON.stringify(publicProjection(p))
    expect(site).not.toContain('非常私人的一天')
    expect(site).not.toContain('私人片单')
  })
})
