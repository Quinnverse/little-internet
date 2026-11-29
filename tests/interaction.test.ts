import { describe, expect, it } from 'vitest'
import { DESK_SPOT, HOTSPOT_SPOTS, holds, Interaction, neighbours, spotForDecor, spotKeys, type PlacedItem, type Spot } from '../src/room3d/interaction.ts'
import { approachOffset, assetById, seatOffset } from '../src/room3d/assets.ts'
import { isReservedCell } from '../src/core/room.ts'

/** A body that walks one unit per tick, and keeps a log of what it was told to do. */
function fakeBody(opts: { clip?: number; canWalk?: boolean } = {}) {
  const log: string[] = []
  const b = {
    x: 0, z: 0, tx: 0, tz: 0, heading: 0, pose: 'stand' as string, route: 0, lift: 0, done: false, log,
    moving: () => Math.hypot(b.tx - b.x, b.tz - b.z) > 0.01,
    routing: () => b.route > 0,
    goTo: (x: number, z: number) => { b.tx = x; b.tz = z; log.push(`goTo ${x.toFixed(2)},${z.toFixed(2)}`) },
    place: (x: number, z: number) => { b.x = b.tx = x; b.z = b.tz = z },
    turnToward: (h: number, dt: number) => { const d = h - b.heading; if (Math.abs(d) < 0.04) { b.heading = h; return true } b.heading += Math.sign(d) * Math.min(Math.abs(d), 7 * dt); return false },
    setPose: (p: string) => { b.pose = p; log.push(`pose ${p}`) },
    poseDone: () => b.done,
    setLift: (y: number) => { b.lift = y; log.push(`lift ${y}`) },
    clipLength: () => opts.clip,
    walkToCell: (cx: number, cz: number) => { log.push(`cell ${cx},${cz}`); if (opts.canWalk === false) return false; b.route = 1; return true },
    /** One frame of the world: finish a route, move the body to its target. */
    step: () => { b.route = 0; b.x = b.tx; b.z = b.tz },
  }
  return b
}
type Fake = ReturnType<typeof fakeBody>

const armchair: PlacedItem = { id: 'a1', kind: 'armchair', x: 3, z: 3, rot: 0 }
const spot = (it: PlacedItem) => spotForDecor(it)!
const open = () => true
/** The room as the game has it: its own furniture blocks its cells, and the walls end at the edge. */
const room = (blocked: [number, number][] = []) => (x: number, z: number) =>
  x >= 0 && z >= 0 && x < 6 && z < 6 && !isReservedCell(x, z) && !blocked.some(([bx, bz]) => bx === x && bz === z)

function run(s: Interaction, b: Fake, frames = 60) {
  for (let i = 0; i < frames; i++) { s.tick(0.1); b.step() }
}
function sitting(b: Fake = fakeBody({ clip: 0.8 }), sp: Spot = spot(armchair), free: (x: number, z: number) => boolean = open) {
  const s = new Interaction(b, false)
  s.go(sp, free)
  run(s, b)
  return { s, b }
}

describe('what can be used', () => {
  it('only furniture the registry gives a seat to', () => {
    expect(spotForDecor(armchair)).not.toBeNull()
    expect(spotForDecor({ ...armchair, kind: 'stool' })).not.toBeNull()
    for (const k of ['plant', 'cactus', 'floorlamp', 'basket', 'bookcase', 'jarlamp'] as const) expect(spotForDecor({ ...armchair, kind: k }), k).toBeNull()
  })
  it('long-held poses hold, one-shots end by themselves', () => {
    for (const d of ['sit', 'lie', 'floor'] as const) expect(holds(d), d).toBe(true)
    for (const d of ['use', 'pickup', 'interact'] as const) expect(holds(d), d).toBe(false)
  })
})

describe('the cell to come from first', () => {
  it('is the one the furniture faces, for every rotation', () => {
    const faces = [[0, 1], [1, 0], [0, -1], [-1, 0]]
    faces.forEach(([dx, dz], rot) => {
      const n = neighbours({ ...armchair, rot })[0]!
      expect(n).toMatchObject({ x: 3 + dx!, z: 3 + dz!, front: true })
    })
  })
  it('has the other three sides after it, none marked as the front', () => {
    const n = neighbours(armchair)
    expect(n).toHaveLength(4)
    expect(n.slice(1).every((c) => !c.front)).toBe(true)
  })
})

