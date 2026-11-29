// The "creation" component: a card for one of the owner's entries. Privacy first: nothing private may reach
// a page, the stylesheet, site.json, feed.xml or an asset through it.
import fc from 'fast-check'
import { unzipSync } from 'fflate'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { designAssetRefs, designIssues, forgetPostInDesign, newWidgetContent, publicDesign, type SiteWidget } from '../src/core/design.ts'
import { exportSite } from '../src/core/exportZip.ts'
import { generateSite, renderPreviewPage } from '../src/core/generate.ts'
import { publicProjection } from '../src/core/privacy.ts'
import { defaultRoom } from '../src/core/room.ts'
import { parseProject, type Project } from '../src/core/schema.ts'
import { deletePost, publishDraft, setVisibility } from '../src/editor/commands.ts'
import { projectArb } from './arbitraries.ts'

const dec = new TextDecoder()
const SECRET = 'qqsecretcreation'

const legacy = {
  schemaVersion: 1 as const,
  site: { slug: 'moon', title: 'Moon’s corner', tagline: 'Notes', theme: 'paper', lang: 'en' },
  ghost: { enabled: false, name: 'Boo', color: 'lilac' },
  assets: [
    { id: 'sea', mime: 'image/png', data: new Uint8Array([137, 80, 78, 71, 1]) },
    { id: 'secret', mime: 'image/png', data: new Uint8Array([137, 80, 78, 71, 2]) },
  ],
  posts: [
    { id: 'pub1', slug: 'first-day', title: 'First day at the sea', body: 'Salt air.', createdAt: '2026-11-20T09:30:00.000Z', visibility: 'public', imageIds: ['sea'] },
    { id: 'priv1', slug: `${SECRET}-slug`, title: `${SECRET} title`, body: `${SECRET} body`, createdAt: '2026-11-21T09:30:00.000Z', visibility: 'private', imageIds: ['secret'] },
  ],
  blocks: [],
  recordings: [],
  links: [],
  webring: {},
  room: defaultRoom(),
}

function base(): Project {
  const r = parseProject(legacy)
  if (!r.ok) throw new Error(r.reason)
  return r.value
}

function creation(id: string, postId: string | undefined, extra: Partial<Extract<SiteWidget['content'], { type: 'creation' }>> = {}): SiteWidget {
  return {
    id,
    pageId: base().web.draft.pages[0]!.id,
    order: 99,
    hidden: false,
    layout: { span: 2, mobile: 'full', desktop: 'show', align: 'left' },
    style: { look: 'auto', tilt: 0 },
    content: { type: 'creation', heading: 'Something I made', showImage: true, ...(postId ? { postId } : {}), ...extra },
  }
}

/** The project with creation widgets in the draft, then published (so the published snapshot has them too). */
function withWidgets(widgets: SiteWidget[], p: Project = base()): Project {
  const d = p.web.draft
  const next = { ...p, web: { ...p.web, draft: { ...d, widgets: [...d.widgets, ...widgets] } } }
  const r = parseProject(next)
  if (!r.ok) throw new Error(r.reason)
  return publishDraft('2026-12-01T00:00:00.000Z')(r.value)
}

const everything = (files: Map<string, Uint8Array>) => [...files].filter(([n]) => !/^(room|ghost|site)\.js$/.test(n) && !n.startsWith('assets/')).map(([n, b]) => [n, dec.decode(b)] as const)

describe('creation widget: schema and defaults', () => {
  it('a new one has no entry yet and shows the picture', () => {
    expect(newWidgetContent('creation', 'en')).toMatchObject({ type: 'creation', showImage: true })
    expect(newWidgetContent('creation', 'en')).not.toHaveProperty('postId')
  })

  it('a missing entry is a design issue; an unset one is not', () => {
    const d = base().web.draft
    const known = { assetIds: new Set(['sea', 'secret']), postIds: new Set(['pub1', 'priv1']) }
    expect(designIssues({ ...d, widgets: [creation('c1', 'pub1')] }, known)).toEqual([])
    expect(designIssues({ ...d, widgets: [creation('c1', undefined)] }, known)).toEqual([])
    expect(designIssues({ ...d, widgets: [creation('c1', 'gone')] }, known)).toEqual(['widget c1 points to a missing entry'])
  })

  it('does not add the entry’s pictures to the design’s decorations', () => {
    const d = base().web.draft
    expect(designAssetRefs({ ...d, widgets: [creation('c1', 'pub1')] })).toEqual([])
    const pub = publicProjection(withWidgets([creation('c1', 'pub1')]))
    expect(pub.web.draft.assets).toEqual([])
    // The picture is shipped because the entry is public, not as a decoration.
    expect(pub.assets.map((a) => a.id)).toEqual(['sea'])
  })
})

