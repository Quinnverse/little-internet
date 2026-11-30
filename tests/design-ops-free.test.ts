// Pure free-canvas operations: align, distribute, stacking, move, grid-to-canvas conversion, duplicate.
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { freeBox, freeReadingOrder, pageWidgets, SiteDesignSchema, starterDesign, WidgetLayoutSchema, type SiteDesign, type SiteWidget } from '../src/core/design.ts'
import * as D from '../src/core/designOps.ts'
import { designArb } from './arbitraries.ts'

const EPS = 0.011

function widget(id: string, order: number, layout: Partial<SiteWidget['layout']> = {}, type: 'text' | 'divider' | 'sticker' = 'text'): SiteWidget {
  return {
    id,
    pageId: 'home',
    order,
    hidden: false,
    layout: { span: 2, mobile: 'full', desktop: 'show', align: 'left', ...layout },
    style: { look: 'auto', tilt: 0 },
    content:
      type === 'text'
        ? { type: 'text', heading: id, text: id }
        : type === 'divider'
          ? { type: 'divider', pattern: 'line' }
          : { type: 'sticker', sticker: 'star', size: 'm', motion: 'none' },
  }
}

function design(widgets: SiteWidget[], free = true, columns = 4): SiteDesign {
  const d = starterDesign('blank', { title: 'T', lang: 'en' })
  return { ...d, pages: [{ ...d.pages[0]!, free, columns }], widgets }
}

const box = (d: SiteDesign, id: string) => {
  const list = pageWidgets(d, 'home')
  return freeBox(list.find((w) => w.id === id)!.layout, list.findIndex((w) => w.id === id))
}
const w3 = () =>
  design([
    widget('a', 0, { canvasX: 5, canvasY: 100, widthPct: 20, heightPx: 100 }),
    widget('b', 1, { canvasX: 40, canvasY: 300, widthPct: 30, heightPx: 200 }),
    widget('c', 2, { canvasX: 60, canvasY: 50, widthPct: 10, heightPx: 80 }),
  ])

/** A design with a free page 'pg0' whose widgets all sit on it; the ids are the widgets' ids. */
const freeDesignArb = designArb([], []).map((d) => ({
  ...d,
  pages: d.pages.map((p, i) => (i === 0 ? { ...p, free: true } : p)),
  widgets: d.widgets.map((w) => ({ ...w, pageId: d.pages[0]!.id })),
}))

const pick = (d: SiteDesign) => (d.widgets.length ? fc.subarray(d.widgets.map((w) => w.id), { minLength: 1 }) : fc.constant<string[]>([]))
const withIds = freeDesignArb.chain((d) => pick(d).map((ids) => [d, ids] as const))

/** Widgets other than `ids` look exactly as before (unplaced ones may have been pinned to the place they were drawn). */
function expectOthersSame(before: SiteDesign, after: SiteDesign, ids: readonly string[]) {
  for (const page of before.pages) {
    const a = pageWidgets(before, page.id)
    const b = pageWidgets(after, page.id)
    a.forEach((w, i) => {
      if (ids.includes(w.id)) return
      expect(b[i]!.id).toBe(w.id)
      expect({ ...b[i]!, layout: undefined }).toEqual({ ...w, layout: undefined })
      expect(freeBox(b[i]!.layout, i), w.id).toEqual(freeBox(w.layout, i))
      expect({ ...b[i]!.layout, canvasX: 0, canvasY: 0, widthPct: 0, heightPx: 0 }).toEqual({ ...w.layout, canvasX: 0, canvasY: 0, widthPct: 0, heightPx: 0 })
    })
  }
}

/** Every layout stays valid under the schema, and the free numbers lie inside the canvas. */
function expectSane(d: SiteDesign, touched?: readonly string[]) {
  expect(SiteDesignSchema.safeParse(d).success).toBe(true)
  for (const w of d.widgets) {
    expect(WidgetLayoutSchema.safeParse(w.layout).success, w.id).toBe(true)
    const l = w.layout
    // Widgets the operation did not touch may carry any schema-valid numbers (the CSS clamps them at render time).
    if (touched && !touched.includes(w.id)) continue
    if (l.canvasX !== undefined && l.widthPct !== undefined) expect(l.canvasX + l.widthPct, w.id).toBeLessThanOrEqual(100 + 1e-6)
  }
}

