import {
  clampNumber,
  defaultSpan,
  freeBox,
  freeCanvasHeight,
  FREE_DEFAULTS,
  DEFAULT_LAYOUT,
  DEFAULT_STYLE,
  MAX_PAGES,
  MAX_WIDGETS,
  newWidgetContent,
  pageWidgets,
  renumber,
  STARTER_TOKENS,
  starterWidgets,
  type DecorationAsset,
  type SiteDesign,
  type SitePage,
  type SiteWidget,
  type StyleId,
  type ThemeTokens,
  type WebsiteButton,
  type WidgetContent,
  type WidgetType,
} from './design.ts'

/**
 * Pure operations on a SiteDesign. The editor wraps each in a Command, the store validates the
 * result. None of them touches posts, the room or recordings: decorating the website never
 * changes the home or deletes an entry.
 */
export type DesignOp = (d: SiteDesign) => SiteDesign

const widgetsOf = (d: SiteDesign, pageId: string) => pageWidgets(d, pageId)

/** Adds a widget at `index` on a page (end of page when omitted). */
export const addWidget =
  (id: string, pageId: string, type: WidgetType, lang: 'en' | 'zh', index?: number, content?: WidgetContent): DesignOp =>
  (d) => {
    if (d.widgets.length >= MAX_WIDGETS) throw new Error('This website already has the most components it can hold')
    if (d.widgets.some((w) => w.id === id)) throw new Error('Duplicate id')
    if (!d.pages.some((p) => p.id === pageId)) throw new Error('No such page')
    const list = widgetsOf(d, pageId)
    const at = index === undefined ? list.length : Math.max(0, Math.min(index, list.length))
    const w: SiteWidget = {
      id,
      pageId,
      order: 0,
      hidden: false,
      layout: { ...DEFAULT_LAYOUT, span: defaultSpan(type), mobile: defaultSpan(type) === 1 ? 'half' : 'full' },
      style: { ...DEFAULT_STYLE },
      content: content ?? newWidgetContent(type, lang),
    }
    return withOrder(d, pageId, [...list.slice(0, at), w, ...list.slice(at)])
  }

export const removeWidget =
  (id: string): DesignOp =>
  (d) => ({ ...d, widgets: renumber(d.widgets.filter((w) => w.id !== id)) })

/** Moves a widget to position `index` within its page (drag-and-drop and up/down buttons). */
export const moveWidget =
  (id: string, index: number): DesignOp =>
  (d) => {
    const w = d.widgets.find((x) => x.id === id)
    if (!w) return d
    const rest = widgetsOf(d, w.pageId).filter((x) => x.id !== id)
    const at = Math.max(0, Math.min(Math.trunc(index), rest.length))
    return withOrder(d, w.pageId, [...rest.slice(0, at), w, ...rest.slice(at)])
  }

/** Moves a widget to the end of another page. */
export const moveWidgetToPage =
  (id: string, pageId: string): DesignOp =>
  (d) => {
    const w = d.widgets.find((x) => x.id === id)
    if (!w || w.pageId === pageId || !d.pages.some((p) => p.id === pageId)) return d
    const moved = { ...w, pageId, order: widgetsOf(d, pageId).length }
    return { ...d, widgets: renumber(d.widgets.map((x) => (x.id === id ? moved : x))) }
  }

export const duplicateWidget =
  (id: string, newId: string): DesignOp =>
  (d) => {
    const w = d.widgets.find((x) => x.id === id)
    if (!w) return d
    if (d.widgets.length >= MAX_WIDGETS) throw new Error('This website already has the most components it can hold')
    const list = widgetsOf(d, w.pageId)
    const at = list.findIndex((x) => x.id === id) + 1
    const copy: SiteWidget = { ...structuredClone(w), id: newId }
    const page = d.pages.find((p) => p.id === w.pageId)
    if (page?.free) {
      // On a free page the copy sits a little down and to the right of the original, so it can be seen
      // and grabbed; it is never in the original's group (dragging one must not drag both).
      const placed = placeAll(d, w.pageId)
      const orig = placed.widgets.find((x) => x.id === id)!
      const b = freeBox(orig.layout, 0)
      const { group: _g, ...rest } = copy.layout
      copy.layout = { ...rest, ...boxLayout(clampBox({ ...b, x: b.x + 3, y: b.y + 24 })) }
      return withOrder(placed, w.pageId, [...pageWidgets(placed, w.pageId).slice(0, at), copy, ...pageWidgets(placed, w.pageId).slice(at)])
    }
    return withOrder(d, w.pageId, [...list.slice(0, at), copy, ...list.slice(at)])
  }

