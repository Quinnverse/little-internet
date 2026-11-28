import { describe, expect, it } from 'vitest'
import { FireflyGame, FLY, inJar, jarFor, type FlyEvent } from '../src/perception/fireflies.ts'
import { palmCenter, pinchPoint } from '../src/perception/gestures.ts'
import { sky } from '../src/perception/starlight.ts'
import type { Hand } from '../src/perception/types.ts'
import { hand } from './perception-fixtures.ts'
import { addKeep, countKeeps, FIREFLIES_PER_LAMP, lampsEarned, MAX_KEEPS } from '../src/core/keeps.ts'
import { parseProject } from '../src/core/schema.ts'
import { publicProjection } from '../src/core/privacy.ts'
import { addDecor, createProject, removeDecor } from '../src/editor/commands.ts'
import { roomIssues } from '../src/core/room.ts'

/** Synthetic hands, not a recorded camera. A seeded game so the fireflies start in the same places every time. */
const seeded = () => {
  let s = 7
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}
const game = (aspect = 1.6) => {
  const g = new FireflyGame(seeded())
  g.aspect = aspect
  return g
}
const JAR = jarFor(1.6)
const at = (g: FireflyGame, x: number, y: number) => {
  // Park every firefly far from the test spot except the first, which goes exactly at (x, y).
  g.flies.forEach((f, i) => {
    f.x = i === 0 ? x : -0.85
    f.y = i === 0 ? y : 0.65
  })
}
/** A hand whose palm lands on the given sky point. */
function handAt(pose: 'open' | 'fist' | 'pinch' | 'point', x: number, y: number): Hand {
  const probe = hand({ pose, cx: 0.5, cy: 0.75 })
  const p = sky(palmCenter(probe))
  // Move the image position by the difference: sky x = (1 - ix) * 2 - 1, sky y = -(iy * 2 - 1).
  const dx = -(x - p.x) / 2
  const dy = -(y - p.y) / 2
  return hand({ pose, cx: 0.5 + dx, cy: 0.75 + dy })
}
const feedN = (g: FireflyGame, h: Hand | null, n: number) => {
  const out: FlyEvent[] = []
  for (let i = 0; i < n; i++) out.push(...g.feed(h ? [h] : []))
  return out
}
const types = (e: FlyEvent[]) => e.map((x) => x.type)