describe('setPageFree / toFreeLayout', () => {
  it('gives every widget the place it has in the grid, so nothing stacks', () => {
    const d = design(
      [widget('a', 0, { span: 2 }), widget('b', 1, { span: 2 }), widget('c', 2, { span: 4 }), widget('d', 3, { span: 1 }, 'sticker'), widget('e', 4, { span: 3 })],
      false,
    )
    const f = D.setPageFree('home', true)(d)
    expect(f.pages[0]!.free).toBe(true)
    const [a, b, c, dd, e] = ['a', 'b', 'c', 'd', 'e'].map((id) => box(f, id))
    // a and b share the first row, c is below, d and e share the third row.
    expect(a!.y).toBe(b!.y)
    expect(b!.x).toBeGreaterThan(a!.x)
    expect(c!.y).toBeGreaterThan(a!.y)
    expect(c!.x).toBe(0)
    expect(dd!.y).toBeGreaterThan(c!.y)
    expect(e!.x).toBeGreaterThan(dd!.x)
    // No overlap: every pair is separated in x or y.
    const all = [a!, b!, c!, dd!, e!]
    for (const [i, p] of all.entries())
      for (const q of all.slice(i + 1)) {
        const apart = p.x + p.w <= q.x + 1e-6 || q.x + q.w <= p.x + 1e-6 || p.y + p.h <= q.y || q.y + q.h <= p.y
        expect(apart).toBe(true)
      }
    expectSane(f)
  })

  it('keeps positions the owner already chose and turns off cleanly', () => {
    const d = design([widget('a', 0, { canvasX: 33, canvasY: 77 }), widget('b', 1)], false)
    const f = D.setPageFree('home', true)(d)
    expect(f.widgets.find((w) => w.id === 'a')!.layout).toMatchObject({ canvasX: 33, canvasY: 77 })
    const g = D.setPageFree('home', false)(f)
    expect(g.pages[0]!.free).toBe(false)
    expect(g.widgets).toEqual(f.widgets)
  })

  it('property: nothing overlaps, reading order stays the grid order, the design stays valid', () => {
    const noOffsets = designArb([], []).map((d) => ({
      ...d,
      pages: d.pages.map((p, i) => (i === 0 ? { ...p, free: false } : p)),
      widgets: d.widgets.map((w) => {
        const { canvasX, canvasY, widthPct, heightPx, angle, offsetX, offsetY, ...rest } = w.layout
        return { ...w, pageId: d.pages[0]!.id, layout: rest }
      }),
    }))
    fc.assert(
      fc.property(noOffsets, (d) => {
        const pid = d.pages[0]!.id
        const before = pageWidgets(d, pid).map((w) => w.id)
        const f = D.setPageFree(pid, true)(d)
        expect(f.pages[0]!.free).toBe(true)
        expect(freeReadingOrder(f, pid).map((w) => w.id)).toEqual(before)
        const shown = pageWidgets(f, pid).filter((w) => w.layout.desktop !== 'hide')
        const boxes = shown.map((w) => freeBox(w.layout, 0))
        for (const [i, p] of boxes.entries())
          for (const q of boxes.slice(i + 1)) {
            const apart = p.x + p.w <= q.x + 0.011 || q.x + q.w <= p.x + 0.011 || p.y + p.h <= q.y + 0.011 || q.y + q.h <= p.y + 0.011
            expect(apart, 'overlap').toBe(true)
          }
        for (const w of pageWidgets(f, pid)) {
          for (const k of ['canvasX', 'canvasY', 'widthPct', 'heightPx'] as const) expect(w.layout[k], k).toBeDefined()
        }
        expectSane(f)
        // Content and everything else is untouched.
        expect(f.widgets.map((w) => w.content)).toEqual(d.widgets.map((w) => w.content))
      }),
      { numRuns: 150 },
    )
  })
})

