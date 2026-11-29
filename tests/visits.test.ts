import { describe, expect, it } from 'vitest'
import { demoNow, enterHome, lastVisit } from '../src/editor/visits.ts'

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

describe('visits: remembered on this device only', () => {
  it('the first visit has no previous one, and records itself', () => {
    const s = mem()
    const r = enterHome(s, '', new Date('2026-11-29T10:00:00Z'))
    expect(r.last).toBeNull()
    expect(lastVisit(s)?.toISOString()).toBe('2026-11-29T10:00:00.000Z')
  })

  it('the next visit sees the previous one, not itself', () => {
    const s = mem()
    enterHome(s, '', new Date('2026-11-20T10:00:00Z'))
    const r = enterHome(s, '', new Date('2026-11-29T10:00:00Z'))
    expect(r.last?.toISOString()).toBe('2026-11-20T10:00:00.000Z')
  })

  it('the demo clock changes what is shown and never writes the real record', () => {
    const s = mem()
    enterHome(s, '', new Date('2026-11-20T10:00:00Z'))
    const before = s.m.get('li-last-visit')
    const r = enterHome(s, '?demoNow=2027-03-01T10:00:00Z', new Date('2026-11-29T10:00:00Z'))
    expect(r.demo).toBe(true)
    expect(r.now.toISOString()).toBe('2027-03-01T10:00:00.000Z')
    expect(r.last?.toISOString()).toBe('2026-11-20T10:00:00.000Z')
    expect(s.m.get('li-last-visit')).toBe(before)
  })

  it('a bad demo date is ignored, and so is a bad stored value', () => {
    expect(demoNow('?demoNow=banana')).toBeNull()
    expect(demoNow('')).toBeNull()
    const s = mem()
    s.setItem('li-last-visit', 'not a date')
    expect(lastVisit(s)).toBeNull()
  })

  it('storage that throws (private mode) never breaks entering the home', () => {
    const bad = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
    expect(() => enterHome(bad, '', new Date())).not.toThrow()
    expect(enterHome(bad, '', new Date()).last).toBeNull()
  })
})
