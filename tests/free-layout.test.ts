import { describe, expect, it } from 'vitest'
import {
  FREE_CANVAS,
  PAGE_SLUG_PATTERN,
  SiteDesignSchema,
  pageFreeHeight,
  pageLayout,
  starterDesign,
  type SiteDesign,
} from '../src/core/design.ts'
import * as D from '../src/core/designOps.ts'
import { generateSite } from '../src/core/generate.ts'
import { defaultRoom } from '../src/core/room.ts'
import { parseProject, type Project } from '../src/core/schema.ts'

function projectWithDesign(design: SiteDesign): Project {
  const raw = {
    schemaVersion: 1 as const,
    site: { slug: 'home', title: 'My corner', tagline: 'A small place', theme: 'scrapbook', lang: 'en' },
    ghost: { enabled: true, name: 'Boo', color: 'lilac' },
    assets: [],
    posts: [],
    blocks: [],
    links: [],
    webring: {},
    room: defaultRoom(),
    recordings: [],
  }
  const r = parseProject(raw)
  if (!r.ok) throw new Error(r.reason)
  return { ...r.value, web: { ...r.value.web, draft: design } }
}

describe('Web Atelier free canvas', () => {
  it('old pages stay in template mode', () => {
    const d = starterDesign('scrapbook', { title: 'Home', lang: 'en' })
    expect(pageLayout(d.pages[0]!)).toBe('grid')
    expect(SiteDesignSchema.safeParse(d).success).toBe(true)
    expect(d.widgets.every((w) => !w.layout.free)).toBe(true)
  })

  it('switching to free gives every widget a place and keeps the template layout for later', () => {
    const before = starterDesign('scrapbook', { title: 'Home', lang: 'en' })
    const pageId = before.pages[0]!.id
    const gridFree = before.widgets[0]!.layout.free
    const after = D.setPageLayout(pageId, 'free')(before)
    expect(pageLayout(after.pages[0]!)).toBe('free')
    expect(after.widgets.every((w) => !!w.layout.free)).toBe(true)
    expect(after.widgets[0]!.layout.span).toBe(before.widgets[0]!.layout.span)
    expect(gridFree).toBeUndefined()

    const back = D.setPageLayout(pageId, 'grid')(after)
    expect(pageLayout(back.pages[0]!)).toBe('grid')
    expect(back.widgets[0]!.layout.free).toEqual(after.widgets[0]!.layout.free)
    expect(SiteDesignSchema.safeParse(back).success).toBe(true)
  })

  it('clamps pointer drags and layer changes to valid, finite coordinates', () => {
    const start = D.setPageLayout('home', 'free')(starterDesign('scrapbook', { title: 'Home', lang: 'en' }))
    const id = start.widgets[0]!.id
    const moved = D.setWidgetFree(id, { x: -400, y: 9000, w: 5, h: 9000, rot: 80, z: -20 })(start)
    const f = moved.widgets[0]!.layout.free!
    expect(f).toEqual({
      x: 0,
      y: FREE_CANVAS.maxY,
      w: FREE_CANVAS.minW,
      h: FREE_CANVAS.maxH,
      rot: 30,
      z: FREE_CANVAS.minZ,
    })
    const raised = D.shiftWidgetLayer(id, 3)(moved)
    expect(raised.widgets[0]!.layout.free!.z).toBe(FREE_CANVAS.minZ + 3)
    expect(SiteDesignSchema.safeParse(raised).success).toBe(true)
  })

  it('new widgets in a free page get their own place instead of stacking at zero', () => {
    const d = D.setPageLayout('home', 'free')(starterDesign('blank', { title: 'Home', lang: 'en' }))
    const a = D.addWidget('a', 'home', 'text', 'en')(d)
    const b = D.addWidget('b', 'home', 'text', 'en')(a)
    expect(a.widgets[0]!.layout.free).toBeTruthy()
    expect(b.widgets[1]!.layout.free).toBeTruthy()
    expect(b.widgets[1]!.layout.free).not.toEqual(a.widgets[0]!.layout.free)
    expect(SiteDesignSchema.safeParse(b).success).toBe(true)
  })

  it('page height covers the lowest widget', () => {
    const d = D.setPageLayout('home', 'free')(starterDesign('blank', { title: 'Home', lang: 'en' }))
    const withLow = D.setWidgetFree(d.widgets[0]!.id, { y: 1000, h: 300 })(d)
    expect(pageFreeHeight(withLow, 'home')).toBeGreaterThanOrEqual(1300)
  })

  it('a free page generates one HTML/CSS pair with the same coordinates as the draft', () => {
    const design = D.setPageLayout('home', 'free')(D.setWidgetFree('w0', { x: 120, y: 180, w: 460, h: 260, rot: -4, z: 7 })(starterDesign('scrapbook', { title: 'Home', lang: 'en' })))
    const project = projectWithDesign(design)
    const files = generateSite(project, { design: 'draft' })
    const dec = new TextDecoder()
    const html = dec.decode(files.get('index.html'))
    const css = dec.decode(files.get('style.css'))
    expect(html).toContain('<main class="page-free"')
    expect(html).toContain(`style="--free-h:${pageFreeHeight(design, 'home')}px"`)
    expect(css).toContain('.page-free{position:relative')
    expect(css).toContain('.w-w0{left:12.5%;top:180px;width:47.91666666666667%;min-height:260px;z-index:7;transform:rotate(-4.8deg)')
    expect(css).toContain('@media (max-width:640px){.page-grid{--cols:2!important;gap:12px}.page-free{height:auto;display:grid;gap:12px}')
  })

  it('a template page still generates the responsive grid', () => {
    const project = projectWithDesign(starterDesign('blank', { title: 'Home', lang: 'en' }))
    const files = generateSite(project, { design: 'draft' })
    const dec = new TextDecoder()
    const html = dec.decode(files.get('index.html'))
    const css = dec.decode(files.get('style.css'))
    expect(html).toContain('<main class="page-grid cols-4"')
    expect(css).toContain('.w-w0{grid-column:span 4')
  })

  it('free layouts survive privacy projection and project validation', () => {
    const design = D.setPageLayout('home', 'free')(starterDesign('scrapbook', { title: 'Home', lang: 'en' }))
    const project = projectWithDesign(design)
    const r = parseProject(project)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.web.draft.widgets.every((w) => !!w.layout.free)).toBe(true)
    expect(PAGE_SLUG_PATTERN.test('index')).toBe(true)
  })
})
