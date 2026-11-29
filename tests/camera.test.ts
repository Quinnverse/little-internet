import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { blockers, CameraController, keepClear, limitsFor, nearestAz, orbitPosition, type CamWorld, type Occluder, type Pose } from '../src/room3d/camera.ts'
import { DEFAULT_VIEW, VIEWS, viewFor } from '../src/room3d/assets.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const box = (id: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Occluder => ({ id, box: new THREE.Box3(V(x0, y0, z0), V(x1, y1, z1)) })
const overview: Pose = { az: Math.PI / 4, pol: 1.3, radius: 7.2, tgt: V(3, 1, 3) }
const room = new THREE.Box3(V(0.2, 0.2, 0.2), V(5.9, 2.55, 5.9))
const world = (occluders: Occluder[] = [], extra: Partial<CamWorld> = {}): CamWorld => ({ occluders, room, ...extra })
const settle = (c: CameraController, w: CamWorld, n = 120) => {
  let f = c.update(0.016, w)
  for (let i = 0; i < n; i++) f = c.update(0.016, w)
  return f
}

describe('angles', () => {
  it('picks the equivalent angle nearest the current one, so the camera turns the short way', () => {
    expect(nearestAz(0.1, 0.1 + Math.PI * 2)).toBeCloseTo(0.1)
    expect(nearestAz(6.2, 0.1)).toBeCloseTo(0.1 + Math.PI * 2)
    expect(nearestAz(-3, Math.PI)).toBeCloseTo(-Math.PI)
  })
})

describe('what each mode allows', () => {
  const base = { radius: 7.2, pol: 1.3 }
  it('lets the overview turn all the way round and pan, and a closeup only a little and not pan', () => {
    expect(limitsFor('overview', base).azSpan).toBeNull()
    expect(limitsFor('overview', base).pan).toBe(true)
    expect(limitsFor('closeup', base).azSpan).toBeGreaterThan(0)
    expect(limitsFor('closeup', base).pan).toBe(false)
  })
  it('gets closer for hands-on work than for a closeup', () => {
    expect(limitsFor('operate', base).minRadius).toBeLessThan(limitsFor('closeup', base).minRadius)
  })
  it('only the modes that follow the owner follow them', () => {
    const f = (['overview', 'follow', 'free', 'closeup', 'shoulder', 'operate', 'tryon', 'decorate', 'outdoor'] as const).filter((m) => limitsFor(m, base).follows)
    expect(f.sort()).toEqual(['follow', 'outdoor', 'tryon'])
  })
  it('a shot can narrow the zoom range', () => {
    const l = limitsFor('closeup', base, { mode: 'closeup', pose: overview, minRadius: 0.5, maxRadius: 2 })
    expect([l.minRadius, l.maxRadius]).toEqual([0.5, 2])
  })
})

describe('turning and zooming', () => {
  it('keeps the zoom between the mode\'s limits', () => {
    const c = new CameraController(overview)
    c.zoom(0.001)
    expect(c.want.radius).toBeCloseTo(c.limits.minRadius)
    c.zoom(1000)
    expect(c.want.radius).toBeCloseTo(c.limits.maxRadius)
  })
  it('a framed view can only be turned a little either side of its shot', () => {
    const c = new CameraController(overview)
    c.enter({ mode: 'closeup', pose: { az: 0.1, pol: 1.2, radius: 2.5, tgt: V(1.4, 1.5, 0.4) } })
    c.rotate(5)
    expect(c.want.az).toBeCloseTo(0.1 + c.limits.azSpan!)
    c.rotate(-20)
    expect(c.want.az).toBeCloseTo(0.1 - c.limits.azSpan!)
  })
  it('the overview turns freely', () => {
    const c = new CameraController(overview)
    c.rotate(10)
    expect(c.want.az).toBeCloseTo(overview.az + 10)
  })
  it('panning works in the overview and is clamped to the house, and does nothing in a closeup', () => {
    const c = new CameraController(overview)
    c.pan(V(100, 100, 100))
    expect(c.want.tgt.x).toBeCloseTo(c.panMax.x)
    expect(c.want.tgt.y).toBeCloseTo(c.panMax.y)
    const d = new CameraController(overview)
    d.enter({ mode: 'closeup', pose: overview })
    const before = d.want.tgt.clone()
    d.pan(V(2, 0, 2))
    expect(d.want.tgt.equals(before)).toBe(true)
  })
})