/** Replaces a widget's content. The type cannot change. */
export const setWidgetContent =
  (id: string, content: WidgetContent): DesignOp =>
  (d) => ({
    ...d,
    widgets: d.widgets.map((w) => {
      if (w.id !== id) return w
      if (w.content.type !== content.type) throw new Error('A component cannot change its type')
      return { ...w, content }
    }),
  })

export const setWidgetLayout =
  (id: string, patch: Partial<SiteWidget['layout']>): DesignOp =>
  (d) => ({ ...d, widgets: d.widgets.map((w) => (w.id === id ? { ...w, layout: { ...w.layout, ...patch } } : w)) })

export const setWidgetStyle =
  (id: string, patch: Partial<Omit<SiteWidget['style'], 'bg' | 'fg'>> & { bg?: string | null; fg?: string | null }): DesignOp =>
  (d) => ({
    ...d,
    widgets: d.widgets.map((w) => {
      if (w.id !== id) return w
      const next: Record<string, unknown> = { ...w.style, ...patch }
      for (const k of ['bg', 'fg'] as const) if (next[k] === null || next[k] === undefined) delete next[k]
      return { ...w, style: next as SiteWidget['style'] }
    }),
  })

export const setWidgetHidden =
  (id: string, hidden: boolean): DesignOp =>
  (d) => ({ ...d, widgets: d.widgets.map((w) => (w.id === id ? { ...w, hidden } : w)) })

export const setTokens =
  (patch: Partial<Omit<ThemeTokens, 'bgAssetId'>> & { bgAssetId?: string | null }): DesignOp =>
  (d) => {
    const next: Record<string, unknown> = { ...d.tokens, ...patch }
    if (next.bgAssetId === null || next.bgAssetId === undefined) delete next.bgAssetId
    return { ...d, tokens: next as ThemeTokens }
  }

export const setIdentity =
  (patch: { welcome?: string; faviconAssetId?: string | null }): DesignOp =>
  (d) => {
    const next: SiteDesign = { ...d, ...(patch.welcome !== undefined ? { welcome: patch.welcome } : {}) }
    if (patch.faviconAssetId === null) delete next.faviconAssetId
    else if (patch.faviconAssetId !== undefined) next.faviconAssetId = patch.faviconAssetId
    return next
  }

/**
 * Starts from a style. `keepWidgets` only restyles (colours, fonts, background); otherwise the
 * components of the current page are replaced by the style's starter set. Content is never touched.
 */
export const applyStyle =
  (style: StyleId, opts: { keepWidgets: boolean; pageId: string; lang: 'en' | 'zh'; newId: (i: number) => string }): DesignOp =>
  (d) => {
    const restyled: SiteDesign = { ...d, style, tokens: { ...STARTER_TOKENS[style] } }
    if (opts.keepWidgets) {
      // Widgets that forced a look follow the new style.
      return { ...restyled, widgets: d.widgets.map((w) => ({ ...w, style: { ...w.style, look: 'auto', tilt: style === 'scrapbook' ? w.style.tilt : 0 } })) }
    }
    const others = d.widgets.filter((w) => w.pageId !== opts.pageId)
    const fresh = starterWidgets(style, opts.lang, opts.pageId, opts.newId)
    return { ...restyled, widgets: renumber([...others, ...fresh]) }
  }

// ------------------------------------------------------------------ pages

export const addPage =
  (page: SitePage): DesignOp =>
  (d) => {
    if (d.pages.length >= MAX_PAGES) throw new Error('A website can have up to 8 pages')
    if (d.pages.some((p) => p.id === page.id || p.slug === page.slug)) throw new Error('That page address is taken')
    if (page.slug === 'index') throw new Error('That page address is taken')
    return { ...d, pages: [...d.pages, page] }
  }

