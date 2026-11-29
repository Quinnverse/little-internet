import { describe, expect, it } from 'vitest'
import { approachCell, isSeat, Seating, type SeatItem } from '../src/room3d/seating.ts'
import { approachOffset, assetById, seatOffset } from '../src/room3d/assets.ts'
import { chooseMove } from '../src/room3d/people.ts'

/** A body that walks one unit per tick, and keeps a log of what it was told to do. */
function fakeBody(opts: { clip?: number; canWalk?: boolean } = {}) {
  const log: string[] = []
  const b = {
    x: 0, z: 0, tx: 0, tz: 0, heading: 0, pose: 'stand' as string, route: 0, log,
    moving: () => Math.hypot(b.tx - b.x, b.tz - b.z) > 0.01,
    routing: () => b.route > 0,
    goTo: (x: number, z: number) => { b.tx = x; b.tz = z; log.push(`goTo ${x.toFixed(2)},${z.toFixed(2)}`) },
    place: (x: number, z: number) => { b.x = b.tx = x; b.z = b.tz = z },
    turnToward: (h: number, dt: number) => { const d = h - b.heading; if (Math.abs(d) < 0.04) { b.heading = h; return true } b.heading += Math.sign(d) * Math.min(Math.abs(d), 7 * dt); return false },
    setPose: (p: string) => { b.pose = p; log.push(`pose ${p}`) },
    clipLength: () => opts.clip,
    walkToCell: (cx: number, cz: number) => { log.push(`cell ${cx},${cz}`); if (opts.canWalk === false) return false; b.route = 1; return true },
    /** One frame of the world: finish a route, move the body to its target. */
    step: () => { b.route = 0; b.x = b.tx; b.z = b.tz },
  }
  return b
}
const armchair: SeatItem = { id: 'a1', kind: 'armchair', x: 3, z: 3, rot: 0 }
const open = () => true

function run(s: Seating, b: ReturnType<typeof fakeBody>, frames = 60) {
  for (let i = 0; i < frames; i++) { s.tick(0.1); b.step() }
}

describe('which furniture can be sat on', () => {
  it('only what the registry gives a seat', () => {
    expect(isSeat('armchair')).toBe(true)
    expect(isSeat('stool')).toBe(true)
    for (const k of ['plant', 'cactus', 'floorlamp', 'basket', 'bookcase', 'jarlamp'] as const) expect(isSeat(k), k).toBe(false)
  })
})

describe('the cell to walk to first', () => {
  it('is the one the furniture faces, for every rotation', () => {
    const faces = [[0, 1], [1, 0], [0, -1], [-1, 0]]
    faces.forEach(([dx, dz], rot) => {
      const c = approachCell({ ...armchair, rot }, open)!
      expect(c).toMatchObject({ x: 3 + dx!, z: 3 + dz!, front: true })
    })
  })
  it('falls back to another side when the front is taken, and says it is not the front', () => {
    const c = approachCell(armchair, (x, z) => !(x === 3 && z === 4))!
    expect(c.front).toBe(false)
    expect([c.x, c.z]).not.toEqual([3, 4])
  })
  it('is null when all four sides are blocked', () => {
    expect(approachCell(armchair, () => false)).toBeNull()
  })
})

describe('sitting down', () => {
  it('walks to the front, steps onto the seat, turns to face the way the chair faces, then sits', () => {
    const b = fakeBody()
    const s = new Seating(b, false)
    expect(s.sit(armchair, open)).toBe(true)
    expect(s.phase).toBe('route')
    run(s, b)
    expect(s.phase).toBe('seated')
    const seat = seatOffset(assetById('furniture.armchair')!, 0)!
    expect(b.x).toBeCloseTo(3.5 + seat.x)
    expect(b.z).toBeCloseTo(3.5 + seat.z)
    expect(b.heading).toBeCloseTo(0)
    expect(b.pose).toBe('sit')
    // The order matters: front of the chair first, then the seat.
    const gos = b.log.filter((l) => l.startsWith('goTo'))
    const appr = approachOffset(assetById('furniture.armchair')!, 0)!
    expect(gos[0]).toBe(`goTo ${(3.5 + appr.x).toFixed(2)},${(3.5 + appr.z).toFixed(2)}`)
    expect(gos[1]).toBe(`goTo ${(3.5 + seat.x).toFixed(2)},${(3.5 + seat.z).toFixed(2)}`)
  })

  it('turns a chair that faces +x, seating the person facing +x', () => {
    const b = fakeBody()
    const s = new Seating(b, false)
    s.sit({ ...armchair, rot: 1 }, open)
    run(s, b)
    expect(s.seated).toBe(true)
    expect(b.heading).toBeCloseTo(Math.PI / 2)
  })

  it('does not sit until the turn is finished', () => {
    const b = fakeBody()
    const s = new Seating(b, false)
    s.sit({ ...armchair, rot: 2 }, open)
    for (let i = 0; i < 6; i++) { s.tick(0.1); b.step() }
    expect(s.phase).toBe('turn')
    expect(b.pose).toBe('stand')
  })

  it('refuses things that are not seats and routes that do not exist', () => {
    const b = fakeBody()
    const s = new Seating(b, false)
    expect(s.sit({ id: 'p', kind: 'plant', x: 1, z: 1, rot: 0 }, open)).toBe(false)
    expect(s.sit(armchair, () => false)).toBe(false)
    expect(s.phase).toBe('idle')
    const stuck = fakeBody({ canWalk: false })
    expect(new Seating(stuck, false).sit(armchair, open)).toBe(false)
  })
})