describe('going to a view and coming back', () => {
  const shot = (az: number) => ({ mode: 'closeup' as const, pose: { az, pol: 1.2, radius: 2.5, tgt: V(1.4, 1.5, 0.4) } })
  it('returns to the room as it was', () => {
    const c = new CameraController(overview)
    c.rotate(0.7)
    const was = c.want.az
    c.enter(shot(0.1))
    expect(c.mode).toBe('closeup')
    expect(c.leave()).toBe(true)
    expect(c.mode).toBe('overview')
    expect(c.want.az).toBeCloseTo(was)
    expect(c.want.radius).toBeCloseTo(7.2)
  })
  it('going from one closeup to another still returns to the room, not to the first closeup', () => {
    const c = new CameraController(overview)
    c.enter(shot(0.1))
    c.enter(shot(1.0))
    c.leave()
    expect(c.mode).toBe('overview')
    expect(c.want.radius).toBeCloseTo(7.2)
  })
  it('has nothing to return to when nothing was entered, and leaving twice does nothing the second time', () => {
    const c = new CameraController(overview)
    expect(c.leave()).toBe(false)
    c.enter(shot(0.1))
    expect(c.leave()).toBe(true)
    expect(c.leave()).toBe(false)
  })
  it('remembers the mode too: back from a closeup to the free camera is the free camera', () => {
    const c = new CameraController(overview)
    c.setMode('free')
    c.enter(shot(0.1))
    c.leave()
    expect(c.mode).toBe('free')
  })
  it('a cut forgets the way back', () => {
    const c = new CameraController(overview)
    c.enter(shot(0.1))
    c.dropReturn()
    expect(c.hasReturn).toBe(false)
  })
  it('turns the short way when flying to an angle a full turn away', () => {
    const c = new CameraController({ ...overview, az: 6.2 })
    c.flyTo({ ...overview, az: 0.1 })
    expect(c.want.az).toBeCloseTo(0.1 + Math.PI * 2)
  })
  it('hands-on work hides the owner, a closeup does not', () => {
    const c = new CameraController(overview)
    c.enter({ ...shot(0.1), mode: 'operate', hideAvatar: true })
    expect(c.hidesAvatar).toBe(true)
    c.leave()
    expect(c.hidesAvatar).toBe(false)
  })
})

describe('motion', () => {
  it('eases toward the wanted pose and gets there', () => {
    const c = new CameraController(overview)
    c.flyTo({ az: 1, pol: 1, radius: 3, tgt: V(1, 1, 1) })
    c.update(0.016, world())
    expect(c.cur.radius).toBeGreaterThan(3)
    expect(c.cur.radius).toBeLessThan(7.2)
    settle(c, world(), 400)
    expect(c.cur.radius).toBeCloseTo(3, 2)
  })
  it('cuts straight there when motion is reduced', () => {
    const c = new CameraController(overview)
    c.reduceMotion = true
    c.flyTo({ az: 1, pol: 1, radius: 3, tgt: V(1, 1, 1) })
    expect(c.cur.radius).toBe(3)
    expect(c.cur.az).toBe(1)
  })
  it('a follow view keeps the owner in the middle as they walk', () => {
    const c = new CameraController(overview)
    c.setMode('follow')
    const owner = V(4, 0, 4)
    settle(c, world([], { owner }))
    expect(c.cur.tgt.x).toBeCloseTo(4, 1)
    owner.set(1, 0, 2)
    settle(c, world([], { owner }))
    expect(c.cur.tgt.x).toBeCloseTo(1, 1)
    expect(c.cur.tgt.z).toBeCloseTo(2, 1)
  })
  it('the overview does not follow the owner', () => {
    const c = new CameraController(overview)
    settle(c, world([], { owner: V(5, 0, 5) }))
    expect(c.cur.tgt.x).toBeCloseTo(3)
  })
})

describe('what stands in the way', () => {
  it('sees a box between the target and the camera, and not one behind either end', () => {
    const t = V(0, 1, 0), cam = V(0, 1, 6)
    expect(blockers(t, cam, [box('lamp', -0.2, 0, 2, 0.2, 2, 2.4)])).toEqual(['lamp'])
    expect(blockers(t, cam, [box('behind', -0.2, 0, 7, 0.2, 2, 7.4)])).toEqual([])
    expect(blockers(t, cam, [box('beside', 1, 0, 2, 1.4, 2, 2.4)])).toEqual([])
    expect(blockers(t, cam, [box('inside-cam', -1, 0, 5, 1, 2, 7)])).toEqual([])
  })
  it('never counts the thing being looked at', () => {
    const t = V(0, 1, 0)
    expect(blockers(t, V(0, 1, 6), [box('desk', -1, 0, -1, 1, 2, 1)])).toEqual([])
  })
  it('counts something just beside the line as in the way: it still covers part of the picture', () => {
    expect(blockers(V(0, 1, 0), V(0, 1, 6), [box('shade', 0.1, 0, 2, 0.5, 2, 2.4)])).toEqual(['shade'])
  })
  it('does not count something well to the side', () => {
    expect(blockers(V(0, 1, 0), V(0, 1, 6), [box('far', 0.6, 0, 2, 1.0, 2, 2.4)])).toEqual([])
  })
  it('pulls a camera that would be outside the room back in, along its line to the target', () => {
    const t = V(2, 1.2, 1)
    const out = keepClear(t, V(2, 1.2, -4), room, [], 0.1)
    expect(out.z).toBeGreaterThanOrEqual(room.min.z - 1e-6)
    expect(out.x).toBeCloseTo(2)
  })
  it('pulling in stops at the wall and keeps the distance it can, instead of collapsing onto the target', () => {
    const t = V(1.5, 0.6, 1.55)
    const raw = orbitPosition({ az: -Math.PI / 2, pol: 1.25, radius: 3, tgt: t })
    const out = keepClear(t, raw, room, [], 0.15)
    expect(out.distanceTo(t)).toBeGreaterThan(1)
    expect(out.x).toBeGreaterThanOrEqual(room.min.x - 1e-6)
    // Still on the same side of the target, on the line to where it wanted to be.
    expect(out.x).toBeLessThan(t.x)
  })
  it('stepping out of furniture keeps a useful distance too', () => {
    const t = V(1, 1, 1)
    const sofa = box('sofa', 2.5, 0, 2.5, 4, 1, 4)
    expect(keepClear(t, V(3, 0.5, 3), room, [sofa], 0.1).distanceTo(t)).toBeGreaterThan(1)
  })
  it('a camera that is already fine is not moved', () => {
    const t = V(3, 1, 3)
    const p = V(3, 1.5, 5)
    expect(keepClear(t, p, room, [], 0.1).distanceTo(p)).toBeLessThan(1e-9)
  })
  it('keeps the camera out of furniture', () => {
    const t = V(1, 1, 1)
    const sofa = box('sofa', 2.5, 0, 2.5, 4, 1, 4)
    const out = keepClear(t, V(3, 0.5, 3), room, [sofa], 0.1)
    expect(sofa.box.clone().expandByScalar(0.1).containsPoint(out)).toBe(false)
  })
  it('never lets the camera go below the floor', () => {
    expect(keepClear(V(1, 0.1, 1), V(1, -3, 5), null, [], 0.1).y).toBeGreaterThan(0)
  })
})