export const updatePage =
  (id: string, patch: Partial<Omit<SitePage, 'id'>>): DesignOp =>
  (d) => {
    const isHome = d.pages[0]?.id === id
    if (patch.slug !== undefined) {
      if (isHome) throw new Error('The home page address cannot change')
      if (patch.slug === 'index' || d.pages.some((p) => p.id !== id && p.slug === patch.slug)) throw new Error('That page address is taken')
    }
    return { ...d, pages: d.pages.map((p) => (p.id === id ? { ...p, ...patch, id } : p)) }
  }

/** Removes a page and its components. The home page stays. */
export const removePage =
  (id: string): DesignOp =>
  (d) => {
    if (d.pages[0]?.id === id) throw new Error('The home page cannot be removed')
    return { ...d, pages: d.pages.filter((p) => p.id !== id), widgets: renumber(d.widgets.filter((w) => w.pageId !== id)) }
  }

export const movePage =
  (id: string, delta: -1 | 1): DesignOp =>
  (d) => {
    const i = d.pages.findIndex((p) => p.id === id)
    const j = i + delta
    // The home page is always first.
    if (i <= 0 || j <= 0 || j >= d.pages.length) return d
    const pages = [...d.pages]
    ;[pages[i], pages[j]] = [pages[j]!, pages[i]!]
    return { ...d, pages }
  }

// ------------------------------------------------------------------ decorations and badge

export const addDecoration =
  (asset: DecorationAsset): DesignOp =>
  (d) => ({ ...d, assets: [...d.assets.filter((a) => a.id !== asset.id), asset] })

/** Removes a decoration and every reference to it. */
export const removeDecoration =
  (id: string): DesignOp =>
  (d) => {
    const tokens: Record<string, unknown> = { ...d.tokens }
    if (tokens.bgAssetId === id) delete tokens.bgAssetId
    const next: SiteDesign = {
      ...d,
      tokens: tokens as ThemeTokens,
      assets: d.assets.filter((a) => a.id !== id),
      widgets: d.widgets.map((w) => {
        const c = w.content
        if ((c.type === 'about' || c.type === 'image' || c.type === 'sticker') && c.assetId === id) {
          const { assetId: _a, ...rest } = c
          return { ...w, content: rest as WidgetContent }
        }
        if (c.type === 'gallery' && c.assetIds.includes(id)) return { ...w, content: { ...c, assetIds: c.assetIds.filter((x) => x !== id) } }
        return w
      }),
    }
    if (next.faviconAssetId === id) delete next.faviconAssetId
    if (next.buttonAssetId === id) delete next.buttonAssetId
    if (next.button.imageAssetId === id) {
      const { imageAssetId: _i, ...b } = next.button
      next.button = b
    }
    return next
  }

export const setButton =
  (button: WebsiteButton, renderedAssetId: string | null): DesignOp =>
  (d) => {
    const next: SiteDesign = { ...d, button }
    if (renderedAssetId) next.buttonAssetId = renderedAssetId
    else delete next.buttonAssetId
    return next
  }

function withOrder(d: SiteDesign, pageId: string, ordered: SiteWidget[]): SiteDesign {
  const others = d.widgets.filter((w) => w.pageId !== pageId)
  return { ...d, widgets: [...others, ...ordered.map((w, i) => ({ ...w, order: i }))] }
}

// ------------------------------------------------------------------ free canvas

type Box = { x: number; y: number; w: number; h: number; angle: number; layer: number }
const round2 = (n: number) => Math.round(n * 100) / 100

/** Clamps a box so it lies inside the canvas: 8 <= w <= 100, 0 <= x <= 100 - w, bounded y, h, angle. */
function clampBox(b: Box): Box {
  const w = round2(clampNumber(b.w, FREE_DEFAULTS.minWidthPct, 100))
  return {
    ...b,
    w,
    x: round2(clampNumber(b.x, 0, 100 - w)),
    y: round2(clampNumber(b.y, 0, 5000)),
    h: round2(clampNumber(b.h, 60, 1800)),
    angle: round2(clampNumber(b.angle, -180, 180)),
  }
}

const boxLayout = (b: Box): Pick<SiteWidget['layout'], 'canvasX' | 'canvasY' | 'widthPct' | 'heightPx'> => ({
  canvasX: b.x,
  canvasY: b.y,
  widthPct: b.w,
  heightPx: b.h,
})

