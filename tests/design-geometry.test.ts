import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  angleAround,
  centerOf,
  fromDesignBox,
  magnetAngle,
  resizeRotated,
  rotatePoint,
  snapAngle,
  snapEdges,
  snapMove,
  toDesignBox,
  unionRect,
  wrapAngle,
  type Handle,
  type Rect,
} from '../src/editor/ui/atelier/geometry.ts'

const canvas = { w: 1000, h: 800 }
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps

describe('snapMove', () => {
  it('snaps edges and centre to the page', () => {
    const left = snapMove({ x: 4, y: 100, w: 100, h: 100 }, [], canvas, 6)
    expect(left.dx).toBe(-4)
    expect(left.guides).toEqual([{ axis: 'x', at: 0, from: 0, to: 800 }])
    const centre = snapMove({ x: 447, y: 100, w: 100, h: 100 }, [], canvas, 6)
    expect(centre.dx).toBe(3)
    const right = snapMove({ x: 897, y: 100, w: 100, h: 100 }, [], canvas, 6)
    expect(right.dx).toBe(3)
  })

  it('snaps to other widgets and draws the guide between them', () => {
    const other = { x: 300, y: 100, w: 200, h: 100 }
    const s = snapMove({ x: 302, y: 400, w: 100, h: 100 }, [other], canvas, 6)
    expect(s.dx).toBe(-2)
    expect(s.guides[0]).toMatchObject({ axis: 'x', at: 300, from: 100, to: 500 })
    // Moving widget's top meets the other's bottom.
    const v = snapMove({ x: 700, y: 203, w: 100, h: 100 }, [other], canvas, 6)
    expect(v.dy).toBe(-3)
  })

  it('does nothing outside the threshold', () => {
    expect(snapMove({ x: 20, y: 20, w: 100, h: 100 }, [], canvas, 6)).toEqual({ dx: 0, dy: 0, guides: [] })
  })

  it('property: the correction is within the threshold, and applying it lands on a target line', () => {
    const rect = fc.record({ x: fc.integer({ min: 0, max: 900 }), y: fc.integer({ min: 0, max: 700 }), w: fc.integer({ min: 20, max: 300 }), h: fc.integer({ min: 20, max: 300 }) })
    fc.assert(
      fc.property(rect, fc.array(rect, { maxLength: 5 }), fc.integer({ min: 1, max: 12 }), (m, others, th) => {
        const s = snapMove(m, others, canvas, th)
        expect(Math.abs(s.dx)).toBeLessThanOrEqual(th)
        expect(Math.abs(s.dy)).toBeLessThanOrEqual(th)
        const moved = { ...m, x: m.x + s.dx, y: m.y + s.dy }
        for (const g of s.guides) {
          const lines = g.axis === 'x' ? [moved.x, moved.x + moved.w / 2, moved.x + moved.w] : [moved.y, moved.y + moved.h / 2, moved.y + moved.h]
          expect(lines.some((l) => near(l, g.at))).toBe(true)
        }
        // Snapping again at the snapped place changes nothing.
        const again = snapMove(moved, others, canvas, th)
        expect(again.dx).toBe(0)
        expect(again.dy).toBe(0)
      }),
      { numRuns: 300 },
    )
  })
})

describe('snapEdges', () => {
  it('snaps a dragged right edge to the page edge', () => {
    const r = snapEdges({ x: 800, y: 100, w: 196, h: 100 }, { right: true }, [], canvas, 6)
    expect(r.rect).toEqual({ x: 800, y: 100, w: 200, h: 100 })
  })
  it('snaps a dragged left edge and keeps the right edge fixed', () => {
    const r = snapEdges({ x: 5, y: 100, w: 195, h: 100 }, { left: true }, [], canvas, 6)
    expect(r.rect.x).toBe(0)
    expect(r.rect.x + r.rect.w).toBe(200)
  })
})

describe('angles', () => {
  it('wraps and snaps', () => {
    expect(wrapAngle(190)).toBe(-170)
    expect(wrapAngle(-190)).toBe(170)
    expect(wrapAngle(540)).toBe(180)
    expect(snapAngle(22, 15)).toBe(15)
    expect(snapAngle(23, 15)).toBe(30)
    expect(snapAngle(-97, 15)).toBe(-90)
    expect(snapAngle(179, 15)).toBe(180)
    expect(snapAngle(-179, 15)).toBe(180)
  })
  it('magnet pulls close angles to the quarter turns only', () => {
    expect(magnetAngle(2)).toBe(0)
    expect(magnetAngle(-88)).toBe(-90)
    expect(magnetAngle(178)).toBe(180)
    expect(magnetAngle(10)).toBe(10)
  })
  it('angle around a centre: 0 above, 90 to the right', () => {
    const c = { x: 100, y: 100 }
    expect(angleAround(c, { x: 100, y: 0 })).toBeCloseTo(0)
    expect(angleAround(c, { x: 200, y: 100 })).toBeCloseTo(90)
    expect(angleAround(c, { x: 100, y: 200 })).toBeCloseTo(180)
    expect(angleAround(c, { x: 0, y: 100 })).toBeCloseTo(-90)
  })
  it('property: snapped angles are multiples of the step inside (-180, 180]', () => {
    fc.assert(
      fc.property(fc.double({ min: -720, max: 720, noNaN: true }), fc.constantFrom(5, 15, 45), (a, step) => {
        const s = snapAngle(a, step)
        expect(s).toBeGreaterThan(-180)
        expect(s).toBeLessThanOrEqual(180)
        expect(near(s / step, Math.round(s / step))).toBe(true)
      }),
    )
  })
})