describe('sitting down', () => {
  it('walks to the front, steps onto the seat, turns to face the way the chair faces, then sits', () => {
    const b = fakeBody({ clip: 0.8 })
    const s = new Interaction(b, false)
    expect(s.go(spot(armchair), open)).toEqual({ ok: true })
    expect(s.phase).toBe('route')
    run(s, b)
    expect(s.active).toBe(true)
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

  it('a chair that faces +x seats the person facing +x', () => {
    const b = fakeBody({ clip: 0.8 })
    const s = new Interaction(b, false)
    s.go(spot({ ...armchair, rot: 1 }), open)
    run(s, b)
    expect(s.active).toBe(true)
    expect(b.heading).toBeCloseTo(Math.PI / 2)
  })

  it('does not sit until the turn is finished, and is not "in it" until the way in has played', () => {
    const b = fakeBody({ clip: 0.8 })
    const s = new Interaction(b, false)
    s.go(spot({ ...armchair, rot: 2 }), open)
    for (let i = 0; i < 6; i++) { s.tick(0.1); b.step() }
    expect(s.phase).toBe('turn')
    expect(b.pose).toBe('stand')
    for (let i = 0; i < 12 && s.phase === 'turn'; i++) { s.tick(0.1); b.step() }
    expect(s.phase).toBe('entering')
    expect(b.pose).toBe('sit')
    expect(s.active).toBe(false)
    for (let i = 0; i < 9; i++) s.tick(0.1)
    expect(s.active).toBe(true)
  })

  it('calls the follow-up when in position, not before', () => {
    let n = 0
    const b = fakeBody({ clip: 0.8 })
    const s = new Interaction(b, false)
    s.go(spot(armchair), open, () => { n++ })
    for (let i = 0; i < 8; i++) { s.tick(0.1); b.step() }
    expect(n).toBe(0)
    run(s, b)
    expect(n).toBe(1)
  })

  it('says why when it cannot: all sides blocked, or no route', () => {
    const none = new Interaction(fakeBody(), false)
    expect(none.go(spot(armchair), () => false)).toEqual({ ok: false, why: 'blocked' })
    expect(none.phase).toBe('idle')
    const stuck = new Interaction(fakeBody({ canWalk: false }), false)
    expect(stuck.go(spot(armchair), open)).toEqual({ ok: false, why: 'nowhere' })
    expect(stuck.phase).toBe('idle')
  })

  it('falls back to another side when the front is blocked', () => {
    const b = fakeBody()
    const s = new Interaction(b, false)
    expect(s.go(spot(armchair), room([[3, 4]])).ok).toBe(true)
    expect(b.log[0]).not.toBe('cell 3,4')
  })
})

describe('getting out', () => {
  it('plays the stand-up for as long as the clip lasts, then walks to the front of the chair', () => {
    const { s, b } = sitting(fakeBody({ clip: 1.2 }))
    s.release()
    expect(s.phase).toBe('leaving')
    expect(b.pose).toBe('getup')
    expect(b.lift).toBe(0)
    for (let i = 0; i < 11; i++) s.tick(0.1)
    expect(s.phase).toBe('leaving')
    for (let i = 0; i < 3; i++) s.tick(0.1)
    expect(b.pose).toBe('stand')
    run(s, b, 5)
    expect(s.phase).toBe('idle')
    expect(s.spot).toBeNull()
  })

  it('carries on with what was asked afterwards', () => {
    const { s, b } = sitting(fakeBody({ clip: 0.5 }))
    let went = false
    s.release(() => { went = true })
    expect(went).toBe(false)
    run(s, b)
    expect(went).toBe(true)
  })

  it('runs the follow-up at once when there is nothing to get out of', () => {
    let went = false
    new Interaction(fakeBody(), false).release(() => { went = true })
    expect(went).toBe(true)
  })

  it('stops a walk toward the furniture without a stand-up animation', () => {
    const b = fakeBody()
    const s = new Interaction(b, false)
    s.go(spot(armchair), open)
    let went = false
    s.release(() => { went = true })
    expect(s.phase).toBe('idle')
    expect(went).toBe(true)
    expect(b.pose).toBe('stand')
  })

  it('can be cancelled while the way in is still playing', () => {
    const b = fakeBody({ clip: 5 })
    const s = new Interaction(b, false)
    s.go(spot(armchair), open)
    for (let i = 0; i < 40 && s.phase !== 'entering'; i++) { s.tick(0.1); b.step() }
    expect(s.phase).toBe('entering')
    s.release()
    expect(s.phase).toBe('idle')
    expect(b.lift).toBe(0)
    expect(b.pose).toBe('stand')
  })

  it('does not wait for animation when motion is reduced', () => {
    const b = fakeBody({ clip: 5 })
    const s = new Interaction(b, true)
    s.go(spot(armchair), open)
    run(s, b, 20)
    expect(s.active).toBe(true)
    s.release()
    s.tick(0.016)
    expect(b.pose).toBe('stand')
  })

  it('falls back to a short wait when the animation has not loaded', () => {
    const { s } = sitting(fakeBody({ clip: undefined }))
    s.release()
    for (let i = 0; i < 8; i++) s.tick(0.1)
    expect(s.phase).toBe('leaving')
    for (let i = 0; i < 3; i++) s.tick(0.1)
    expect(s.phase).not.toBe('leaving')
  })
})

describe('when the furniture changes under someone', () => {
  it('stands them up if it was moved, turned, replaced or taken away', () => {
    for (const items of [[], [{ ...armchair, x: 4 }], [{ ...armchair, rot: 1 }], [{ ...armchair, kind: 'stool' as const }]]) {
      const { s, b } = sitting()
      expect(s.dropIf(spotKeys(items))).toMatchObject({ key: expect.stringContaining('a1') })
      expect(s.phase).toBe('idle')
      expect(b.pose).toBe('stand')
      expect(b.lift).toBe(0)
    }
  })
  it('leaves them alone if the furniture is the same', () => {
    const { s } = sitting()
    expect(s.dropIf(spotKeys([armchair, { id: 'x', kind: 'plant', x: 0, z: 5, rot: 0 }]))).toBeNull()
    expect(s.active).toBe(true)
  })
})

describe('the chair at the desk', () => {
  it('is entered from the side; the owner is lifted to the seat height and faces the desk', () => {
    const b = fakeBody({ clip: 0.8 })
    const s = new Interaction(b, false)
    expect(s.go(DESK_SPOT, room()).ok).toBe(true)
    run(s, b)
    expect(s.active).toBe(true)
    expect(b.lift).toBeCloseTo(DESK_SPOT.at.y)
    expect(b.x).toBeCloseTo(DESK_SPOT.at.x)
    expect(b.z).toBeCloseTo(DESK_SPOT.at.z)
    expect(b.heading).toBeCloseTo(DESK_SPOT.heading, 1)
    // The side of the chair first (x 2.05), never straight at it from the back (x 1.5).
    expect(b.log.filter((l) => l.startsWith('goTo'))[0]).toMatch(/^goTo 2\.05/)
  })

  it('still gets in when a lamp stands beside the chair: it comes up the strip on the chair\'s east side', () => {
    const b = fakeBody({ clip: 0.8 })
    const s = new Interaction(b, false)
    expect(s.go(DESK_SPOT, room([[2, 1]])).ok).toBe(true)
    expect(b.log[0]).toBe('cell 1,2')
    run(s, b)
    expect(s.active).toBe(true)
    // Never through the backrest: every step before the seat stays east of the chair's right edge (1.75).
    const xs = b.log.filter((l) => l.startsWith('goTo')).map((l) => Number(l.split(' ')[1]!.split(',')[0]))
    expect(xs.slice(0, -1).every((x) => x > 1.75)).toBe(true)
  })

  it('has no way in only when the cell behind the chair is blocked as well', () => {
    const s = new Interaction(fakeBody(), false)
    expect(s.go(DESK_SPOT, room([[2, 1], [1, 2]]))).toEqual({ ok: false, why: 'blocked' })
  })

  it('the chair\'s own cell is reserved, and the route still crosses it (that is the strip beside the chair)', () => {
    expect(isReservedCell(DESK_SPOT.own.x, DESK_SPOT.own.z)).toBe(true)
    expect(room()(1, 1)).toBe(false)
    expect(new Interaction(fakeBody(), false).go(DESK_SPOT, room([[2, 1]])).ok).toBe(true)
  })

  it('the way in from behind uses only cells nobody can put furniture on', () => {
    const back = DESK_SPOT.approaches[1]!
    expect(back).toMatchObject({ x: 1, z: 2 })
    expect(back.path!.map((p) => [Math.floor(p.x), Math.floor(p.z)])).toEqual([[1, 2], [1, 1]])
  })

  it('opens what it came for once seated, and not if they were stopped on the way', () => {
    let opened = 0
    const b = fakeBody({ clip: 0.8 })
    const s = new Interaction(b, false)
    s.go(DESK_SPOT, room(), () => { opened++ })
    run(s, b)
    expect(opened).toBe(1)
    const b2 = fakeBody()
    const s2 = new Interaction(b2, false)
    s2.go(DESK_SPOT, room(), () => { opened++ })
    s2.release()
    run(s2, b2)
    expect(opened).toBe(1)
  })

  it('runs the follow-up straight away if they are already in it', () => {
    const { s } = sitting(fakeBody({ clip: 0.8 }), DESK_SPOT, room())
    let opened = false
    s.go(DESK_SPOT, room(), () => { opened = true })
    expect(opened).toBe(true)
  })

  it('is never dropped when the decor changes: it is part of the room', () => {
    const { s } = sitting(fakeBody({ clip: 0.8 }), DESK_SPOT, room())
    expect(s.dropIf(spotKeys([]))).toBeNull()
    expect(s.active).toBe(true)
  })
})

describe('lying down', () => {
  const bed: Spot = {
    key: 'builtin:bed', doing: 'lie', at: { x: 4.5, z: 3.5, y: 0.3 }, heading: Math.PI / 2, own: { x: 4, z: 3 },
    approaches: [{ x: 3, z: 3, path: [{ x: 3.5, z: 3.5 }] }],
  }
  it('lies down with the lie animations, lifted to the mattress, and gets up with lie-up', () => {
    const b = fakeBody({ clip: 3 })
    const s = new Interaction(b, false)
    s.go(bed, room())
    run(s, b, 80)
    expect(s.active).toBe(true)
    expect(b.pose).toBe('lie')
    expect(b.lift).toBeCloseTo(0.3)
    s.release()
    expect(b.pose).toBe('lieup')
    expect(b.lift).toBe(0)
  })
})

describe('one-shot actions (using, picking up)', () => {
  const crt: Spot = {
    key: 'builtin:crt', doing: 'use', at: { x: 1.5, z: 2.2, y: 0 }, heading: 0, own: { x: 1, z: 0 },
    approaches: [{ x: 1, z: 2, path: [{ x: 1.5, z: 2.2 }] }],
  }
  it('without anything waiting for it, plays once and the person is back on their feet by themselves', () => {
    const b = fakeBody({ clip: 1.6 })
    const s = new Interaction(b, false)
    s.go(crt, room())
    run(s, b, 30)
    expect(b.pose).toBe('use')
    expect(b.lift).toBe(0)
    // Still playing: it is not over until the clip is.
    expect(s.busy).toBe(true)
    b.done = true
    run(s, b, 20)
    expect(s.phase).toBe('idle')
    expect(b.pose).toBe('stand')
  })

  it('with a panel waiting, it opens after the clip, not before, and they stay at the furniture until it is put away', () => {
    const b = fakeBody({ clip: 1.6 })
    const s = new Interaction(b, false)
    let opened = 0
    s.go(crt, room(), () => { opened++ })
    run(s, b, 30)
    expect(b.pose).toBe('use')
    expect(opened).toBe(0)
    b.done = true
    run(s, b, 20)
    expect(opened).toBe(1)
    // Standing there, in place, with the thing open: not walked away, not "idle".
    expect(s.active).toBe(true)
    expect(b.pose).toBe('stand')
    const at = { x: b.x, z: b.z }
    run(s, b, 60)
    expect(opened).toBe(1)
    expect({ x: b.x, z: b.z }).toEqual(at)
    // Putting the panel away frees them where they stand.
    s.release()
    expect(s.phase).toBe('idle')
    expect(s.spot).toBeNull()
  })

  it('walking away before the clip ends means the panel never opens', () => {
    const b = fakeBody({ clip: 1.6 })
    const s = new Interaction(b, false)
    let opened = 0
    s.go(crt, room(), () => { opened++ })
    run(s, b, 30)
    s.release()
    b.done = true
    run(s, b, 40)
    expect(opened).toBe(0)
    expect(s.phase).toBe('idle')
  })
})

describe("the room's own furniture as spots", () => {
  const all = Object.entries(HOTSPOT_SPOTS)
  it('every spot is on built-in furniture, comes in from free cells, and stands inside the room', () => {
    for (const [id, sp] of all) {
      expect(isReservedCell(sp.own.x, sp.own.z), `${id} own cell is built-in furniture`).toBe(true)
      expect(sp.approaches.length, id).toBeGreaterThan(0)
      for (const a of sp.approaches) {
        // The desk chair is reached through its reserved strip; every other approach is an ordinary free cell.
        if (sp.key !== 'builtin:desk-chair') expect(isReservedCell(a.x, a.z), `${id} approach ${a.x},${a.z}`).toBe(false)
      }
      expect(sp.at.x).toBeGreaterThan(0)
      expect(sp.at.x).toBeLessThan(6)
      expect(sp.at.z).toBeGreaterThan(0)
      expect(sp.at.z).toBeLessThan(6)
    }
  })
  it('every spot is known to the room, so one that vanishes is noticed', () => {
    const keys = spotKeys([])
    for (const [id, sp] of all) expect(keys.has(sp.key), id).toBe(true)
  })
  it('the standing point is within a step of an approach cell, so the last step is short and cannot cut through furniture', () => {
    for (const [id, sp] of all) {
      const near = Math.min(...sp.approaches.map((a) => Math.hypot(sp.at.x - (a.x + 0.5), sp.at.z - (a.z + 0.5))))
      expect(near, id).toBeLessThan(1)
    }
  })
  it('from the room as it is, each can be walked up to', () => {
    for (const [id, sp] of all) {
      const b = fakeBody({ clip: 1 })
      const s = new Interaction(b, false)
      expect(s.go(sp, room()).ok, id).toBe(true)
    }
  })
})