/** Writes explicit canvas numbers into every widget of a page that has none, so later edits cannot shift them. */
function placeAll(d: SiteDesign, pageId: string): SiteDesign {
  const list = pageWidgets(d, pageId)
  const patch = new Map<string, SiteWidget['layout']>()
  list.forEach((w, i) => {
    const l = w.layout
    if (l.canvasX !== undefined && l.canvasY !== undefined && l.widthPct !== undefined && l.heightPx !== undefined) return
    patch.set(w.id, { ...l, ...boxLayout(freeBox(l, i)) })
  })
  if (!patch.size) return d
  return { ...d, widgets: d.widgets.map((w) => (patch.has(w.id) ? { ...w, layout: patch.get(w.id)! } : w)) }
}

/** A rough height (px) of a widget on a desktop-width page; only used to turn a grid into a canvas. */
export function estimatedHeight(w: SiteWidget): number {
  const c = w.content
  switch (c.type) {
    case 'divider':
      return 60
    case 'sticker':
      return c.size === 'l' ? 140 : c.size === 'm' ? 100 : 70
    case 'construction':
      return 70
    case 'button':
    case 'webring':
    case 'boo':
      return 130
    case 'welcome':
      return 150
    case 'image':
      return 220
    case 'diary':
      return 280 + Math.min(c.count, 6) * 10
    case 'gallery':
      return 260
    case 'guestbook':
      return 300
    default:
      return 200
  }
}

const GRID_GAP_PX = 14
const REF_WIDTH_PX = 980

/**
 * Where each widget of a grid page sits on screen: the same row-by-row flow the browser uses
 * (each widget takes `span` of the page's columns, wrapping to a new row when it does not fit).
 * Returns canvas boxes (x and w in %, y and h in px).
 */
function gridBoxes(d: SiteDesign, pageId: string): Map<string, Box> {
  const page = d.pages.find((p) => p.id === pageId)!
  const cols = page.columns
  const out = new Map<string, Box>()
  let col = 0
  let y = 0
  let rowH = 0
  const gapPct = (GRID_GAP_PX / REF_WIDTH_PX) * 100
  const colPct = 100 / cols
  for (const w of pageWidgets(d, pageId)) {
    const span = Math.min(w.layout.span, cols)
    const h = estimatedHeight(w)
    if (w.layout.desktop === 'hide') {
      // Not shown on wide screens, so it takes no room there, but it keeps its place in the reading
      // order (phones still show it): it sits where the flow is now.
      const room = Math.max(FREE_DEFAULTS.minWidthPct, Math.min(span, cols - col) * colPct - gapPct)
      out.set(w.id, clampBox({ x: col * colPct, y, w: room, h, angle: 0, layer: 0 }))
      continue
    }
    if (col + span > cols) {
      y += rowH + GRID_GAP_PX
      col = 0
      rowH = 0
    }
    const x = col * colPct + (w.layout.offsetX ?? 0) / (REF_WIDTH_PX / 100)
    out.set(w.id, clampBox({ x, y: y + (w.layout.offsetY ?? 0), w: span * colPct - gapPct, h, angle: 0, layer: 0 }))
    rowH = Math.max(rowH, h)
    col += span
  }
  return out
}

/**
 * Turns a page into a free canvas without moving anything: every widget that has no canvas position yet
 * gets the one it has in the grid today, so nothing stacks at the top left. Positions the owner already
 * chose are kept. The page's reading order for phones stays the same (rows top to bottom, left to right).
 */
export type MeasuredGrid = { canvasWidth: number; boxes: Record<string, { x: number; y: number; w: number; h: number }> }

export const toFreeLayout =
  (pageId: string, measured?: MeasuredGrid): DesignOp =>
  (d) => {
    const page = d.pages.find((p) => p.id === pageId)
    if (!page) throw new Error('No such page')
    const boxes = gridBoxes(d, pageId)
    // Where the editor could see the real grid (sizes of the rendered components), use that instead of the estimate.
    if (measured && measured.canvasWidth > 0) {
      for (const [id, b] of Object.entries(measured.boxes)) {
        if (!boxes.has(id) || ![b.x, b.y, b.w, b.h].every(Number.isFinite)) continue
        boxes.set(id, clampBox({ x: (b.x / measured.canvasWidth) * 100, y: b.y, w: (b.w / measured.canvasWidth) * 100, h: b.h, angle: 0, layer: 0 }))
      }
    }
    const widgets = d.widgets.map((w) => {
      if (w.pageId !== pageId) return w
      const g = boxes.get(w.id)!
      const l = w.layout
      return {
        ...w,
        layout: {
          ...l,
          canvasX: l.canvasX ?? g.x,
          canvasY: l.canvasY ?? g.y,
          widthPct: l.widthPct ?? g.w,
          heightPx: l.heightPx ?? g.h,
        },
      }
    })
    return { ...d, pages: d.pages.map((p) => (p.id === pageId ? { ...p, free: true } : p)), widgets }
  }