describe('fireflies: synthetic landmarks, not a recorded camera', () => {
  it('handAt puts the palm where it says (so the other tests mean what they say)', () => {
    const p = sky(palmCenter(handAt('open', 0.2, 0.1)))
    expect(p.x).toBeCloseTo(0.2, 2)
    expect(p.y).toBeCloseTo(0.1, 2)
  })

  it('an open hand that closes on a firefly catches it', () => {
    const g = game()
    at(g, 0.1, 0.2)
    feedN(g, handAt('open', 0.12, 0.2), 3)
    const ev = feedN(g, handAt('fist', 0.12, 0.2), 3)
    expect(types(ev)).toEqual(['catch'])
    expect(g.held).not.toBeNull()
    expect(g.flies.length).toBe(FLY.count - 1)
  })

  it('closing on empty sky is a miss and nothing is held', () => {
    const g = game()
    at(g, 0.7, 0.6)
    feedN(g, handAt('open', -0.5, 0), 3)
    const ev = feedN(g, handAt('fist', -0.5, 0), 3)
    expect(types(ev)).toEqual(['miss'])
    expect(g.held).toBeNull()
  })

  it('a fist that drifts over a firefly does not pick it up; it had to be open first', () => {
    const g = game()
    at(g, 0.3, 0.3)
    // The fist starts far away (never open) and slides onto the firefly.
    feedN(g, handAt('fist', -0.6, 0), 3)
    const ev = feedN(g, handAt('fist', 0.3, 0.3), 4)
    expect(types(ev)).not.toContain('catch')
    expect(g.held).toBeNull()
  })

  it('one noisy frame is not a grab', () => {
    const g = game()
    at(g, 0.1, 0.2)
    feedN(g, handAt('open', 0.1, 0.2), 3)
    const ev = [...feedN(g, handAt('fist', 0.1, 0.2), 1), ...feedN(g, handAt('open', 0.1, 0.2), 3)]
    expect(types(ev)).not.toContain('catch')
  })

  it('a held firefly follows the hand', () => {
    const g = game()
    at(g, 0.1, 0.2)
    feedN(g, handAt('open', 0.1, 0.2), 3)
    feedN(g, handAt('fist', 0.1, 0.2), 3)
    feedN(g, handAt('fist', -0.4, 0.1), 2)
    expect(g.held!.x).toBeCloseTo(-0.4, 1)
    expect(g.held!.y).toBeCloseTo(0.1, 1)
  })

  it('opening the hand over the jar keeps it', () => {
    const g = game()
    at(g, 0.1, 0.2)
    feedN(g, handAt('open', 0.1, 0.2), 3)
    feedN(g, handAt('fist', 0.1, 0.2), 3)
    feedN(g, handAt('fist', JAR.x, JAR.y), 3)
    const ev = feedN(g, handAt('open', JAR.x, JAR.y), 3)
    expect(types(ev)).toEqual(['keep'])
    expect(g.held).toBeNull()
    expect(g.flies.length).toBe(FLY.count - 1)
  })

  it('opening the hand anywhere else lets it go, and it is back among the others', () => {
    const g = game()
    at(g, 0.1, 0.2)
    feedN(g, handAt('open', 0.1, 0.2), 3)
    feedN(g, handAt('fist', 0.1, 0.2), 3)
    const ev = feedN(g, handAt('open', -0.3, 0.3), 3)
    expect(types(ev)).toEqual(['free'])
    expect(g.flies.length).toBe(FLY.count)
  })

  it('losing the hand while carrying frees the firefly: nothing is kept by accident', () => {
    const g = game()
    at(g, 0.1, 0.2)
    feedN(g, handAt('open', 0.1, 0.2), 3)
    feedN(g, handAt('fist', 0.1, 0.2), 3)
    feedN(g, handAt('fist', JAR.x, JAR.y), 3)
    const ev = feedN(g, null, 1)
    expect(types(ev)).toEqual(['free'])
    expect(g.flies.length).toBe(FLY.count)
  })

  it('a pinch catches too', () => {
    const g = game()
    // A pinch grabs where the fingertips meet, not at the palm.
    const h = handAt('pinch', 0.0, 0.3)
    const tip = sky(pinchPoint(h))
    at(g, tip.x, tip.y)
    feedN(g, handAt('open', 0.0, 0.3), 3)
    const ev = feedN(g, h, 3)
    expect(types(ev)).toContain('catch')
  })

  it('a pointer does the same without a camera: press, drag to the jar, release', () => {
    const g = game()
    at(g, 0.1, 0.2)
    expect(types(g.pointerDown(0.11, 0.2))).toEqual(['catch'])
    g.pointerMove(0.5, -0.3)
    g.pointerMove(JAR.x, JAR.y)
    expect(types(g.pointerUp())).toEqual(['keep'])
  })

  it('a pointer released away from the jar lets it go', () => {
    const g = game()
    at(g, 0.1, 0.2)
    g.pointerDown(0.1, 0.2)
    g.pointerMove(-0.5, 0.4)
    expect(types(g.pointerUp())).toEqual(['free'])
  })

  it('fireflies stay inside their box, however long they wander', () => {
    const g = game()
    for (let i = 0; i < 3000; i++) g.update(1 / 30)
    for (const f of g.flies) {
      expect(f.x).toBeGreaterThanOrEqual(FLY.box.x0)
      expect(f.x).toBeLessThanOrEqual(FLY.box.x1)
      expect(f.y).toBeGreaterThanOrEqual(FLY.box.y0)
      expect(f.y).toBeLessThanOrEqual(FLY.box.y1)
    }
  })

  it('the sky refills on its own after one is kept, so nothing runs out', () => {
    const g = game()
    at(g, 0.1, 0.2)
    g.pointerDown(0.1, 0.2)
    g.pointerMove(JAR.x, JAR.y)
    g.pointerUp()
    expect(g.flies.length).toBe(FLY.count - 1)
    for (let i = 0; i < 30 * 4; i++) g.update(1 / 30)
    expect(g.flies.length).toBe(FLY.count)
  })

  it('the jar is a circle on the screen and always whole, wide or narrow', () => {
    for (const aspect of [0.46, 0.75, 1, 1.6, 2.2]) {
      const j = jarFor(aspect)
      expect(inJar(j.x, j.y, aspect)).toBe(true)
      expect(inJar(0, 0.4, aspect)).toBe(false)
      // Whole inside the screen: its left, right and bottom edges, in sky units.
      expect(j.x + j.rx, `right edge at aspect ${aspect}`).toBeLessThanOrEqual(1)
      expect(j.x - j.rx, `left edge at aspect ${aspect}`).toBeGreaterThanOrEqual(-1)
      expect(j.y - j.r).toBeGreaterThanOrEqual(-1)
      // Same size on screen in both directions: 5 px of pixel error at most for a 1000 px wide screen.
      const px = (dx: number, dy: number) => Math.hypot((dx * aspect * 500), dy * 500)
      expect(Math.abs(px(j.rx, 0) - px(0, j.r))).toBeLessThan(1)
    }
  })

  it('reach is a circle too: a firefly a hand-width to the side counts on a wide screen as much as one above it', () => {
    const wide = 2
    const g = game(wide)
    at(g, 0.5, 0.2)
    feedN(g, handAt('open', 0.5 + 0.1 / wide, 0.2), 3)
    expect(types(feedN(g, handAt('fist', 0.5 + 0.1 / wide, 0.2), 3))).toEqual(['catch'])
  })
})

