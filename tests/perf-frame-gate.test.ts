import { describe, expect, it } from 'vitest'
import { FrameGate } from '../src/perception/frameGate.ts'

const clock = () => {
  let t = 0
  return { now: () => t, advance: (ms: number) => void (t += ms) }
}

describe('FrameGate (latest frame wins, one in flight)', () => {
  it('lets one frame go and skips every other until it is answered', () => {
    const c = clock()
    const g = new FrameGate(c.now, 1000)
    const first = g.tryBegin()
    expect(first).toBe(1)
    expect(g.busy).toBe(true)
    expect(g.tryBegin()).toBeNull()
    expect(g.tryBegin()).toBeNull()
    expect(g.stats.skippedBusy).toBe(2)
    expect(g.end(first!)).toBe(true)
    expect(g.busy).toBe(false)
    // After the answer the very next frame goes, so what is analysed next is the newest one, not one that waited in line.
    expect(g.tryBegin()).toBe(2)
  })

  it('never has more than one frame in flight, over a long random-ish sequence', () => {
    const c = clock()
    const g = new FrameGate(c.now, 1000)
    let inFlight = 0
    let max = 0
    const pending: number[] = []
    for (let i = 0; i < 500; i++) {
      c.advance(7)
      const seq = g.tryBegin()
      if (seq !== null) {
        inFlight++
        pending.push(seq)
      }
      max = Math.max(max, inFlight)
      if (i % 5 === 0 && pending.length) {
        expect(g.end(pending.shift()!)).toBe(true)
        inFlight--
      }
    }
    expect(max).toBe(1)
    expect(g.stats.begun + g.stats.skippedBusy).toBe(500)
  })

  it('ignores an answer for a frame that is not the one in flight', () => {
    const g = new FrameGate(clock().now, 1000)
    const a = g.tryBegin()!
    g.abandon()
    const b = g.tryBegin()!
    expect(b).not.toBe(a)
    expect(g.end(a)).toBe(false)
    expect(g.busy).toBe(true)
    expect(g.stats.stale).toBe(1)
    expect(g.end(b)).toBe(true)
    expect(g.end(b)).toBe(false)
  })

  it('reports a frame as expired only after the time-out, and not when idle', () => {
    const c = clock()
    const g = new FrameGate(c.now, 500)
    expect(g.expired()).toBe(false)
    g.tryBegin()
    c.advance(500)
    expect(g.expired()).toBe(false)
    c.advance(1)
    expect(g.expired()).toBe(true)
    expect(g.age()).toBe(501)
    g.abandon()
    expect(g.expired()).toBe(false)
    expect(g.age()).toBe(0)
    expect(g.stats.timedOut).toBe(1)
  })
})
