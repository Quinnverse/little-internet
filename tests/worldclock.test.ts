import { describe, expect, it } from 'vitest'
import { DEMO_IDS, buildDemo } from '../src/demo/homes.ts'
import { dayPart, effectivePeriod, formatClock, periodOfHour, worldTime, worldTimeOf } from '../src/core/worldclock.ts'
import { isNightNow } from '../src/room3d/view.ts'

const at = (h: number, m = 0) => new Date(2026, 10, 28, h, m)

describe('world clock', () => {
  it('splits the day at the same hours for everything that asks', () => {
    const table: [number, string][] = [
      [0, 'midnight'], [4, 'midnight'], [5, 'morning'], [9, 'morning'], [10, 'afternoon'],
      [16, 'afternoon'], [17, 'dusk'], [19, 'dusk'], [20, 'midnight'], [23, 'midnight'],
    ]
    for (const [h, p] of table) expect(periodOfHour(h), `hour ${h}`).toBe(p)
  })

  it('night is exactly the midnight period, whichever way you ask', () => {
    for (let h = 0; h < 24; h++) {
      expect(worldTime('auto', at(h)).isNight).toBe(periodOfHour(h) === 'midnight')
      expect(isNightNow('auto', h)).toBe(worldTime('auto', at(h)).isNight)
    }
  })

  it('a pinned period shows its own clock face and ignores the real time', () => {
    const t = worldTime('midnight', at(15, 10))
    expect(formatClock(t)).toBe('23:40')
    expect(t.isNight).toBe(true)
    expect(t.source).toBe('pinned')
    expect(worldTime('afternoon', at(3)).isNight).toBe(false)
  })

  it('auto follows the local clock', () => {
    const t = worldTime('auto', at(15, 10))
    expect(formatClock(t)).toBe('15:10')
    expect(t.period).toBe('afternoon')
    expect(t.source).toBe('local')
  })

  it('an explicit period wins, otherwise room.light decides', () => {
    expect(effectivePeriod('dusk', 'night')).toBe('dusk')
    expect(effectivePeriod(undefined, 'night')).toBe('midnight')
    expect(effectivePeriod('auto', 'night')).toBe('midnight')
    expect(effectivePeriod(undefined, 'day')).toBe('afternoon')
    expect(effectivePeriod(undefined, 'auto')).toBe('auto')
    expect(effectivePeriod('auto', 'auto')).toBe('auto')
  })

  it('regression: a night home never shows an afternoon clock (the Midnight demo bug)', () => {
    // The demo sets room.light='night' and no privateHome.period. The HUD used to read the real clock.
    const demo = buildDemo('the-midnight-internet', 'https://example.test/')
    const t = worldTimeOf(demo.privateHome?.period, demo.room.light, at(15, 10))
    expect(t.isNight).toBe(true)
    expect(dayPart(t.hour, false)).toBe('late night')
  })

  it('every demo home is internally consistent at every hour of the day', () => {
    for (const id of DEMO_IDS) {
      const home = buildDemo(id, 'https://example.test/')
      for (let h = 0; h < 24; h++) {
        const t = worldTimeOf(home.privateHome?.period, home.room.light, at(h))
        // What the HUD says and what the light does can never disagree.
        expect(t.isNight, `${id} @${h}`).toBe(periodOfHour(t.hour) === 'midnight')
      }
    }
  })
})
