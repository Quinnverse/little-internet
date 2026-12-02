import { describe, expect, it } from 'vitest'
import { DEFAULT_RATE, RateController } from '../src/perception/rateController.ts'

const setup = (low = false) => {
  let t = 0
  const rc = new RateController(() => t, DEFAULT_RATE, low)
  return { rc, advance: (ms: number) => void (t += ms), time: () => t }
}
/** Feeds `n` round trips of `rtt` ms, one every `every` ms. */
const feed = (s: ReturnType<typeof setup>, n: number, rtt: number, every = 100) => {
  for (let i = 0; i < n; i++) {
    s.advance(every)
    s.rc.recordRoundTrip(rtt)
  }
}

describe('RateController', () => {
  it('starts at the fastest level (about 30 per second) and stays there while answers are quick', () => {
    const s = setup()
    expect(s.rc.intervalMs).toBe(33)
    feed(s, 100, 15)
    expect(s.rc.level).toBe(0)
    expect(s.rc.changes).toEqual([])
  })

  it('does nothing before it has enough samples', () => {
    const s = setup()
    feed(s, DEFAULT_RATE.minRtt - 1, 900)
    expect(s.rc.level).toBe(0)
  })

  it('goes slower when the round trip p95 exceeds its share of the interval, jumping to a level that fits', () => {
    const s = setup()
    feed(s, DEFAULT_RATE.minRtt, 150, 200)
    // 150 ms > 0.8 * 33, 0.8 * 50, 0.8 * 80, 0.8 * 130 (104), fits 200 (160)
    expect(s.rc.intervalMs).toBe(200)
    expect(s.rc.changes.at(-1)?.why).toBe('round trip over budget')
  })

  it('stops at the slowest level however slow the answers are', () => {
    const s = setup()
    for (let i = 0; i < 20; i++) feed(s, 10, 5000, 1000)
    expect(s.rc.intervalMs).toBe(DEFAULT_RATE.levelsMs.at(-1))
  })

  it('goes slower when the page is not keeping up, even if the worker is fast', () => {
    const s = setup()
    for (let i = 0; i < 30; i++) s.rc.recordMainFrame(90)
    feed(s, DEFAULT_RATE.minRtt, 10, 400)
    expect(s.rc.level).toBeGreaterThan(0)
    expect(s.rc.changes.at(-1)?.why).toBe('page busy')
  })

  it('does not call the page busy for one slow frame', () => {
    const s = setup()
    for (let i = 0; i < 29; i++) s.rc.recordMainFrame(16.7)
    s.rc.recordMainFrame(1500)
    feed(s, 40, 10)
    expect(s.rc.level).toBe(0)
  })

  it('goes back up only after a long calm stretch, one level at a time, and not before the cool-down', () => {
    const s = setup()
    feed(s, DEFAULT_RATE.minRtt, 100, 200) // level 0 -> slower (100 > 26, 40, 64, 104? fits 130)
    const slowed = s.rc.level
    expect(slowed).toBeGreaterThan(0)
    // plenty of calm samples but too soon after the change
    feed(s, DEFAULT_RATE.upgradeStreak + 5, 5, 10)
    expect(s.rc.level).toBe(slowed)
    s.advance(DEFAULT_RATE.cooldownMs)
    feed(s, 1, 5)
    expect(s.rc.level).toBe(slowed - 1)
  })

  it('doubles the calm it waits for when it had to slow down again soon after speeding up (no flapping)', () => {
    const s = setup()
    feed(s, DEFAULT_RATE.minRtt, 100, 200)
    const level = s.rc.level
    s.advance(DEFAULT_RATE.cooldownMs)
    feed(s, DEFAULT_RATE.upgradeStreak, 5, 10)
    expect(s.rc.level).toBe(level - 1)
    // slow again right away
    feed(s, DEFAULT_RATE.minRtt, 400, 200)
    expect(s.rc.level).toBeGreaterThan(level - 1)
    const back = s.rc.level
    // the same calm as before is no longer enough
    s.advance(DEFAULT_RATE.cooldownMs)
    feed(s, DEFAULT_RATE.upgradeStreak + 1, 5, 10)
    expect(s.rc.level).toBe(back)
    // twice as much is
    feed(s, DEFAULT_RATE.upgradeStreak, 5, 10)
    expect(s.rc.level).toBe(back - 1)
  })

  it('low-power mode sets a floor the controller never goes under, and keeps it when everything is calm', () => {
    const s = setup(true)
    expect(s.rc.level).toBe(DEFAULT_RATE.lowPowerLevel)
    expect(s.rc.intervalMs).toBeGreaterThanOrEqual(130)
    s.advance(60_000)
    feed(s, 500, 3, 100)
    expect(s.rc.level).toBe(DEFAULT_RATE.lowPowerLevel)
  })

  it('switching low power on moves up at once; switching it off does not jump back, calm does', () => {
    const s = setup()
    s.rc.setLowPower(true)
    expect(s.rc.level).toBe(DEFAULT_RATE.lowPowerLevel)
    s.rc.setLowPower(false)
    expect(s.rc.level).toBe(DEFAULT_RATE.lowPowerLevel)
    s.advance(DEFAULT_RATE.cooldownMs)
    feed(s, DEFAULT_RATE.upgradeStreak + DEFAULT_RATE.minRtt, 3, 100)
    expect(s.rc.level).toBeLessThan(DEFAULT_RATE.lowPowerLevel)
  })
})