/** Free canvas on or off for a page. Turning it on keeps every widget where it appears today. */
export const setPageFree =
  (pageId: string, free: boolean, measured?: MeasuredGrid): DesignOp =>
  (d) => (free ? toFreeLayout(pageId, measured)(d) : updatePage(pageId, { free: false })(d))

const isFree = (d: SiteDesign, pageId: string) => d.pages.find((p) => p.id === pageId)?.free === true

/** The ids that exist, are on one free page (the first id's page), without repeats. */
function freeTargets(d: SiteDesign, ids: readonly string[]): { pageId: string; ids: string[] } | undefined {
  const first = d.widgets.find((w) => w.id === ids[0])
  if (!first || !isFree(d, first.pageId)) return undefined
  const ok = new Set(d.widgets.filter((w) => w.pageId === first.pageId).map((w) => w.id))
  return { pageId: first.pageId, ids: [...new Set(ids)].filter((x) => ok.has(x)) }
}

/** The ids plus every widget that shares a group name with one of them (they move as one). */
export function withGroupMates(d: SiteDesign, ids: readonly string[]): string[] {
  const chosen = d.widgets.filter((w) => ids.includes(w.id))
  const groups = new Set(chosen.map((w) => w.layout.group).filter((g): g is string => !!g))
  const pages = new Set(chosen.map((w) => w.pageId))
  return d.widgets
    .filter((w) => ids.includes(w.id) || (w.layout.group && groups.has(w.layout.group) && pages.has(w.pageId)))
    .map((w) => w.id)
}

function boxesOf(d: SiteDesign, pageId: string, ids: readonly string[]): Map<string, Box> {
  const list = pageWidgets(d, pageId)
  return new Map(list.filter((w) => ids.includes(w.id)).map((w) => [w.id, freeBox(w.layout, list.indexOf(w))]))
}

function withBoxes(d: SiteDesign, boxes: Map<string, Box>): SiteDesign {
  let changed = false
  const widgets = d.widgets.map((w) => {
    const b = boxes.get(w.id)
    if (!b) return w
    const l = w.layout
    if (l.canvasX === b.x && l.canvasY === b.y && l.widthPct === b.w && l.heightPx === b.h) return w
    changed = true
    return { ...w, layout: { ...l, ...boxLayout(b) } }
  })
  return changed ? { ...d, widgets } : d
}

/**
 * Sets (part of) a widget's canvas box and clamps it into the canvas. Dragging, resizing and rotating
 * all use this. When only the width changes, x is kept and the width is cut to fit; when only x
 * changes, the widget stops at the right edge.
 */
export const setCanvasBox =
  (id: string, patch: Partial<{ x: number; y: number; w: number; h: number; angle: number }>): DesignOp =>
  (d) => {
    const t = freeTargets(d, [id])
    if (!t || !t.ids.length) return d
    const list = pageWidgets(d, t.pageId)
    const w = list.find((x) => x.id === id)!
    const placed = placeAll(d, t.pageId)
    const cur = freeBox(placed.widgets.find((x) => x.id === id)!.layout, list.indexOf(w))
    const next: Box = { ...cur }
    if (patch.w !== undefined && Number.isFinite(patch.w)) next.w = clampNumber(patch.w, FREE_DEFAULTS.minWidthPct, 100)
    if (patch.x !== undefined && Number.isFinite(patch.x)) next.x = patch.x
    if (patch.w !== undefined && patch.x === undefined) next.w = Math.min(next.w, 100 - next.x)
    if (patch.w !== undefined && patch.x === undefined && next.w < FREE_DEFAULTS.minWidthPct) next.x = 100 - FREE_DEFAULTS.minWidthPct
    if (patch.y !== undefined && Number.isFinite(patch.y)) next.y = patch.y
    if (patch.h !== undefined && Number.isFinite(patch.h)) next.h = patch.h
    if (patch.angle !== undefined && Number.isFinite(patch.angle)) next.angle = patch.angle
    const out = clampBox(next)
    const widgets = placed.widgets.map((x) => {
      if (x.id !== id) return x
      const layout = { ...x.layout, ...boxLayout(out) }
      if (patch.angle !== undefined && Number.isFinite(patch.angle)) layout.angle = out.angle
      return { ...x, layout }
    })
    return { ...placed, widgets }
  }

