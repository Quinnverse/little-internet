import { describe, expect, it } from 'vitest'
import { classify, orbSize, sky, Starlight, STAR, type SkyCommand } from '../src/perception/starlight.ts'
import type { Hand } from '../src/perception/types.ts'
import { hand, heartHands, stream } from './perception-fixtures.ts'

/** Runs hands through the controller at 30 fps and returns everything it said. */
function run(c: Starlight, ms: number, make: (t: number) => Hand[], start = 0): SkyCommand[] {
  return stream(ms, make, start).flatMap((f) => c.feed(f.hands, f.t))
}
const types = (cmds: SkyCommand[]) => cmds.map((c) => c.type)

describe('starlight: synthetic landmarks, not a recorded camera', () => {
  it('classifies the fixture poses', () => {
    expect(classify(hand({ pose: 'open' }))).toBe('open')
    expect(classify(hand({ pose: 'point' }))).toBe('point')
    expect(classify(hand({ pose: 'fist' }))).toBe('fist')
    expect(classify(hand({ pose: 'pinch' }))).toBe('pinch')
  })

  it('a closed fist is not mistaken for a pinch even though thumb and index are close', () => {
    // Bring the thumb tip almost onto the folded index tip: the shape of a tight fist.
    const fist = hand({ pose: 'fist', override: { 4: [-0.31, -0.88] } })
    expect(classify(fist)).toBe('fist')
  })

  it('mirrors: a hand on the right of the preview draws on the right of the sky', () => {
    expect(sky({ x: 0.2, y: 0.5 }).x).toBeGreaterThan(0) // image x is not mirrored; 0.2 is the viewer's right
    expect(sky({ x: 0.8, y: 0.5 }).x).toBeLessThan(0)
    expect(sky({ x: 0.5, y: 0.1 }).y).toBeGreaterThan(0) // up in the image is up in the sky
    const c = new Starlight()
    const cmds = run(c, 400, (t) => [hand({ pose: 'point', cx: 0.7 - t / 2000, cy: 0.7 })])
    const xs = cmds.filter((k): k is Extract<SkyCommand, { type: 'draw' }> => k.type === 'draw').map((k) => k.x)
    expect(xs.length).toBeGreaterThan(5)
    // The hand moves toward the image's left (viewer's right), so the sparkler moves right.
    expect(xs.at(-1)!).toBeGreaterThan(xs[0]!)
  })

  it('a pointing finger draws, continuously', () => {
    const c = new Starlight()
    const cmds = run(c, 500, (t) => [hand({ pose: 'point', cx: 0.4 + t / 3000 })])
    expect(cmds.filter((k) => k.type === 'draw').length).toBeGreaterThan(10)
    expect(types(cmds)).not.toContain('launch')
  })

  it('one bad fingertip sample is outvoted instead of drawn', () => {
    const c = new Starlight()
    const cmds: SkyCommand[] = []
    for (let i = 0; i < 12; i++) {
      const h = hand({ pose: 'point', cx: 0.4 + i * 0.01, cy: 0.5 })
      const points = h.points.map((p) => ({ ...p }))
      if (i === 6) points[8] = { x: 0.99, y: 0.01 }
      cmds.push(...c.feed([{ ...h, points }], i * 50))
    }
    const xs = cmds.filter((k): k is Extract<SkyCommand, { type: 'draw' }> => k.type === 'draw').map((k) => k.x)
    expect(xs.length).toBeGreaterThan(5)
    // The spike would map near -1; the median keeps the stroke near the hand's actual path.
    expect(Math.min(...xs)).toBeGreaterThan(-0.4)
  })

  it('losing the hand lifts the pen, so a returning hand never draws a line across the sky', () => {
    const c = new Starlight()
    const a = run(c, 300, () => [hand({ pose: 'point', cx: 0.2 })])
    const gone = c.feed([], 400)
    expect(types(a)).toContain('draw')
    expect(types(gone)).toEqual(['lift'])
    const back = c.feed([hand({ pose: 'point', cx: 0.8 })], 430)
    // The first stroke after the gap starts where the hand is, with no smoothing from the old place.
    const first = back.find((k) => k.type === 'draw') as Extract<SkyCommand, { type: 'draw' }>
    expect(first.x).toBeCloseTo(sky({ x: hand({ pose: 'point', cx: 0.8 }).points[8]!.x, y: 0 }).x, 1)
  })

  it('a fist gathers light that grows with the hold', () => {
    const c = new Starlight()
    const cmds = run(c, 1700, () => [hand({ pose: 'fist' })])
    const levels = cmds.filter((k): k is Extract<SkyCommand, { type: 'gather' }> => k.type === 'gather').map((k) => k.level)
    expect(levels.length).toBeGreaterThan(20)
    expect(levels[2]!).toBeLessThan(levels.at(-1)!)
    expect(levels.at(-1)!).toBeCloseTo(1, 1)
  })

  it('opening a held fist launches; longer holds launch harder', () => {
    const launchAfter = (holdMs: number) => {
      const c = new Starlight()
      const cmds = [...run(c, holdMs, () => [hand({ pose: 'fist' })]), ...run(c, 200, () => [hand({ pose: 'open' })], holdMs + 33)]
      return cmds.filter((k): k is Extract<SkyCommand, { type: 'launch' }> => k.type === 'launch')
    }
    const short = launchAfter(400), long = launchAfter(1600)
    expect(short).toHaveLength(1)
    expect(long).toHaveLength(1)
    expect(long[0]!.power).toBeGreaterThan(short[0]!.power)
  })

  it('a quick flicker of a fist does not set anything off', () => {
    const c = new Starlight()
    // 150 ms closed, then straight to open (no gap in the stream): well under the minimum hold.
    const cmds = [...run(c, 150, () => [hand({ pose: 'fist' })]), ...run(c, 200, () => [hand({ pose: 'open' })], 183)]
    expect(types(cmds)).not.toContain('launch')
  })

  it('the way the fist moves aims the launch', () => {
    const aimed = (dir: number) => {
      const c = new Starlight()
      // Hold still, then sweep sideways while still closed, then open.
      const hold = run(c, 700, () => [hand({ pose: 'fist', cx: 0.5 })])
      const sweep = run(c, 260, (t) => [hand({ pose: 'fist', cx: 0.5 - dir * (t / 260) * 0.2 })], 733)
      const open = run(c, 150, () => [hand({ pose: 'open', cx: 0.5 - dir * 0.2 })], 1000)
      return [...hold, ...sweep, ...open].find((k) => k.type === 'launch') as Extract<SkyCommand, { type: 'launch' }>
    }
    const right = aimed(1), left = aimed(-1)
    expect(right.tx - right.x).toBeGreaterThan(0.1)
    expect(left.tx - left.x).toBeLessThan(-0.1)
  })

  it('two open hands hold a ball whose size is the distance between them', () => {
    const orb = (gap: number) => {
      const c = new Starlight()
      const cmds = run(c, 300, () => [hand({ pose: 'open', cx: 0.5 - gap / 2, handedness: 'Left' }), hand({ pose: 'open', cx: 0.5 + gap / 2, handedness: 'Right' })])
      return cmds.filter((k): k is Extract<SkyCommand, { type: 'orb' }> => k.type === 'orb').at(-1)!
    }
    expect(orb(0.55).radius).toBeGreaterThan(orb(0.3).radius)
  })

  it('the two-hand heart fires once, then rests', () => {
    const c = new Starlight()
    const cmds = run(c, 3000, () => heartHands())
    expect(cmds.filter((k) => k.type === 'heart')).toHaveLength(2) // at 0.32 s, and again after the 2.5 s rest
    const short = run(new Starlight(), 150, () => heartHands())
    expect(types(short)).not.toContain('heart')
  })

  it('reset after the camera stops lifts an open stroke', () => {
    const c = new Starlight()
    run(c, 200, () => [hand({ pose: 'point' })])
    expect(types(c.reset())).toEqual(['lift'])
    expect(types(c.reset())).toEqual([])
  })
})