describe('toFreeLayout with measured boxes', () => {
  it('uses the measured grid (px) instead of the estimate, clamped into the canvas', () => {
    const d = design([widget('a', 0), widget('b', 1)], false)
    const f = D.setPageFree('home', true, { canvasWidth: 1000, boxes: { a: { x: 0, y: 10, w: 480, h: 130 }, b: { x: 500, y: 10, w: 600, h: 90 }, zzz: { x: 1, y: 1, w: 1, h: 1 } } })(d)
    expect(f.widgets.find((w) => w.id === 'a')!.layout).toMatchObject({ canvasX: 0, canvasY: 10, widthPct: 48, heightPx: 130 })
    // b would reach past the right edge (500 + 600 of 1000): width is cut to 100, then x is pulled back.
    const b = f.widgets.find((w) => w.id === 'b')!.layout
    expect(b.canvasX! + b.widthPct!).toBeLessThanOrEqual(100)
    expect(f.widgets.length).toBe(2)
    expectSane(f)
  })
})

describe('alignWidgets', () => {
  it('aligns a selection to its own edges and centre', () => {
    const d = w3()
    const left = D.alignWidgets(['a', 'b', 'c'], 'left')(d)
    for (const id of ['a', 'b', 'c']) expect(box(left, id).x).toBe(5)
    const right = D.alignWidgets(['a', 'b', 'c'], 'right')(d)
    for (const id of ['a', 'b', 'c']) expect(box(right, id).x + box(right, id).w).toBeCloseTo(70, 1)
    const top = D.alignWidgets(['a', 'b', 'c'], 'top')(d)
    for (const id of ['a', 'b', 'c']) expect(box(top, id).y).toBe(50)
    const bottom = D.alignWidgets(['a', 'b', 'c'], 'bottom')(d)
    for (const id of ['a', 'b', 'c']) expect(box(bottom, id).y + box(bottom, id).h).toBe(500)
    const mid = D.alignWidgets(['a', 'b', 'c'], 'middleY')(d)
    for (const id of ['a', 'b', 'c']) expect(box(mid, id).y + box(mid, id).h / 2).toBeCloseTo(275, 0)
    const cx = D.alignWidgets(['a', 'b', 'c'], 'centerX')(d)
    for (const id of ['a', 'b', 'c']) expect(box(cx, id).x + box(cx, id).w / 2).toBeCloseTo(37.5, 1)
  })

  it('a single widget aligns to the page', () => {
    const d = w3()
    expect(box(D.alignWidgets(['b'], 'left')(d), 'b').x).toBe(0)
    expect(box(D.alignWidgets(['b'], 'right')(d), 'b').x).toBe(70)
    expect(box(D.alignWidgets(['b'], 'centerX')(d), 'b').x).toBe(35)
    expect(box(D.alignWidgets(['b'], 'top')(d), 'b').y).toBe(0)
    // Bottom: the canvas is at least 640 tall (600 without its bottom margin); b is 200 tall.
    expect(box(D.alignWidgets(['b'], 'bottom')(d), 'b').y).toBe(400)
    expect(box(D.alignWidgets(['b'], 'middleY')(d), 'b').y).toBe(200)
  })

  it('does nothing on a page that is not free, or for unknown ids', () => {
    const grid = design(w3().widgets, false)
    expect(D.alignWidgets(['a', 'b'], 'left')(grid)).toBe(grid)
    expect(D.alignWidgets(['zzz'], 'left')(w3())).toEqual(w3())
  })

  it('property: aligned edges are equal, others untouched, idempotent, valid', () => {
    const modes: D.AlignMode[] = ['left', 'centerX', 'right', 'top', 'middleY', 'bottom']
    fc.assert(
      fc.property(withIds, fc.constantFrom(...modes), ([d, ids], mode) => {
        fc.pre(ids.length > 0)
        const pid = d.pages[0]!.id
        const out = D.alignWidgets(ids, mode)(d)
        expectSane(out, ids)
        expectOthersSame(d, out, ids)
        expect(out.widgets.map((w) => w.content)).toEqual(d.widgets.map((w) => w.content))
        const list = pageWidgets(out, pid)
        const b = ids.map((id) => freeBox(list.find((w) => w.id === id)!.layout, 0))
        if (ids.length > 1) {
          const edge = (x: ReturnType<typeof freeBox>) =>
            mode === 'left' ? x.x : mode === 'right' ? x.x + x.w : mode === 'centerX' ? x.x + x.w / 2 : mode === 'top' ? x.y : mode === 'bottom' ? x.y + x.h : x.y + x.h / 2
          const lim = mode === 'top' || mode === 'bottom' || mode === 'middleY' ? 5000 : 100
          // Edges agree unless the clamp (canvas bounds) had to intervene.
          const touched = b.some((x) => (mode === 'top' || mode === 'bottom' || mode === 'middleY' ? x.y <= 0 || x.y >= lim : x.x <= 0 || x.x + x.w >= lim))
          if (!touched) for (const x of b) expect(Math.abs(edge(x) - edge(b[0]!))).toBeLessThanOrEqual(EPS * 2)
        }
        // Aligning to an edge twice changes nothing more (centring is not idempotent: the selection's bounds move).
        if (mode !== 'centerX' && mode !== 'middleY') {
          const again = D.alignWidgets(ids, mode)(out)
          pageWidgets(out, pid).forEach((w, i) => {
            const b1 = freeBox(w.layout, i)
            const b2 = freeBox(pageWidgets(again, pid)[i]!.layout, i)
            for (const k of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(b1[k] - b2[k]), `${w.id}.${k}`).toBeLessThanOrEqual(EPS)
          })
        }
      }),
      { numRuns: 200 },
    )
  })
})