describe('the jar is saved with the home, privately', () => {
  const base = () => createProject({ title: 'T', slug: 't', style: 'blank', ghostName: 'Boo', ghostColor: 'white' })
  const keep = (n: number) => ({ id: 'k' + String(n).padStart(4, '0'), kind: 'firefly' as const, place: 'hill', at: '2026-11-28T20:00:00.000Z' })

  it('adds a keep, counts it, and the project still validates', () => {
    const p = addKeep(keep(1))(addKeep(keep(2))(base()))
    expect(countKeeps(p, 'firefly')).toBe(2)
    expect(parseProject(JSON.parse(JSON.stringify(p))).ok).toBe(true)
  })

  it('what is in the jar never reaches the public projection that sites and exports are built from', () => {
    const p = addKeep(keep(1))(base())
    const pub = publicProjection(p)
    expect(pub.privateHome).toBeUndefined()
    expect(JSON.stringify(pub)).not.toContain('firefly')
  })

  it('a full jar drops the oldest instead of refusing', () => {
    let p = base()
    for (let i = 0; i < MAX_KEEPS + 5; i++) p = addKeep(keep(i))(p)
    expect(countKeeps(p, 'firefly')).toBe(MAX_KEEPS)
    expect(p.privateHome!.keeps![0]!.id).toBe(keep(5).id)
  })
})

describe('a jar lamp is made from caught fireflies', () => {
  const base = () => createProject({ title: 'T', slug: 't', style: 'blank', ghostName: 'Boo', ghostColor: 'white' })
  const keep = (n: number) => ({ id: 'k' + String(n).padStart(4, '0'), kind: 'firefly' as const, place: 'hill', at: '2026-11-28T20:00:00.000Z' })
  const withFlies = (n: number) => {
    let p = base()
    for (let i = 0; i < n; i++) p = addKeep(keep(i))(p)
    return p
  }

  it('three fireflies earn one lamp, six earn two, and fewer earn none', () => {
    expect(FIREFLIES_PER_LAMP).toBe(3)
    expect([0, 1, 2, 3, 5, 6, 9].map((n) => lampsEarned(withFlies(n)))).toEqual([0, 0, 0, 1, 1, 2, 3])
  })

  it('placing one before earning it is refused, with a reason that says what to do', () => {
    expect(() => addDecor('jl1', 'jarlamp')(withFlies(2))).toThrow(/Catch 3 fireflies.*You have 2/)
  })

  it('with three fireflies one lamp can be placed, a second cannot, and nothing is used up', () => {
    const p1 = addDecor('jl1', 'jarlamp')(withFlies(3))
    expect(p1.room.decor.some((d) => d.kind === 'jarlamp')).toBe(true)
    expect(countKeeps(p1, 'firefly')).toBe(3)
    expect(() => addDecor('jl2', 'jarlamp')(p1)).toThrow(/Catch 3 fireflies/)
  })

  it('picking a lamp up again lets you put it somewhere else', () => {
    const p1 = addDecor('jl1', 'jarlamp')(withFlies(3))
    const p2 = removeDecor('jl1')(p1)
    expect(() => addDecor('jl2', 'jarlamp')(p2)).not.toThrow()
  })

  it('the room stays valid with a lamp in it, and the project still validates', () => {
    const p = addDecor('jl1', 'jarlamp')(withFlies(3))
    expect(roomIssues(p.room)).toEqual([])
    expect(parseProject(JSON.parse(JSON.stringify(p))).ok).toBe(true)
  })

  it('a project restored without its private jar still loads: the rule is not in the schema', () => {
    const p = addDecor('jl1', 'jarlamp')(withFlies(3))
    const { privateHome: _gone, ...rest } = p
    expect(parseProject(JSON.parse(JSON.stringify(rest))).ok).toBe(true)
  })

  it('the public projection shows a lamp exists but nothing about how many fireflies were caught', () => {
    const p = addDecor('jl1', 'jarlamp')(withFlies(7))
    const pub = publicProjection(p)
    expect(pub.room.decor.some((d) => d.kind === 'jarlamp')).toBe(true)
    expect(pub.privateHome).toBeUndefined()
    expect(JSON.stringify(pub)).not.toContain('firefly')
    expect(JSON.stringify(pub)).not.toContain('keeps')
  })
})
