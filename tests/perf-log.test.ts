import { beforeEach, describe, expect, it } from 'vitest'
import { PERF_ENABLED, perfCount, perfEvent, perfReset, perfSample, perfSnapshot, percentile, summarize } from '../src/perception/perfLog.ts'
import { Pool } from '../src/perception/pool.ts'

describe('percentile and summarize', () => {
  it('interpolates between neighbours and does not mutate its input', () => {
    const v = [5, 1, 3, 2, 4]
    expect(percentile(v, 50)).toBe(3)
    expect(percentile(v, 0)).toBe(1)
    expect(percentile(v, 100)).toBe(5)
    expect(percentile([10, 20], 50)).toBe(15)
    expect(v).toEqual([5, 1, 3, 2, 4])
  })
  it('gives NaN for nothing and a full summary for something', () => {
    expect(percentile([], 95)).toBeNaN()
    expect(summarize([]).n).toBe(0)
    const s = summarize([1, 2, 3, 4, 100])
    expect(s).toMatchObject({ n: 5, min: 1, max: 100, p50: 3, mean: 22 })
    expect(s.p95).toBeGreaterThan(50)
  })
})

describe('the log (enabled under vitest, like dev and e2e builds)', () => {
  beforeEach(perfReset)
  it('records events, series and counters, and resets them', () => {
    expect(PERF_ENABLED).toBe(true)
    perfEvent('a', { x: 1 })
    perfSample('s', 4)
    perfSample('s', 8)
    perfCount('c')
    perfCount('c', 2)
    const snap = perfSnapshot()
    expect(snap.events.map((e) => e.name)).toEqual(['a'])
    expect(snap.series.s).toMatchObject({ n: 2, min: 4, max: 8 })
    expect(snap.counters.c).toBe(3)
    expect(JSON.parse(JSON.stringify(snap)).counters.c).toBe(3)
    perfReset()
    expect(perfSnapshot().events).toEqual([])
  })
})

describe('Pool.state', () => {
  it('tells none, building and ready apart, so a log can say whether a tracker was reused', async () => {
    const pool = new Pool<{ close: () => void }>(10_000)
    expect(pool.state('k')).toBe('none')
    let done!: (v: { close: () => void }) => void
    const first = pool.acquire('k', () => new Promise((ok) => (done = ok)))
    expect(pool.state('k')).toBe('building')
    done({ close() {} })
    const h = await first
    expect(pool.state('k')).toBe('ready')
    h.release()
    expect(pool.state('k')).toBe('ready')
    pool.drain()
    expect(pool.state('k')).toBe('none')
  })
})