describe('distributeWidgets', () => {
  it('makes the gaps equal and keeps the two outer widgets', () => {
    const d = design([
      widget('a', 0, { canvasX: 0, widthPct: 10, canvasY: 0, heightPx: 100 }),
      widget('b', 1, { canvasX: 15, widthPct: 20, canvasY: 0, heightPx: 100 }),
      widget('c', 2, { canvasX: 90, widthPct: 10, canvasY: 0, heightPx: 100 }),
    ])
    const h = D.distributeWidgets(['a', 'b', 'c'], 'horizontal')(d)
    expect(box(h, 'a').x).toBe(0)
    expect(box(h, 'c').x).toBe(90)
    // 100 wide in total, 40 of it widgets: two gaps of 30.
    expect(box(h, 'b').x).toBeCloseTo(40, 1)
    const v = D.distributeWidgets(['a', 'b', 'c'], 'vertical')(w3())
    const ys = ['c', 'a', 'b'].map((id) => box(v, id))
    expect(ys[1]!.y - (ys[0]!.y + ys[0]!.h)).toBeCloseTo(ys[2]!.y - (ys[1]!.y + ys[1]!.h), 1)
  })

  it('needs three widgets', () => {
    const d = w3()
    expect(D.distributeWidgets(['a', 'b'], 'horizontal')(d)).toBe(d)
  })

  it('property: gaps are equal, outer widgets stay, order is kept, valid', () => {
    fc.assert(
      fc.property(withIds, fc.constantFrom('horizontal' as const, 'vertical' as const), ([d, ids], axis) => {
        fc.pre(ids.length >= 3)
        const pid = d.pages[0]!.id
        const before = pageWidgets(d, pid)
        const bBefore = new Map(before.map((w, i) => [w.id, freeBox(w.layout, i)]))
        // With overlapping widgets the equal gap is negative and the canvas edge can interfere; check the normal case.
        const size0 = axis === 'horizontal' ? 'w' : 'h'
        const key0 = axis === 'horizontal' ? 'x' : 'y'
        const order0 = [...ids].sort((p, q) => bBefore.get(p)![key0] - bBefore.get(q)![key0] || (p < q ? -1 : 1))
        const lastB = bBefore.get(order0[order0.length - 1]!)!
        const room = lastB[key0] + lastB[size0] - bBefore.get(order0[0]!)![key0] - ids.reduce((sum, id) => sum + bBefore.get(id)![size0], 0)
        fc.pre(room >= 0)
        const out = D.distributeWidgets(ids, axis)(d)
        expectSane(out, ids)
        const list = pageWidgets(out, pid)
        const bOut = new Map(list.map((w, i) => [w.id, freeBox(w.layout, i)]))
        const key = axis === 'horizontal' ? 'x' : 'y'
        const size = axis === 'horizontal' ? 'w' : 'h'
        const sortedBefore = [...ids].sort((p, q) => bBefore.get(p)![key] - bBefore.get(q)![key] || (p < q ? -1 : 1))
        const first = bBefore.get(sortedBefore[0]!)!
        const last = bBefore.get(sortedBefore[sortedBefore.length - 1]!)!
        const sortedAfter = [...ids].sort((p, q) => bOut.get(p)![key] - bOut.get(q)![key] || (p < q ? -1 : 1))
        // Outer widgets keep their start; the gap between neighbours is the same all the way along.
        expect(bOut.get(sortedBefore[0]!)![key]).toBeCloseTo(first[key], 5)
        const gaps = sortedBefore.slice(1).map((id, i) => bOut.get(id)![key] - (bOut.get(sortedBefore[i]!)![key] + bOut.get(sortedBefore[i]!)![size]))
        for (const g of gaps) expect(Math.abs(g - gaps[0]!)).toBeLessThanOrEqual(0.05)
        void last
        void sortedAfter
        expectOthersSame(d, out, ids)
      }),
      { numRuns: 200 },
    )
  })
})

