import { describe, expect, it } from 'vitest'
import { generateSite, renderPreviewPage } from '../src/core/generate.ts'
import {
  SiteDesignSchema,
  STARTER_STRINGS,
  STARTER_TOKENS,
  STYLES,
  starterDesign,
  type SiteDesign,
  type WidgetType,
} from '../src/core/design.ts'
import { applyStyle } from '../src/core/designOps.ts'
import { designCss } from '../src/core/siteCss.ts'
import { exportSite } from '../src/core/exportZip.ts'
import { createProject, setVisibility, addPost } from '../src/editor/commands.ts'
import { unzipSync } from 'fflate'

const dec = new TextDecoder()
const HEX = /^#[0-9a-f]{6}$/i

const project = (lang: 'en' | 'zh' = 'en') => createProject({ lang, title: 'Rowan', slug: 'rowan-test', style: 'starry', ghostName: 'Boo', ghostColor: 'white' })

describe('Starry Cabinet: the model (Req 1)', () => {
  it('is a listed style with a complete, valid token set', () => {
    expect(STYLES).toContain('starry')
    const t = STARTER_TOKENS.starry
    for (const k of ['bg', 'patternColor', 'text', 'muted', 'accent', 'link', 'panel', 'panelText', 'borderColor'] as const) expect(t[k], k).toMatch(HEX)
  })

  it.each(['en', 'zh'] as const)('starterDesign validates in %s', (lang) => {
    const d = starterDesign('starry', { title: 'Rowan', lang })
    expect(SiteDesignSchema.safeParse(d).success).toBe(true)
  })

  it('applyStyle works with and without keepWidgets, and does not touch the other styles', () => {
    const base = starterDesign('blank', { title: 'Rowan', lang: 'en' })
    const kept = applyStyle('starry', { keepWidgets: true, pageId: 'home', lang: 'en', newId: (i) => `n${i}` })(base)
    expect(kept.style).toBe('starry')
    expect(kept.tokens).toEqual(STARTER_TOKENS.starry)
    expect(kept.widgets.length).toBe(base.widgets.length)
    const replaced = applyStyle('starry', { keepWidgets: false, pageId: 'home', lang: 'en', newId: (i) => `n${i}` })(base)
    expect(replaced.widgets.length).toBeGreaterThan(8)
    expect(SiteDesignSchema.safeParse(replaced).success).toBe(true)
    // the existing styles keep their exact look (spot-check the values the film and the demos rely on)
    expect(STARTER_TOKENS.keepsake.bg).toBe('#f7eeda')
    expect(STARTER_TOKENS.retro.bg).toBe('#0b0b3b')
  })
})

describe('Starry Cabinet: the starter page is a page, not a template (Req 2)', () => {
  const d: SiteDesign = starterDesign('starry', { title: 'Rowan', lang: 'en' })
  const types = d.widgets.map((w) => w.content.type)

  it('has every part of a lived-in homepage', () => {
    for (const need of ['welcome', 'gallery', 'diary', 'memories', 'about', 'boo', 'guestbook', 'links', 'webring', 'button', 'divider'] as WidgetType[]) {
      expect(types, need).toContain(need)
    }
  })

  it.each(['en', 'zh'] as const)('uses no generic placeholder copy (%s)', (lang) => {
    const dd = starterDesign('starry', { title: 'Rowan', lang })
    const generic = new Set([STARTER_STRINGS[lang].welcomeText, STARTER_STRINGS[lang].aboutText, STARTER_STRINGS[lang].welcome, STARTER_STRINGS[lang].about])
    for (const w of dd.widgets) {
      const c = w.content as Record<string, unknown>
      for (const key of ['heading', 'text', 'intro']) {
        const v = c[key]
        if (typeof v === 'string') expect(generic.has(v), `${w.content.type}.${key} = ${v}`).toBe(false)
      }
    }
  })

  it('does not state facts about the owner', () => {
    const text = JSON.stringify(d.widgets.map((w) => w.content))
    for (const claim of [/I live in/i, /I am a/i, /years old/i, /my name is/i]) expect(text).not.toMatch(claim)
  })

  it('hides empty modules from visitors but keeps them visible to the owner', () => {
    const files = generateSite(publish(project()))
    const css = dec.decode(files.get('style.css')!)
    expect(css).toContain('body.style-starry:not(.is-preview) .w:has(> p.muted:last-child){display:none}')
    // the owner's preview carries the class that keeps those modules visible, a visitor's page does not
    expect(dec.decode(files.get('index.html')!)).not.toContain('is-preview')
    const preview = renderPreviewPage(project(), 'home', (x) => x)
    expect(preview).toContain('is-preview')
  })
})

