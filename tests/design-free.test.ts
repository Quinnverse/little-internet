// Free-canvas pages: what the generated CSS and HTML promise, for any design.
import fc from 'fast-check'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { freeBox, freeCanvasHeight, freeReadingOrder, starterDesign, type SiteDesign, type SiteWidget } from '../src/core/design.ts'
import { designCss } from '../src/core/siteCss.ts'
import { renderPreviewPage } from '../src/core/siteFiles.ts'
import { defaultRoom } from '../src/core/room.ts'
import { type Project } from '../src/core/schema.ts'
import { designArb, layoutExtrasArb } from './arbitraries.ts'

type Rule = { head: string; body: string }

/** Splits CSS into its top-level rules (at-rules keep their body, which can be split again). */
function rules(css: string): Rule[] {
  const out: Rule[] = []
  let depth = 0
  let head = ''
  let body = ''
  for (const ch of css) {
    if (ch === '{') {
      if (depth++ === 0) continue
    } else if (ch === '}') {
      if (--depth === 0) {
        out.push({ head: head.trim(), body })
        head = ''
        body = ''
        continue
      }
    }
    if (depth === 0) head += ch
    else body += ch
  }
  return out
}

const projectOf = (d: SiteDesign): Project =>
  ({
    schemaVersion: 2,
    site: { slug: 'x', title: 'Site', tagline: '', lang: 'en' },
    ghost: { enabled: false, name: 'Boo', color: 'white' },
    assets: [],
    posts: [],
    gifts: [],
    links: [],
    webring: {},
    recordings: [],
    room: defaultRoom(),
    web: { draft: d, guestbook: [] },
  }) as unknown as Project

const WIDE = '@media (min-width:641px)'
const PHONE = '@media (max-width:640px)'

const decls = (body: string) => Object.fromEntries(body.split(';').filter(Boolean).map((x) => [x.slice(0, x.indexOf(':')), x.slice(x.indexOf(':') + 1)]))
const px = (v: string | undefined) => Number.parseFloat(v ?? 'NaN')

function widget(id: string, pageId: string, order: number, layout: Partial<SiteWidget['layout']> = {}, style: Partial<SiteWidget['style']> = {}): SiteWidget {
  return {
    id,
    pageId,
    order,
    hidden: false,
    layout: { span: 2, mobile: 'full', desktop: 'show', align: 'left', ...layout },
    style: { look: 'auto', tilt: 0, ...style },
    content: { type: 'text', heading: id, text: id },
  }
}

function freeDesign(widgets: SiteWidget[]): SiteDesign {
  const d = starterDesign('blank', { title: 'T', lang: 'en' })
  return { ...d, pages: [{ ...d.pages[0]!, free: true }], widgets }
}