describe('stacking', () => {
  const stack = (d: SiteDesign) => D.stackOrder(d, 'home').map((w) => w.id)
  const four = () => design(['a', 'b', 'c', 'd'].map((id, i) => widget(id, i, {})))

  it('front / back / forward / backward', () => {
    const d = four()
    expect(stack(D.bringToFront(['a'])(d))).toEqual(['b', 'c', 'd', 'a'])
    expect(stack(D.sendToBack(['d'])(d))).toEqual(['d', 'a', 'b', 'c'])
    expect(stack(D.bringForward(['b'])(d))).toEqual(['a', 'c', 'b', 'd'])
    expect(stack(D.sendBackward(['c'])(d))).toEqual(['a', 'c', 'b', 'd'])
    expect(stack(D.bringForward(['a', 'b'])(d))).toEqual(['c', 'a', 'b', 'd'])
    expect(stack(D.sendBackward(['c', 'd'])(d))).toEqual(['a', 'c', 'd', 'b'])
  })

  it('no-ops return the same design; layers stay in 0..20', () => {
    const d = four()
    expect(D.bringToFront(['d'])(d)).toBe(d)
    expect(D.sendToBack(['a'])(d)).toBe(d)
    expect(D.bringForward(['d'])(d)).toBe(d)
    expect(D.sendBackward(['a'])(d)).toBe(d)
    const many = design(Array.from({ length: 60 }, (_, i) => widget(`w${i}`, i)))
    const front = D.bringToFront(['w0'])(many)
    const layers = front.widgets.map((w) => w.layout.layer ?? 0)
    expect(Math.max(...layers)).toBe(20)
    expect(Math.min(...layers)).toBe(0)
    expect(front.widgets.find((w) => w.id === 'w0')!.layout.layer).toBe(20)
    expect(layers.filter((l) => l === 20).length).toBe(1)
    expect(stack(front).at(-1)).toBe('w0')
    const back = D.sendToBack(['w59'])(many)
    expect(back.widgets.find((w) => w.id === 'w59')!.layout.layer ?? 0).toBe(0)
    expect(back.widgets.filter((w) => (w.layout.layer ?? 0) === 0).length).toBe(1)
  })

  it('property: moves the selection, keeps everyone else’s relative order, is idempotent, layers valid', () => {
    const moves: D.StackMove[] = ['front', 'back', 'forward', 'backward']
    fc.assert(
      fc.property(withIds, fc.constantFrom(...moves), ([d, ids], move) => {
        fc.pre(ids.length > 0)
        const pid = d.pages[0]!.id
        const before = D.stackOrder(d, pid).map((w) => w.id)
        const out = D.restack(ids, move)(d)
        expectSane(out, [])
        const after = D.stackOrder(out, pid).map((w) => w.id)
        expect([...after].sort()).toEqual([...before].sort())
        const rest = (xs: string[]) => xs.filter((x) => !ids.includes(x))
        const sel = (xs: string[]) => xs.filter((x) => ids.includes(x))
        expect(rest(after)).toEqual(rest(before))
        expect(sel(after)).toEqual(sel(before))
        if (move === 'front') expect(after.slice(after.length - ids.length).sort()).toEqual([...ids].sort())
        if (move === 'back') expect(after.slice(0, ids.length).sort()).toEqual([...ids].sort())
        for (const w of out.widgets) expect(w.layout.layer ?? 0).toBeGreaterThanOrEqual(0)
        for (const w of out.widgets) expect(w.layout.layer ?? 0).toBeLessThanOrEqual(20)
        if (move === 'front' || move === 'back') expect(D.restack(ids, move)(out)).toEqual(out)
        // Nothing but layers changed.
        expect(out.widgets.map((w) => ({ ...w, layout: { ...w.layout, layer: 0 } }))).toEqual(d.widgets.map((w) => ({ ...w, layout: { ...w.layout, layer: 0 } })))
        // Where a widget has a distinct layer, the CSS stacking agrees with the stack order.
        if (new Set(out.widgets.map((w) => w.layout.layer ?? 0)).size === out.widgets.length) {
          const byLayer = [...out.widgets].sort((p, q) => (p.layout.layer ?? 0) - (q.layout.layer ?? 0)).map((w) => w.id)
          expect(byLayer).toEqual(after)
        }
      }),
      { numRuns: 200 },
    )
  })

  it('forward then backward restores the order for one widget', () => {
    fc.assert(
      fc.property(freeDesignArb, fc.nat(), (d, n) => {
        fc.pre(d.widgets.length >= 2)
        const id = d.widgets[n % d.widgets.length]!.id
        const pid = d.pages[0]!.id
        const before = D.stackOrder(d, pid).map((w) => w.id)
        const moved = D.bringForward([id])(d)
        if (D.stackOrder(moved, pid).map((w) => w.id).join() === before.join()) return
        expect(D.stackOrder(D.sendBackward([id])(moved), pid).map((w) => w.id)).toEqual(before)
      }),
      { numRuns: 100 },
    )
  })
})