describe('getting up', () => {
  it('plays the stand-up for as long as the clip lasts, then walks to the front of the chair', () => {
    const b = fakeBody({ clip: 1.2 })
    const s = new Seating(b, false)
    s.sit(armchair, open)
    run(s, b)
    s.release()
    expect(s.phase).toBe('getup')
    expect(b.pose).toBe('getup')
    for (let i = 0; i < 11; i++) s.tick(0.1)
    expect(s.phase).toBe('getup')
    for (let i = 0; i < 3; i++) s.tick(0.1)
    expect(b.pose).toBe('stand')
    run(s, b, 5)
    expect(s.phase).toBe('idle')
    expect(s.item).toBeNull()
  })

  it('carries on with what was asked after getting up', () => {
    const b = fakeBody({ clip: 0.5 })
    const s = new Seating(b, false)
    s.sit(armchair, open)
    run(s, b)
    let went = false
    s.release(() => { went = true })
    expect(went).toBe(false)
    run(s, b)
    expect(went).toBe(true)
  })

  it('runs the follow-up at once when nobody is sitting', () => {
    const s = new Seating(fakeBody(), false)
    let went = false
    s.release(() => { went = true })
    expect(went).toBe(true)
  })

  it('stops walking toward a chair without a stand-up animation when told to go elsewhere', () => {
    const b = fakeBody()
    const s = new Seating(b, false)
    s.sit(armchair, open)
    let went = false
    s.release(() => { went = true })
    expect(s.phase).toBe('idle')
    expect(went).toBe(true)
    expect(b.pose).toBe('stand')
  })

  it('does not wait for animation when motion is reduced', () => {
    const b = fakeBody({ clip: 5 })
    const s = new Seating(b, true)
    s.sit(armchair, open)
    run(s, b)
    s.release()
    s.tick(0.016)
    expect(b.pose).toBe('stand')
  })

  it('falls back to a short wait when the animation has not loaded', () => {
    const b = fakeBody({ clip: undefined })
    const s = new Seating(b, false)
    s.sit(armchair, open)
    run(s, b)
    s.release()
    for (let i = 0; i < 8; i++) s.tick(0.1)
    expect(s.phase).toBe('getup')
    for (let i = 0; i < 3; i++) s.tick(0.1)
    expect(s.phase).not.toBe('getup')
  })
})

describe('when the furniture changes under someone', () => {
  it('stands them up if it was moved, turned or taken away', () => {
    for (const items of [[], [{ ...armchair, x: 4 }], [{ ...armchair, rot: 1 }], [{ ...armchair, kind: 'stool' as const }]]) {
      const b = fakeBody()
      const s = new Seating(b, false)
      s.sit(armchair, open)
      run(s, b)
      expect(s.dropIf(items)).toMatchObject({ id: 'a1' })
      expect(s.phase).toBe('idle')
      expect(b.pose).toBe('stand')
    }
  })
  it('leaves them alone if the furniture is the same', () => {
    const b = fakeBody()
    const s = new Seating(b, false)
    s.sit(armchair, open)
    run(s, b)
    expect(s.dropIf([armchair, { id: 'x', kind: 'plant', x: 0, z: 5, rot: 0 }])).toBeNull()
    expect(s.seated).toBe(true)
  })
})

describe('the stand-up animation', () => {
  const base = { moving: false, fast: false, reduceMotion: false }
  it('plays while getting up, and walking wins over it', () => {
    expect(chooseMove({ ...base, pose: 'getup' }, 0, 1)).toBe('sit-up')
    expect(chooseMove({ ...base, pose: 'getup', moving: true }, 0, 1)).toBe('walk')
  })
})