describe('Starry Cabinet: the stylesheet is safe and scoped (Req 3.2, 3.4)', () => {
  const pub = publish(project())
  const css = designCss(pub, (p) => p)
  const starry = css.split('\n').filter((l) => l.includes('style-starry'))

  it('has rules, and every one of them is scoped to body.style-starry', () => {
    expect(starry.length).toBeGreaterThan(25)
    const block = starryBlock(css)
    // every selector in the starry block starts with body.style-starry (a media query wrapper is allowed)
    for (const line of block.split('\n')) {
      const t = line.trim()
      if (!t || t.startsWith('/*') || t.startsWith('*') || t.startsWith('}') || t.startsWith('@media')) continue
      expect(t.startsWith('body.style-starry'), t).toBe(true)
    }
  })

  it('cannot fetch anything or run anything', () => {
    const block = starryBlock(css)
    expect(block).not.toMatch(/@import/i)
    expect(block).not.toMatch(/expression\s*\(/i)
    expect(block).not.toMatch(/javascript:/i)
    expect(block).not.toMatch(/url\(\s*(?!["']?data:image\/svg\+xml)/i)
  })

  it('does not leak into the other styles', () => {
    for (const s of STYLES.filter((x) => x !== 'starry')) {
      const p = publish(createProject({ lang: 'en', title: 'T', slug: 't-test', style: s, ghostName: 'Boo', ghostColor: 'white' }))
      expect(designCss(p, (x) => x)).not.toContain('style-starry')
    }
  })

  it('ships in the export ZIP, so the offline copy looks the same', () => {
    const zip = unzipSync(exportSite(publish(project())))
    expect(dec.decode(zip['style.css']!)).toContain('body.style-starry')
    expect(dec.decode(zip['index.html']!)).toContain('style-starry')
  })
})

describe('Starry Cabinet: privacy still holds (Req 2.4)', () => {
  it('a private entry never reaches the starry page or its stylesheet', () => {
    const MARK = 'PRIVATE-MARK-7f3a91'
    let p = project()
    p = addPost({ id: 'priv', title: MARK, body: `${MARK} body`, kind: 'memo', tags: [], createdAt: '2026-12-01T10:00:00.000Z', imageIds: [] })(p)
    p = addPost({ id: 'pub', title: 'A star for the way home', body: 'Drawn on the hill.', kind: 'photo', tags: ['creation'], createdAt: '2026-12-01T11:00:00.000Z', imageIds: [] })(p)
    p = setVisibility('pub', 'public')(p)
    const out = generateSite(publish(p))
    for (const [name, bytes] of out) {
      if (/\.(png|jpe?g|webp|gif|mp3|m4a|wav|webm|ogg)$/i.test(name)) continue
      expect(dec.decode(bytes), name).not.toContain(MARK)
    }
    expect(dec.decode(out.get('index.html')!)).toContain('A star for the way home')
  })
})

/** The starry block of the stylesheet: from its first rule to the end of its last. */
function starryBlock(css: string): string {
  const i = css.search(/^body\.style-starry/m)
  const end = css.indexOf('/* end starry */')
  return css.slice(i, end === -1 ? undefined : end)
}

function publish(p: ReturnType<typeof project>) {
  return { ...p, web: { ...p.web, published: { design: p.web.draft, at: '2026-12-02T00:00:00.000Z' } } }
}