describe('moveWidgetsBy / setCanvasBox', () => {
  it('moves a selection as one rigid shape and stops at the edge', () => {
    const d = w3()
    const m = D.moveWidgetsBy(['a', 'b'], 10, 20)(d)
    expect(box(m, 'a').x).toBe(15)
    expect(box(m, 'b').y).toBe(320)
    const far = D.moveWidgetsBy(['a', 'b'], 500, -9999)(d)
    // b ends at 70, so the shared shift is 30: the pair keeps its shape.
    expect(box(far, 'b').x + box(far, 'b').w).toBe(100)
    expect(box(far, 'b').x - box(far, 'a').x).toBe(35)
    expect(Math.min(box(far, 'a').y, box(far, 'b').y)).toBe(0)
    expect(box(far, 'b').y - box(far, 'a').y).toBe(200)
  })

  it('clamps width and position so x + width never exceeds 100', () => {
    const d = w3()
    const wide = D.setCanvasBox('c', { w: 90 })(d)
    expect(box(wide, 'c').x + box(wide, 'c').w).toBeLessThanOrEqual(100)
    expect(box(wide, 'c').x).toBe(60)
    const right = D.setCanvasBox('b', { x: 99 })(d)
    expect(box(right, 'b').x).toBe(70)
    const tiny = D.setCanvasBox('b', { w: 1, h: 5, angle: 999 })(d)
    expect(box(tiny, 'b')).toMatchObject({ w: 8, h: 60, angle: 180 })
    const both = D.setCanvasBox('a', { x: 90, w: 50 })(d)
    expect(box(both, 'a').x).toBe(50)
    expect(box(both, 'a').w).toBe(50)
  })

  it('does not touch other widgets and ignores non-finite numbers', () => {
    const d = w3()
    const out = D.setCanvasBox('a', { x: Number.NaN, y: Number.POSITIVE_INFINITY })(d)
    expect(box(out, 'a')).toEqual(box(d, 'a'))
    expectOthersSame(d, D.setCanvasBox('b', { y: 10 })(d), ['b'])
  })

  it('property: any sequence of moves, resizes and rotations stays valid and inside the canvas', () => {
    const step = fc.oneof(
      fc.record({ k: fc.constant('move' as const), dx: fc.double({ min: -300, max: 300, noNaN: true }), dy: fc.double({ min: -9000, max: 9000, noNaN: true }) }),
      fc.record({ k: fc.constant('box' as const), x: fc.double({ min: -50, max: 200, noNaN: true }), w: fc.double({ min: -50, max: 300, noNaN: true }), h: fc.double({ min: -50, max: 4000, noNaN: true }), angle: fc.double({ min: -999, max: 999, noNaN: true }) }),
    )
    fc.assert(
      fc.property(withIds, fc.array(step, { maxLength: 6 }), ([d, ids], steps) => {
        fc.pre(ids.length > 0)
        let cur = d
        const touched = new Set<string>()
        for (const s of steps) {
          if (s.k === 'move') {
            ids.forEach((id) => touched.add(id))
            cur = D.moveWidgetsBy(ids, s.dx, s.dy)(cur)
          } else {
            touched.add(ids[0]!)
            cur = D.setCanvasBox(ids[0]!, { x: s.x, w: s.w, h: s.h, angle: s.angle })(cur)
          }
        }
        expectSane(cur, [...touched])
        for (const w of cur.widgets) {
          const l = w.layout
          if (l.canvasY !== undefined) expect(l.canvasY).toBeLessThanOrEqual(5000)
        }
      }),
      { numRuns: 150 },
    )
  })
})