describe('starlight: the ball of stars sets the size of the next firework', () => {
  const two = (gap: number) => [hand({ pose: 'open', cx: 0.5 - gap / 2, handedness: 'Left' }), hand({ pose: 'open', cx: 0.5 + gap / 2, handedness: 'Right' })]
  type Launch = Extract<SkyCommand, { type: 'launch' }>
  const launchOf = (cmds: SkyCommand[]) => cmds.find((k): k is Launch => k.type === 'launch')

  it('orbSize maps the radius range onto 0..1 and clamps', () => {
    expect(orbSize(0.08)).toBe(0)
    expect(orbSize(0.85)).toBe(1)
    expect(orbSize(5)).toBe(1)
    expect(orbSize(-1)).toBe(0)
    expect(orbSize(0.3)).toBeLessThan(orbSize(0.5))
  })

  it('the orb command carries the same size', () => {
    const cmds = run(new Starlight(), 300, () => two(0.5))
    const orb = cmds.filter((k): k is Extract<SkyCommand, { type: 'orb' }> => k.type === 'orb').at(-1)!
    expect(orb.size).toBeCloseTo(orbSize(orb.radius), 10)
  })

  it('a launch soon after a wide ball is bigger than one after a narrow ball, and one with no ball has no size', () => {
    const launchSize = (gap: number | null) => {
      const c = new Starlight()
      let t0 = 0
      const pre = gap === null ? [] : run(c, 300, () => two(gap))
      if (gap !== null) t0 = 333
      const cmds = [...pre, ...run(c, 700, () => [hand({ pose: 'fist' })], t0), ...run(c, 200, () => [hand({ pose: 'open' })], t0 + 733)]
      return launchOf(cmds)
    }
    const wide = launchSize(0.6)!, narrow = launchSize(0.28)!
    expect(wide.size).toBeDefined()
    expect(narrow.size).toBeDefined()
    expect(wide.size!).toBeGreaterThan(narrow.size! + 0.2)
    expect(launchSize(null)!.size).toBeUndefined()
  })

  it('the size is used once, and forgotten after a while', () => {
    const c = new Starlight()
    run(c, 300, () => two(0.6))
    const first = launchOf([...run(c, 600, () => [hand({ pose: 'fist' })], 333), ...run(c, 200, () => [hand({ pose: 'open' })], 966)])
    expect(first!.size).toBeDefined()
    const second = launchOf([...run(c, 600, () => [hand({ pose: 'fist' })], 1300), ...run(c, 200, () => [hand({ pose: 'open' })], 1933)])
    expect(second!.size).toBeUndefined()
    const d = new Starlight()
    run(d, 300, () => two(0.6))
    const late = 333 + STAR.orbMemoryMs + 1000
    const stale = launchOf([...run(d, 600, () => [hand({ pose: 'fist' })], late), ...run(d, 200, () => [hand({ pose: 'open' })], late + 633)])
    expect(stale!.size).toBeUndefined()
  })

  it('stopping the camera forgets the ball', () => {
    const c = new Starlight()
    run(c, 300, () => two(0.6))
    c.reset()
    const cmds = [...run(c, 600, () => [hand({ pose: 'fist' })], 400), ...run(c, 200, () => [hand({ pose: 'open' })], 1033)]
    expect(launchOf(cmds)!.size).toBeUndefined()
  })
})