describe('clearing the view', () => {
  // The owner sits in the desk chair at about (1.5, 0.6, 1.55); the floor lamp stands at cell (2,1), east of the chair.
  const target = V(1.5, 0.6, 1.55)
  const lamp = box('decor:lamp-1', 2.2, 0, 1.2, 2.8, 1.7, 1.8)

  it('a closeup turns aside until nothing is in front', () => {
    const c = new CameraController({ az: Math.PI / 2, pol: 1.2, radius: 2.4, tgt: target })
    c.enter({ mode: 'closeup', pose: { az: Math.PI / 2, pol: 1.2, radius: 2.4, tgt: target }, safe: 0.1 })
    const f = settle(c, world([lamp]))
    expect(blockers(target, f.position, [lamp])).toEqual([])
    expect(f.blocked).toEqual([])
    // It did turn: the straight-on position would have been blocked.
    const straight = keepClear(target, orbitPosition(c.cur, Math.PI / 2), room, [lamp], 0.1)
    expect(blockers(target, straight, [lamp])).toEqual(['decor:lamp-1'])
  })

  it('the free camera does not turn: it reports what is in the way, to be faded', () => {
    const c = new CameraController({ az: Math.PI / 2, pol: 1.2, radius: 2.4, tgt: target })
    c.setMode('free')
    const f = settle(c, world([lamp]))
    expect(f.blocked).toContain('decor:lamp-1')
  })

  it('the decorate camera ignores things in the way (it looks from above and must see everything)', () => {
    const c = new CameraController({ az: Math.PI / 2, pol: 0.9, radius: 5, tgt: target })
    c.setMode('decorate')
    expect(settle(c, world([lamp])).blocked).toEqual([])
  })

  it('gives up turning after a limited search and still returns a position inside the room', () => {
    const wall = [box('a', 0, 0, 0, 6, 2.5, 6)]
    const t = V(5.5, 1, 5.5)
    const c = new CameraController({ az: 1, pol: 1.2, radius: 2, tgt: t })
    c.enter({ mode: 'closeup', pose: { az: 1, pol: 1.2, radius: 2, tgt: t } })
    const f = settle(c, world(wall))
    expect(Number.isFinite(f.position.x + f.position.y + f.position.z)).toBe(true)
  })

  it('reduced motion turns aside at once', () => {
    const c = new CameraController({ az: Math.PI / 2, pol: 1.2, radius: 2.4, tgt: target })
    c.reduceMotion = true
    c.enter({ mode: 'closeup', pose: { az: Math.PI / 2, pol: 1.2, radius: 2.4, tgt: target }, safe: 0.1 })
    const f = c.update(0.016, world([lamp]))
    expect(blockers(target, f.position, [lamp])).toEqual([])
  })
})

describe('the registry frames furniture', () => {
  it('has the shots that used to be written into the view, unchanged', () => {
    expect(VIEWS.computer).toMatchObject({ az: 0.08, radius: 2.65 })
    expect(VIEWS.records).toMatchObject({ az: 0.08, radius: 2.75, look: [0.1, -0.12, 0] })
    expect(VIEWS.computer!.seated).toEqual({ seat: 'builtin:desk-chair', az: 0.62 })
  })
  it('falls back to the default for anything it does not know, and the default looks a little below the anchor', () => {
    expect(viewFor('nothing-here')).toBe(DEFAULT_VIEW)
    expect(DEFAULT_VIEW.look![1]).toBeLessThan(0)
  })
  it('hands-on views come closer than the closeup', () => {
    for (const [id, v] of Object.entries(VIEWS)) if (v.operate?.radius) expect(v.operate.radius, id).toBeLessThan(v.radius!)
  })
})