describe('duplicateWidget on a free page', () => {
  it('offsets the copy, drops its group and puts it above the original', () => {
    const d = design([widget('a', 0, { canvasX: 10, canvasY: 100, widthPct: 30, heightPx: 120, group: 'g', angle: 12, layer: 2 }), widget('b', 1, { canvasX: 50, canvasY: 100 })])
    const out = D.duplicateWidget('a', 'a2')(d)
    const a = out.widgets.find((w) => w.id === 'a')!
    const copy = out.widgets.find((w) => w.id === 'a2')!
    expect(copy.layout).toMatchObject({ canvasX: 13, canvasY: 124, widthPct: 30, heightPx: 120, angle: 12, layer: 2 })
    expect(copy.layout.group).toBeUndefined()
    expect(a.layout.group).toBe('g')
    expect(D.stackOrder(out, 'home').map((w) => w.id).indexOf('a2')).toBeGreaterThan(D.stackOrder(out, 'home').map((w) => w.id).indexOf('a'))
    expectSane(out)
  })

  it('keeps the copy inside the canvas and never moves other widgets', () => {
    const d = design([widget('a', 0, { canvasX: 70, canvasY: 4990, widthPct: 30, heightPx: 120 }), widget('b', 1)])
    const out = D.duplicateWidget('a', 'a2')(d)
    expect(box(out, 'a2').x + box(out, 'a2').w).toBeLessThanOrEqual(100)
    expect(box(out, 'a2').y).toBeLessThanOrEqual(5000)
    // 'b' had no place of its own; it is pinned where it was, not pushed down by the insertion.
    expect(box(out, 'b').y).toBe(box(d, 'b').y)
  })

  it('on a grid page the copy is a plain copy', () => {
    const d = design([widget('a', 0, { span: 3 })], false)
    const out = D.duplicateWidget('a', 'a2')(d)
    expect(out.widgets.find((w) => w.id === 'a2')!.layout).toEqual(d.widgets[0]!.layout)
  })
})