/** Moves widgets together by (dx %, dy px). The whole selection stops at the canvas edge: it never changes shape. */
export const moveWidgetsBy =
  (ids: readonly string[], dx: number, dy: number): DesignOp =>
  (d) => {
    const t = freeTargets(d, ids)
    if (!t || !t.ids.length || !Number.isFinite(dx) || !Number.isFinite(dy)) return d
    const placed = placeAll(d, t.pageId)
    const boxes = boxesOf(placed, t.pageId, t.ids)
    const all = [...boxes.values()]
    const lo = { x: Math.min(...all.map((b) => b.x)), y: Math.min(...all.map((b) => b.y)) }
    const hi = { x: Math.max(...all.map((b) => b.x + b.w)), y: Math.max(...all.map((b) => b.y)) }
    const ddx = clampNumber(dx, -lo.x, 100 - hi.x)
    const ddy = clampNumber(dy, -lo.y, 5000 - hi.y)
    const moved = new Map([...boxes].map(([id, b]) => [id, clampBox({ ...b, x: b.x + ddx, y: b.y + ddy })]))
    return withBoxes(placed, moved)
  }

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'middleY' | 'bottom'

/**
 * Aligns widgets to the edges or centre of the whole selection. A single widget aligns to the canvas
 * (page edges, centre, and the bottom of the canvas).
 */
export const alignWidgets =
  (ids: readonly string[], mode: AlignMode): DesignOp =>
  (d) => {
    const t = freeTargets(d, ids)
    if (!t || !t.ids.length) return d
    const placed = placeAll(d, t.pageId)
    const boxes = boxesOf(placed, t.pageId, t.ids)
    const all = [...boxes.values()]
    const single = all.length === 1
    const minX = single ? 0 : Math.min(...all.map((b) => b.x))
    const maxX = single ? 100 : Math.max(...all.map((b) => b.x + b.w))
    const minY = single ? 0 : Math.min(...all.map((b) => b.y))
    // A lone widget aligns to the canvas as it is without that widget, so the answer does not move as the widget does.
    const maxY = single
      ? freeCanvasHeight({ ...placed, widgets: placed.widgets.filter((w) => w.id !== t.ids[0]) }, t.pageId) - FREE_DEFAULTS.bottomMargin
      : Math.max(...all.map((b) => b.y + b.h))
    const out = new Map<string, Box>()
    for (const [id, b] of boxes) {
      const n = { ...b }
      if (mode === 'left') n.x = minX
      else if (mode === 'right') n.x = maxX - b.w
      else if (mode === 'centerX') n.x = (minX + maxX) / 2 - b.w / 2
      else if (mode === 'top') n.y = minY
      else if (mode === 'bottom') n.y = maxY - b.h
      else n.y = (minY + maxY) / 2 - b.h / 2
      out.set(id, clampBox(n))
    }
    return withBoxes(placed, out)
  }

/**
 * Spreads three or more widgets so the gaps between them are equal; the two outermost stay where they are.
 * Fewer than three widgets: nothing changes.
 */