describe('resizeRotated', () => {
  const o = { minW: 40, minH: 30 }
  const corner = (r: Rect, angle: number, h: Handle) => {
    const sx = h.endsWith('e') ? 1 : -1
    const sy = h.startsWith('s') ? 1 : -1
    const p = rotatePoint({ x: (sx * r.w) / 2, y: (sy * r.h) / 2 }, angle)
    return { x: centerOf(r).x + p.x, y: centerOf(r).y + p.y }
  }
  const opposite: Record<Handle, Handle> = { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne' }

  it('unrotated: dragging the south-east corner grows the box', () => {
    expect(resizeRotated({ x: 100, y: 100, w: 200, h: 100 }, 0, 'se', { x: 30, y: 20 }, o)).toEqual({ x: 100, y: 100, w: 230, h: 120 })
    expect(resizeRotated({ x: 100, y: 100, w: 200, h: 100 }, 0, 'nw', { x: -30, y: -20 }, o)).toEqual({ x: 70, y: 80, w: 230, h: 120 })
  })
  it('respects the minimum size', () => {
    const r = resizeRotated({ x: 100, y: 100, w: 200, h: 100 }, 0, 'se', { x: -500, y: -500 }, o)
    expect(r).toMatchObject({ w: 40, h: 30 })
  })
  it('keeps proportions with aspect', () => {
    const r = resizeRotated({ x: 0, y: 0, w: 200, h: 100 }, 0, 'se', { x: 100, y: 0 }, { ...o, aspect: true })
    expect(r.w / r.h).toBeCloseTo(2)
  })
  it('property: the opposite corner never moves (any angle, any corner), sizes stay positive', () => {
    const rect = fc.record({ x: fc.integer({ min: 0, max: 500 }), y: fc.integer({ min: 0, max: 500 }), w: fc.integer({ min: 40, max: 400 }), h: fc.integer({ min: 30, max: 400 }) })
    fc.assert(
      fc.property(rect, fc.integer({ min: -180, max: 180 }), fc.constantFrom<Handle>('nw', 'ne', 'se', 'sw'), fc.integer({ min: -300, max: 300 }), fc.integer({ min: -300, max: 300 }), fc.boolean(), (r, angle, h, dx, dy, aspect) => {
        const out = resizeRotated(r, angle, h, { x: dx, y: dy }, { ...o, aspect })
        expect(out.w).toBeGreaterThanOrEqual(o.minW - 1e-9)
        expect(out.h).toBeGreaterThanOrEqual(o.minH - 1e-9)
        const before = corner(r, angle, opposite[h])
        const after = corner(out, angle, opposite[h])
        expect(near(before.x, after.x, 1e-6) && near(before.y, after.y, 1e-6)).toBe(true)
      }),
      { numRuns: 300 },
    )
  })
  it('property: no movement means no change', () => {
    fc.assert(
      fc.property(fc.integer({ min: -180, max: 180 }), fc.constantFrom<Handle>('nw', 'ne', 'se', 'sw'), (angle, h) => {
        const r = { x: 50, y: 60, w: 200, h: 120 }
        const out = resizeRotated(r, angle, h, { x: 0, y: 0 }, o)
        for (const k of ['x', 'y', 'w', 'h'] as const) expect(near(out[k], r[k], 1e-9)).toBe(true)
      }),
    )
  })
})

describe('units', () => {
  it('converts between design and canvas pixels', () => {
    const b = { x: 25, y: 40, w: 50, h: 120 }
    expect(fromDesignBox(b, 800)).toEqual({ x: 200, y: 40, w: 400, h: 120 })
    expect(toDesignBox(fromDesignBox(b, 800), 800)).toEqual(b)
    expect(unionRect([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 5, w: 10, h: 30 }])).toEqual({ x: 0, y: 0, w: 30, h: 35 })
    expect(unionRect([])).toBeUndefined()
  })
})