describe('creation widget: private entries never appear', () => {
  const p = withWidgets([creation('c1', 'priv1', { caption: 'my caption' })])

  it('not in the published site, its stylesheet, site.json, feed.xml or assets', () => {
    for (const choice of ['published', 'draft'] as const) {
      const files = generateSite(p, { design: choice })
      for (const [name, text] of everything(files)) {
        expect(text, `${choice}/${name}`).not.toContain(SECRET)
        expect(text, `${choice}/${name}`).not.toContain('t-creation')
        expect(text, `${choice}/${name}`).not.toContain('my caption')
      }
      expect([...files.keys()].filter((n) => n.startsWith('assets/'))).toEqual(['assets/sea.png'])
      const json = JSON.parse(dec.decode(files.get('site.json')!))
      expect(JSON.stringify(json.web)).not.toContain('creation')
    }
  })

  it('not in the exported ZIP', () => {
    for (const [name, data] of Object.entries(unzipSync(exportSite(p)))) {
      if (name.startsWith('assets/')) continue
      expect(dec.decode(data), name).not.toContain(SECRET)
    }
  })

  it('not in the Atelier preview of the draft or of the published snapshot', () => {
    const html = renderPreviewPage(p, p.web.draft.pages[0]!.id, (x) => x)
    expect(html).not.toContain('t-creation')
    expect(html).not.toContain(SECRET)
    const published = publicProjection(p, 'published')
    expect(published.web.draft.widgets.some((w) => w.content.type === 'creation')).toBe(false)
  })

  it('the widget is still in the owner’s draft (it comes back when the entry is made public)', () => {
    expect(p.web.draft.widgets.some((w) => w.content.type === 'creation')).toBe(true)
    const again = setVisibility('priv1', 'public')(p)
    const files = generateSite(again, { design: 'published' })
    expect(dec.decode(files.get('index.html')!)).toContain('t-creation')
  })

  it('a widget with no entry chosen is left out too', () => {
    const q = withWidgets([creation('c2', undefined)])
    expect(dec.decode(generateSite(q).get('index.html')!)).not.toContain('t-creation')
  })

  it('an entry made private AFTER publishing disappears from what is built', () => {
    const q = withWidgets([creation('c1', 'pub1')])
    expect(dec.decode(generateSite(q).get('index.html')!)).toContain('t-creation')
    const hidden = setVisibility('pub1', 'private')(q)
    for (const [name, text] of everything(generateSite(hidden))) {
      expect(text, name).not.toContain('t-creation')
      expect(text, name).not.toContain('First day at the sea')
    }
  })
})

describe('creation widget: public entries render a picture and a link', () => {
  const p = withWidgets([creation('c1', 'pub1', { caption: 'I made this' })])

  it('on the home page and on a sub page', () => {
    const files = generateSite(p)
    const doc = new JSDOM(dec.decode(files.get('index.html')!)).window.document
    const card = doc.querySelector('.t-creation')!
    expect(card.querySelector('a.creation')!.getAttribute('href')).toBe('posts/first-day.html')
    expect(card.querySelector('img')!.getAttribute('src')).toBe('assets/sea.png')
    expect(card.querySelector('.entry-title')!.textContent).toBe('First day at the sea')
    expect(card.querySelector('.creation-caption')!.textContent).toBe('I made this')
    expect(files.has('posts/first-day.html')).toBe(true)
    expect(files.has('assets/sea.png')).toBe(true)
  })

  it('showImage off: no picture, still the link', () => {
    const q = withWidgets([creation('c1', 'pub1', { showImage: false })])
    const card = new JSDOM(dec.decode(generateSite(q).get('index.html')!)).window.document.querySelector('.t-creation')!
    expect(card.querySelector('img')).toBeNull()
    expect(card.querySelector('a.creation')).not.toBeNull()
  })

  it('feed.xml is exactly the same with or without the component', () => {
    const without = withWidgets([])
    expect(dec.decode(generateSite(p).get('feed.xml')!)).toBe(dec.decode(generateSite(without).get('feed.xml')!))
  })

  it('escapes the owner’s text', () => {
    const q = withWidgets([creation('c1', 'pub1', { caption: '<img src=x onerror=alert(1)>', heading: '"><script>' })])
    const html = dec.decode(generateSite(q).get('index.html')!)
    expect(html).not.toContain('<img src=x onerror')
    const inline = [...new JSDOM(html).window.document.querySelectorAll('script')].filter((x) => !x.getAttribute('src') && x.getAttribute('type') !== 'application/json')
    expect(inline.length).toBe(0)
  })
})