export const distributeWidgets =
  (ids: readonly string[], axis: 'horizontal' | 'vertical'): DesignOp =>
  (d) => {
    const t = freeTargets(d, ids)
    if (!t || t.ids.length < 3) return d
    const placed = placeAll(d, t.pageId)
    const boxes = boxesOf(placed, t.pageId, t.ids)
    const horizontal = axis === 'horizontal'
    const start = (b: Box) => (horizontal ? b.x : b.y)
    const size = (b: Box) => (horizontal ? b.w : b.h)
    const sorted = [...boxes].sort(([ia, a], [ib, b]) => start(a) - start(b) || (ia < ib ? -1 : 1))
    const first = sorted[0]![1]
    const last = sorted[sorted.length - 1]![1]
    const extent = start(last) + size(last) - start(first)
    const gap = (extent - sorted.reduce((sum, [, b]) => sum + size(b), 0)) / (sorted.length - 1)
    const out = new Map<string, Box>()
    let at = start(first)
    for (const [id, b] of sorted) {
      out.set(id, clampBox(horizontal ? { ...b, x: at } : { ...b, y: at }))
      at += size(b) + gap
    }
    return withBoxes(placed, out)
  }

export type StackMove = 'front' | 'back' | 'forward' | 'backward'

/** Widgets of a page from bottom to top as they are stacked now (layer first, then page order). */
export function stackOrder(d: SiteDesign, pageId: string): SiteWidget[] {
  const list = pageWidgets(d, pageId)
  return list
    .map((w, i) => ({ w, i }))
    .sort((a, b) => (a.w.layout.layer ?? 0) - (b.w.layout.layer ?? 0) || a.i - b.i)
    .map((x) => x.w)
}

/** Layers 0..20 for a stack of n widgets: distinct whenever n <= 21, and the top and bottom one are always alone. */
function layersFor(n: number): number[] {
  if (n <= 21) return Array.from({ length: n }, (_, i) => i)
  return Array.from({ length: n }, (_, i) => (i === 0 ? 0 : i === n - 1 ? 20 : 1 + Math.floor(((i - 1) * 18) / Math.max(1, n - 3))))
}

/**
 * Moves widgets in the stacking order: to the very front/back, or one step forward/backward past
 * the nearest widget that is not part of the selection. The selection keeps its own relative order.
 * Stacking is renumbered to layers 0..20; nothing else about a widget changes.
 */
export const restack =
  (ids: readonly string[], move: StackMove): DesignOp =>
  (d) => {
    const t = freeTargets(d, ids)
    if (!t || !t.ids.length) return d
    const chosen = new Set(t.ids)
    const stack = stackOrder(d, t.pageId)
    let next = [...stack]
    if (move === 'front') next = [...stack.filter((w) => !chosen.has(w.id)), ...stack.filter((w) => chosen.has(w.id))]
    else if (move === 'back') next = [...stack.filter((w) => chosen.has(w.id)), ...stack.filter((w) => !chosen.has(w.id))]
    else if (move === 'forward') {
      for (let i = next.length - 2; i >= 0; i--) {
        if (chosen.has(next[i]!.id) && !chosen.has(next[i + 1]!.id)) [next[i], next[i + 1]] = [next[i + 1]!, next[i]!]
      }
    } else {
      for (let i = 1; i < next.length; i++) {
        if (chosen.has(next[i]!.id) && !chosen.has(next[i - 1]!.id)) [next[i], next[i - 1]] = [next[i - 1]!, next[i]!]
      }
    }
    if (next.every((w, i) => w.id === stack[i]!.id)) return d
    const layers = layersFor(next.length)
    const layerOf = new Map(next.map((w, i) => [w.id, layers[i]!]))
    return {
      ...d,
      widgets: d.widgets.map((w) => {
        const layer = layerOf.get(w.id)
        return layer === undefined || (w.layout.layer ?? 0) === layer ? w : { ...w, layout: { ...w.layout, layer } }
      }),
    }
  }

export const bringToFront = (ids: readonly string[]): DesignOp => restack(ids, 'front')
export const sendToBack = (ids: readonly string[]): DesignOp => restack(ids, 'back')
export const bringForward = (ids: readonly string[]): DesignOp => restack(ids, 'forward')
export const sendBackward = (ids: readonly string[]): DesignOp => restack(ids, 'backward')

/** Puts the widgets in one named group (they then move together in the editor), or takes them out of any group (null). */
export const setGroup =
  (ids: readonly string[], group: string | null): DesignOp =>
  (d) => ({
    ...d,
    widgets: d.widgets.map((w) => {
      if (!ids.includes(w.id)) return w
      const { group: _old, ...rest } = w.layout
      return { ...w, layout: group ? { ...rest, group: group.slice(0, 30) } : rest }
    }),
  })
