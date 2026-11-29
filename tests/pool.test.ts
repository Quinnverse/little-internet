import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Pool } from '../src/perception/pool.ts'

/** A stand-in for the hand model: counts how many were built and closed. */
function factory() {
  const made: { id: number; closed: boolean; close: () => void }[] = []
  const build = vi.fn(async () => {
    const m = { id: made.length + 1, closed: false, close() { m.closed = true } }
    made.push(m)
    return m
  })
  return { made, build }
}

describe('pool: the hand model survives a stop and start', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('builds once and hands the same one to everybody', async () => {
    const f = factory()
    const pool = new Pool(1000)
    const [a, b] = await Promise.all([pool.acquire('k', f.build), pool.acquire('k', f.build)])
    expect(f.build).toHaveBeenCalledTimes(1)
    expect(a.value).toBe(b.value)
  })

  it('a release does not close it straight away', async () => {
    const f = factory()
    const pool = new Pool(1000)
    const a = await pool.acquire('k', f.build)
    a.release()
    expect(f.made[0]!.closed).toBe(false)
    await vi.advanceTimersByTimeAsync(999)
    expect(f.made[0]!.closed).toBe(false)
  })

  it('coming back within the idle time reuses it, with no second build', async () => {
    const f = factory()
    const pool = new Pool(1000)
    const a = await pool.acquire('k', f.build)
    a.release()
    await vi.advanceTimersByTimeAsync(600)
    const b = await pool.acquire('k', f.build)
    expect(b.value).toBe(a.value)
    expect(f.build).toHaveBeenCalledTimes(1)
    // The old timer must not close it under the new user.
    await vi.advanceTimersByTimeAsync(5000)
    expect(f.made[0]!.closed).toBe(false)
  })

  it('closes it for real once nobody has used it for the idle time, and the next user gets a fresh one', async () => {
    const f = factory()
    const pool = new Pool(1000)
    const a = await pool.acquire('k', f.build)
    a.release()
    await vi.advanceTimersByTimeAsync(1001)
    expect(f.made[0]!.closed).toBe(true)
    expect(pool.size).toBe(0)
    const b = await pool.acquire('k', f.build)
    expect(b.value).not.toBe(a.value)
    expect(f.build).toHaveBeenCalledTimes(2)
  })

  it('stays open while anyone still uses it, however long that is', async () => {
    const f = factory()
    const pool = new Pool(1000)
    const a = await pool.acquire('k', f.build)
    const b = await pool.acquire('k', f.build)
    a.release()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(f.made[0]!.closed).toBe(false)
    b.release()
    await vi.advanceTimersByTimeAsync(1001)
    expect(f.made[0]!.closed).toBe(true)
  })

  it('releasing twice does not steal the other user\u2019s reference', async () => {
    const f = factory()
    const pool = new Pool(1000)
    const a = await pool.acquire('k', f.build)
    const b = await pool.acquire('k', f.build)
    a.release()
    a.release()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(f.made[0]!.closed).toBe(false)
    b.release()
  })

  it('a failed build is not remembered: the next try builds again', async () => {
    const pool = new Pool(1000)
    let calls = 0
    const flaky = async () => {
      calls++
      if (calls === 1) throw new Error('no GPU')
      return { close() {} }
    }
    await expect(pool.acquire('k', flaky)).rejects.toThrow('no GPU')
    expect(pool.size).toBe(0)
    await expect(pool.acquire('k', flaky)).resolves.toBeTruthy()
    expect(calls).toBe(2)
  })

  it('different keys are different things (GPU and CPU models do not mix)', async () => {
    const f = factory()
    const pool = new Pool(1000)
    const a = await pool.acquire('gpu', f.build)
    const b = await pool.acquire('cpu', f.build)
    expect(a.value).not.toBe(b.value)
  })

  it('drain closes what nobody uses and leaves what is in use', async () => {
    const f = factory()
    const pool = new Pool(60_000)
    const used = await pool.acquire('used', f.build)
    const idle = await pool.acquire('idle', f.build)
    idle.release()
    pool.drain()
    expect(f.made[1]!.closed).toBe(true)
    expect(f.made[0]!.closed).toBe(false)
    used.release()
  })

  it('evict closes a thing even while it is in use, forgets it, and its old handle stays harmless', async () => {
    const f = factory()
    const pool = new Pool(60_000)
    const a = await pool.acquire('k', f.build)
    pool.evict('k')
    expect(f.made[0]!.closed).toBe(true)
    expect(pool.size).toBe(0)
    a.release()
    a.release()
    const b = await pool.acquire('k', f.build)
    expect(f.made).toHaveLength(2)
    expect(b.value).not.toBe(a.value)
    pool.evict('missing')
    b.release()
  })
})