describe('free page CSS', () => {
  it('absolute positioning exists only inside @media (min-width:641px), for any design', () => {
    fc.assert(
      fc.property(designArb([], []), (d) => {
        const css = designCss(projectOf(d), (p) => p)
        for (const r of rules(css)) {
          if (r.head.startsWith(WIDE)) continue
          // Outside the wide-screen media query nothing may place a widget or a canvas.
          expect(r.head, 'canvas rule outside media').not.toContain('[data-page=')
          if (/\.w-/.test(r.head)) expect(r.body, r.head).not.toMatch(/position:\s*(absolute|fixed)/)
          if (r.head.startsWith(PHONE)) expect(r.body, 'phone rules').not.toMatch(/position:/)
        }
        const free = d.pages.filter((p) => p.free)
        const wide = rules(css).filter((r) => r.head.startsWith(WIDE)).flatMap((r) => rules(r.body))
        for (const page of d.pages) {
          const canvas = wide.filter((r) => r.head === `[data-page="${page.id}"]`)
          expect(canvas.length, `canvas rule of ${page.id}`).toBe(page.free ? 1 : 0)
        }
        for (const page of free) {
          for (const w of d.widgets.filter((x) => x.pageId === page.id)) {
            const rule = wide.find((r) => r.head === `[data-page="${page.id}"] .w-${w.id}`)
            expect(rule, `rule of ${w.id}`).toBeDefined()
          }
        }
        // Pages that are not free never get absolute widget rules.
        for (const r of wide) {
          const m = /^\[data-page="([^"]+)"\] \.w-/.exec(r.head)
          if (m) expect(free.some((p) => p.id === m[1])).toBe(true)
        }
      }),
      { numRuns: 200 },
    )
  })

  it('every number on a free page is bounded, and every box lies inside the canvas', () => {
    fc.assert(
      fc.property(designArb([], []), (d) => {
        const css = designCss(projectOf(d), (p) => p)
        const wide = rules(css).filter((r) => r.head.startsWith(WIDE)).flatMap((r) => rules(r.body))
        for (const r of wide) {
          if (!/^\[data-page="[^"]+"\] \.w-/.test(r.head)) continue
          const v = decls(r.body)
          expect(v.position).toBe('absolute')
          const left = px(v.left)
          const width = px(v.width)
          expect(left).toBeGreaterThanOrEqual(0)
          expect(width).toBeGreaterThanOrEqual(8)
          expect(width).toBeLessThanOrEqual(100)
          expect(left + width, r.head).toBeLessThanOrEqual(100 + 1e-9)
          expect(px(v.top)).toBeGreaterThanOrEqual(0)
          expect(px(v.top)).toBeLessThanOrEqual(5000)
          expect(px(v.height)).toBeGreaterThanOrEqual(60)
          expect(px(v.height)).toBeLessThanOrEqual(1800)
          expect(v.left).toMatch(/^\d+(\.\d{1,2})?%$/)
          expect(v.top).toMatch(/^\d+(\.\d{1,2})?px$/)
          expect(v['z-index']).toMatch(/^\d+$/)
          expect(v.transform).toMatch(/^rotate\(-?\d+(\.\d{1,2})?deg\)$/)
        }
        // No exponent notation, NaN or Infinity can reach the CSS.
        const generated = rules(css).filter((r) => r.head.startsWith(WIDE)).map((r) => r.body).join('\n')
        expect(generated).not.toMatch(/[0-9]e[+-]?[0-9]|NaN|Infinity|undefined/)
      }),
      { numRuns: 200 },
    )
  })

  it('clamping: out-of-range numbers (as an unvalidated design could carry) stay inside the canvas', () => {
    const wild = [
      { canvasX: 98, widthPct: 100 },
      { canvasX: 200, widthPct: 3 },
      { canvasX: -40, widthPct: 500, heightPx: 99999, canvasY: -5 },
      { canvasX: Number.NaN, widthPct: Number.POSITIVE_INFINITY, angle: 9999, layer: 99 },
    ]
    for (const l of wild) {
      const b = freeBox({ span: 1, mobile: 'full', desktop: 'show', align: 'left', ...l }, 0)
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.x + b.w).toBeLessThanOrEqual(100 + 1e-9)
      expect(b.w).toBeGreaterThanOrEqual(8)
      expect(b.h).toBeLessThanOrEqual(1800)
      expect(b.y).toBeGreaterThanOrEqual(0)
      expect(Math.abs(b.angle)).toBeLessThanOrEqual(180)
      expect(b.layer).toBeLessThanOrEqual(20)
      for (const n of Object.values(b)) expect(Number.isFinite(n)).toBe(true)
    }
  })

  it('emits angle, layer, width, height and position for a handmade page', () => {
    const d = freeDesign([
      widget('a', 'home', 0, { canvasX: 10, canvasY: 100, widthPct: 30, heightPx: 150, angle: 15, layer: 3 }),
      widget('b', 'home', 1, { canvasX: 95, canvasY: 5, widthPct: 40 }),
    ])
    const wide = rules(designCss(projectOf(d), (p) => p)).filter((r) => r.head.startsWith(WIDE)).flatMap((r) => rules(r.body))
    const a = decls(wide.find((r) => r.head === '[data-page="home"] .w-a')!.body)
    expect(a).toMatchObject({ position: 'absolute', left: '10%', top: '100px', width: '30%', height: '150px', transform: 'rotate(15deg)' })
    expect(Number(a['z-index'])).toBeGreaterThan(Number(decls(wide.find((r) => r.head === '[data-page="home"] .w-b')!.body)['z-index']))
    // b would run off the right edge: it is moved left so that it ends at 100%.
    const b = decls(wide.find((r) => r.head === '[data-page="home"] .w-b')!.body)
    expect(b.left).toBe('60%')
    expect(b.width).toBe('40%')
    // The canvas is tall enough for the lowest widget.
    const canvas = decls(wide.find((r) => r.head === '[data-page="home"]')!.body)
    expect(px(canvas['min-height'])).toBeGreaterThanOrEqual(100 + 150)
    expect(canvas.position).toBe('relative')
  })

  it('keeps a widget’s tilt on a free page (it is added to the angle)', () => {
    const d = freeDesign([widget('a', 'home', 0, { canvasX: 0, canvasY: 0, angle: 10 }, { tilt: 3 })])
    const wide = rules(designCss(projectOf(d), (p) => p)).filter((r) => r.head.startsWith(WIDE)).flatMap((r) => rules(r.body))
    expect(decls(wide.find((r) => r.head === '[data-page="home"] .w-a')!.body).transform).toBe('rotate(12.4deg)')
  })

  it('later widgets of the same layer are stacked above earlier ones, whatever the markup order', () => {
    const d = freeDesign([
      widget('a', 'home', 0, { canvasX: 0, canvasY: 400 }),
      widget('b', 'home', 1, { canvasX: 0, canvasY: 0 }),
    ])
    const wide = rules(designCss(projectOf(d), (p) => p)).filter((r) => r.head.startsWith(WIDE)).flatMap((r) => rules(r.body))
    const z = (id: string) => Number(decls(wide.find((r) => r.head === `[data-page="home"] .w-${id}`)!.body)['z-index'])
    expect(z('b')).toBeGreaterThan(z('a'))
  })

  it('the floating ghost stays above every layer of a free page', () => {
    const css = designCss(projectOf(freeDesign([widget('a', 'home', 0, { layer: 20 })])), (p) => p)
    const ghost = /\.ghost-floating\{[^}]*z-index:(\d+)/.exec(css)
    expect(Number(ghost?.[1])).toBeGreaterThan(20 * 128 + 127)
  })
})

