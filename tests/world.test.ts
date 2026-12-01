import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { isPlace } from '../src/core/presence.ts'
import { neighbours, PLACE_IDS, PLACES_DEF, portalAt, resolveMove, route, type PlaceId } from '../src/world/places.ts'

const outdoor = PLACE_IDS.filter((id) => PLACES_DEF[id].kind === 'outdoor')

describe('the world map', () => {
  it('every place can be reached from home, and you can always get back', () => {
    for (const id of PLACE_IDS) {
      expect(route('home', id), `home -> ${id}`).not.toBeNull()
      expect(route(id, 'home'), `${id} -> home`).not.toBeNull()
    }
  })

  it('every way out has a way back', () => {
    for (const id of PLACE_IDS)
      for (const n of neighbours(id)) expect(neighbours(n), `${id} -> ${n} has no return`).toContain(id)
  })

  it('home is two short steps from the plaza and the plaza reaches every public place', () => {
    expect(route('home', 'plaza')).toEqual(['home', 'yard', 'plaza'])
    for (const id of ['garden', 'lawn', 'hill'] as PlaceId[]) expect(route('plaza', id)).toEqual(['plaza', id])
  })

  it('public places match the presence server; private ones do not', () => {
    for (const id of PLACE_IDS) {
      const p = PLACES_DEF[id].presence
      if (p) expect(isPlace(p)).toBe(true)
    }
    expect(PLACES_DEF.home.presence).toBeNull()
    expect(PLACES_DEF.yard.presence).toBeNull()
    expect(PLACE_IDS.filter((id) => PLACES_DEF[id].presence)).toEqual(['plaza', 'garden', 'lawn', 'hill', 'temple'])
  })

  it('you arrive somewhere you can stand, and not inside the portal that would send you straight back', () => {
    for (const id of PLACE_IDS) {
      const def = PLACES_DEF[id]
      for (const p of def.portals) {
        const dest = PLACES_DEF[p.to]
        if (dest.kind !== 'outdoor') continue
        const settled = resolveMove(dest, p.arrive.x, p.arrive.z)
        expect(Math.hypot(settled.x - p.arrive.x, settled.z - p.arrive.z), `${id} -> ${p.to} arrival is blocked`).toBeLessThan(0.05)
        expect(portalAt(dest, p.arrive.x, p.arrive.z), `${id} -> ${p.to} arrives inside a portal`).toBeNull()
      }
    }
  })

  it('spawn points are standable', () => {
    for (const id of outdoor) {
      const d = PLACES_DEF[id]
      const s = resolveMove(d, d.spawn.x, d.spawn.z)
      expect(Math.hypot(s.x - d.spawn.x, s.z - d.spawn.z)).toBeLessThan(0.05)
    }
  })

  it('seats and every portal are reachable (not inside an obstacle)', () => {
    for (const id of outdoor) {
      const d = PLACES_DEF[id]
      for (const s of d.seats) expect(Math.hypot(resolveMove(d, s.x, s.z).x - s.x, resolveMove(d, s.x, s.z).z - s.z), `${id} seat ${s.x},${s.z}`).toBeLessThan(0.05)
      for (const p of d.portals) {
        // Close enough to a portal means: some standable spot is within reach of it.
        const near = resolveMove(d, p.x, p.z)
        expect(Math.hypot(near.x - p.x, near.z - p.z), `${id} portal to ${p.to} is walled in`).toBeLessThan(1.7)
      }
    }
  })

  it('whatever a walker tries, they end up inside the place and outside every obstacle', () => {
    for (const id of outdoor) {
      const d = PLACES_DEF[id]
      fc.assert(
        fc.property(fc.double({ min: -60, max: 60, noNaN: true }), fc.double({ min: -60, max: 60, noNaN: true }), (x, z) => {
          const r = resolveMove(d, x, z)
          expect(Math.hypot(r.x, r.z)).toBeLessThanOrEqual(d.radius + 1e-6)
          for (const o of d.obstacles) expect(Math.hypot(r.x - o.x, r.z - o.z)).toBeGreaterThanOrEqual(o.r + 0.35 - 1e-6)
        }),
        { numRuns: 400 },
      )
    }
  })
})