describe('creation widget: gifts', () => {
  function giftProject(shareable: boolean): Project {
    const p = base()
    const post = { ...p.posts[0]!, id: 'gift1', slug: 'a-gift', title: 'A letter', kind: 'gift' as const, visibility: 'public' as const, imageIds: ['sea'] }
    const gift = { id: 'g1', postId: 'gift1', from: 'a-friend', receivedAt: '2026-11-20T09:30:00.000Z', shareable, letter: { v: 1 as const, paper: 'cream' as const, items: [] } }
    return { ...p, posts: [...p.posts, post], gifts: [gift] }
  }

  it('a shareable public gift can be shown', () => {
    const p = withWidgets([creation('c1', 'gift1')], giftProject(true))
    expect(dec.decode(generateSite(p).get('index.html')!)).toContain('t-creation')
  })

  it('a public gift record whose sender did not allow sharing cannot even exist (the schema refuses it)', () => {
    expect(parseProject(giftProject(false)).ok).toBe(false)
  })

  it('a private gift is not shown, and the owner may only make a shareable gift public', () => {
    const p = withWidgets([creation('c1', 'gift1')], setVisibility('gift1', 'private')(giftProject(true)))
    for (const [name, text] of everything(generateSite(p))) {
      expect(text, name).not.toContain('t-creation')
      expect(text, name).not.toContain('A letter')
    }
    expect(() => setVisibility('gift1', 'public')({ ...giftProject(false), posts: giftProject(false).posts.map((x) => (x.id === 'gift1' ? { ...x, visibility: 'private' as const } : x)) })).toThrow(/did not allow/)
  })

  it('publicDesign alone enforces it when given the gift lists (belt and braces)', () => {
    const d0 = base().web.draft
    const d = { ...d0, widgets: [...d0.widgets, creation('c1', 'gift1')] }
    const ctx = { publicPostIds: new Set(['gift1']), giftPostIds: new Set(['gift1']), shareableGiftPostIds: new Set<string>() }
    expect(publicDesign(d, ctx).widgets.some((w) => w.content.type === 'creation')).toBe(false)
    expect(publicDesign(d, { ...ctx, shareableGiftPostIds: new Set(['gift1']) }).widgets.some((w) => w.content.type === 'creation')).toBe(true)
  })
})

describe('creation widget: deleting the entry', () => {
  it('removes the component from the draft and from the published snapshot, and the project stays valid', () => {
    const p = withWidgets([creation('c1', 'pub1'), creation('c2', 'priv1')])
    const after = deletePost('pub1')(p)
    expect(after.web.draft.widgets.some((w) => w.id === 'c1')).toBe(false)
    expect(after.web.published!.design.widgets.some((w) => w.id === 'c1')).toBe(false)
    expect(after.web.draft.widgets.some((w) => w.id === 'c2')).toBe(true)
    expect(parseProject(after).ok).toBe(true)
    expect(dec.decode(generateSite(after).get('index.html')!)).not.toContain('t-creation')
  })

  it('forgetPostInDesign keeps the other components and their order', () => {
    const d = withWidgets([creation('c1', 'pub1')]).web.draft
    const out = forgetPostInDesign(d, 'pub1')
    expect(out.widgets.length).toBe(d.widgets.length - 1)
    expect(out.widgets.map((w) => w.order)).toEqual(out.widgets.map((_, i) => i))
  })
})

describe('creation widget: properties over arbitrary projects', () => {
  it('no creation widget in the public design points at a private entry or a gift that may not be shared', () => {
    fc.assert(
      fc.property(projectArb, (p) => {
        const pub = publicProjection(p)
        const publicIds = new Set(pub.posts.map((x) => x.id))
        for (const w of pub.web.draft.widgets) {
          if (w.content.type !== 'creation') continue
          const postId = w.content.postId
          expect(postId).toBeDefined()
          expect(publicIds.has(postId!)).toBe(true)
          const post = pub.posts.find((x) => x.id === postId)!
          if (post.kind === 'gift') expect(pub.gifts.some((g) => g.postId === post.id && g.shareable)).toBe(true)
        }
        // Whatever the draft says, the same holds for the draft view used by the preview.
        const preview = publicProjection(p, 'draft')
        const previewIds = new Set(preview.posts.map((x) => x.id))
        for (const w of preview.web.draft.widgets) if (w.content.type === 'creation') expect(previewIds.has(w.content.postId ?? '')).toBe(true)
      }),
      { numRuns: 300 },
    )
  })

  it('every creation card on a generated page links to a public entry page that exists', () => {
    fc.assert(
      fc.property(projectArb, (p) => {
        const files = generateSite(p)
        let cards = 0
        for (const [path, bytes] of files) {
          if (!path.endsWith('.html')) continue
          const doc = new JSDOM(dec.decode(bytes)).window.document
          for (const a of doc.querySelectorAll('.t-creation a.creation')) {
            cards++
            const target = new URL(a.getAttribute('href')!, `https://h.test/${path}`).pathname.slice(1)
            expect(files.has(target), `${path} → ${target}`).toBe(true)
          }
        }
        return cards >= 0
      }),
      { numRuns: 40 },
    )
  }, 120_000)
})