describe('free page markup', () => {
  it('the markup keeps the design order; phones reflow in reading order (top to bottom, then left to right) by CSS order', () => {
    const d = freeDesign([
      widget('low', 'home', 0, { canvasX: 0, canvasY: 500 }),
      widget('right', 'home', 1, { canvasX: 50, canvasY: 100 }),
      widget('left', 'home', 2, { canvasX: 5, canvasY: 100 }),
      widget('top', 'home', 3, { canvasX: 80, canvasY: 0 }),
    ])
    expect(freeReadingOrder(d, 'home').map((w) => w.id)).toEqual(['top', 'left', 'right', 'low'])
    const doc = new JSDOM(renderPreviewPage(projectOf(d), 'home', (p) => p)).window.document
    expect([...doc.querySelectorAll('[data-w]')].map((e) => e.getAttribute('data-w'))).toEqual(['low', 'right', 'left', 'top'])
    const phone = rules(designCss(projectOf(d), (p) => p)).filter((r) => r.head.startsWith(PHONE) && r.body.includes('.w-'))
    expect(phone.length).toBe(1)
    const order = Object.fromEntries(rules(phone[0]!.body).map((r) => [r.head.replace('.w-', ''), Number(/(?:^|;)order:(\d+)/.exec(r.body)?.[1])]))
    expect(order).toEqual({ top: 0, left: 1, right: 2, low: 3 })
  })

  it('a page that is not free has no phone order rules', () => {
    const d = freeDesign([widget('a', 'home', 0, { canvasY: 500 }), widget('b', 'home', 1, { canvasY: 0 })])
    d.pages[0] = { ...d.pages[0]!, free: false }
    const css = designCss(projectOf(d), (p) => p)
    expect(css).not.toMatch(/[;{]order:\d/)
    const doc = new JSDOM(renderPreviewPage(projectOf(d), 'home', (p) => p)).window.document
    expect([...doc.querySelectorAll('[data-w]')].map((e) => e.getAttribute('data-w'))).toEqual(['a', 'b'])
  })

  it('reading order is a permutation, deterministic, and unplaced widgets keep page order', () => {
    fc.assert(
      fc.property(designArb([], []), (d) => {
        for (const page of d.pages) {
          const ids = d.widgets.filter((w) => w.pageId === page.id).map((w) => w.id).sort()
          expect(freeReadingOrder(d, page.id).map((w) => w.id).sort()).toEqual(ids)
          expect(freeReadingOrder(d, page.id).map((w) => w.id)).toEqual(freeReadingOrder(structuredClone(d), page.id).map((w) => w.id))
          expect(freeCanvasHeight(d, page.id)).toBeGreaterThanOrEqual(640)
        }
      }),
      { numRuns: 100 },
    )
    const bare = freeDesign([widget('a', 'home', 0), widget('b', 'home', 1), widget('c', 'home', 2)])
    expect(freeReadingOrder(bare, 'home').map((w) => w.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('layout arbitrary', () => {
  it('designArb really generates free pages and canvas fields (so P1/P3/P4/P6/W1/W2 exercise them)', () => {
    const seen = { free: 0, notFree: 0, canvas: 0, angle: 0, group: 0, layer: 0 }
    fc.assert(
      fc.property(designArb([], []), (d) => {
        for (const p of d.pages) p.free ? seen.free++ : seen.notFree++
        for (const w of d.widgets) {
          if (w.layout.canvasX !== undefined) seen.canvas++
          if (w.layout.angle !== undefined) seen.angle++
          if (w.layout.group !== undefined) seen.group++
          if (w.layout.layer !== undefined) seen.layer++
        }
      }),
      { numRuns: 200 },
    )
    for (const [k, n] of Object.entries(seen)) expect(n, k).toBeGreaterThan(20)
  })

  it('only produces fields the schema accepts', () => {
    fc.assert(fc.property(layoutExtrasArb, (l) => Object.values(l).every((v) => typeof v !== 'number' || !Object.is(v, -0))))
  })
})
