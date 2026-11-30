import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { freeZIndex, pageWidgets, type SiteWidget } from '../../../core/design.ts'
import * as D from '../../../core/designOps.ts'
import { renderPreviewPage } from '../../../core/siteFiles.ts'
import { SITE_WIDTHS } from '../../../core/siteCss.ts'
import { MIME_EXT, type Project } from '../../../core/schema.ts'
import { ts } from '../../i18nSite.ts'
import { blobUrl } from '../common.tsx'
import {
  angleAround,
  centerOf,
  magnetAngle,
  resizeRotated,
  snapAngle,
  snapEdges,
  snapMove,
  toDesignBox,
  unionRect,
  wrapAngle,
  type Guide,
  type Handle,
  type Rect,
} from './geometry.ts'
import '../../../styles/atelier-free.css'

/** Maps site-relative file paths (assets/…, audio/…, button.png) to in-memory blob URLs. */
function urlResolver(p: Project) {
  const assets = new Map(p.assets.map((a) => [`assets/${a.id}.${MIME_EXT[a.mime]}`, a]))
  const recs = new Map(p.recordings.map((r) => [r.id, r]))
  return (path: string) => {
    const a = assets.get(path)
    if (a) return blobUrl(a.data, a.mime)
    const rec = /^audio\/([a-z0-9_-]+)\./.exec(path)
    if (rec) {
      const r = recs.get(rec[1]!)
      if (r) return blobUrl(r.data, r.mime)
    }
    const btn = /^button\.(png|gif|jpg|webp)$/.test(path) && p.web.draft.buttonAssetId
    if (btn) {
      const asset = p.assets.find((x) => x.id === btn)
      if (asset) return blobUrl(asset.data, asset.mime)
    }
    return 'about:blank'
  }
}

/** The preview is read-only: the editor draws its own handles over it, and clicks never reach the page inside. */
const EDITOR_CSS = `html{overflow:hidden}a,button,input,textarea,audio,iframe{pointer-events:none}.welcome-banner span{animation:none;padding-left:0}`

type Box = { rect: Rect; angle: number; z: number }
type Live = { rects: Map<string, Rect>; angles: Map<string, number>; guides: Guide[]; chip?: string }

/** Everything the editor needs to know about one component as drawn in the preview. */
type Measured = { id: string; rect: Rect; angle: number; z: number }

/** Inline styles: numbers become px (except z-index). */
const css = (o: Record<string, string | number>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' && k !== 'zIndex' ? `${Math.round(v * 100) / 100}px` : v])) as never

const TAP = 4 // px of pointer travel (screen) that turns a tap into a drag
const SNAP_PX = 6 // snapping distance (screen px)

export type PreviewApi = {
  canvasWidth: number
  /** The components of the page as laid out right now (canvas pixels), for turning a grid page into a canvas. Empty in the phone view. */
  gridBoxes: () => D.MeasuredGrid | undefined
}

/**
 * The live preview: the real page renderer (same as publish and export) inlined into a sandboxed iframe
 * without scripts. The iframe is drawn at a fixed, desktop-like width and scaled to fit, so a free canvas
 * looks (and is edited) exactly as it will for desktop visitors, even on a phone-sized editor.
 * An overlay above it carries selection, move, resize, rotate, snapping guides and multi-select; it
 * works for mouse, pen and touch. Each gesture ends in exactly one `onOp`, so undo is one step per gesture.
 */
export function PreviewFrame(props: {
  project: Project
  pageId: string
  /** Selected component ids; the last one is the primary (the one the inspector shows). */
  selection: string[]
  labels: Record<string, string>
  device: 'desktop' | 'phone'
  title: string
  /** Tapping a component adds it to / removes it from the selection (touch-friendly multi-select). */
  several: boolean
  snap: boolean
  rotateSnap: boolean
  apiRef: { current: PreviewApi }
  onSelect: (ids: string[], fromCanvas: boolean) => void
  onOp: (op: D.DesignOp, key?: string) => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(1)
  const [frameH, setFrameH] = useState(720)
  const [measured, setMeasured] = useState<Measured[]>([])
  const [canvas, setCanvas] = useState({ x: 0, y: 0, w: 980, h: 640 })
  const [live, setLive] = useState<Live | null>(null)
  const liveRef = useRef<Live | null>(null)
  liveRef.current = live
  const drag = useRef<Gesture | null>(null)
  const clearTimer = useRef<number | undefined>(undefined)
  const observer = useRef<ResizeObserver | null>(null)

  const d = props.project.web.draft
  const page = d.pages.find((p) => p.id === props.pageId) ?? d.pages[0]!
  const free = page.free === true
  const phone = props.device === 'phone'
  const editable = !phone
  const frameW = phone ? 390 : Math.max(1024, SITE_WIDTHS[d.tokens.width] + 32)
  const html = useMemo(() => renderPreviewPage(props.project, props.pageId, urlResolver(props.project)), [props.project, props.pageId])

  const selection = props.selection
  const selected = useRef(selection)
  selected.current = selection
  const draftRef = useRef(d)
  draftRef.current = d
  const prop = useRef(props)
  prop.current = props
  const geo = useRef({ k, canvas, measured, free, editable, page })
  geo.current = { k, canvas, measured, free, editable, page }

  // ---- scale to fit the stage
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const fit = () => {
      const cs = getComputedStyle(el)
      const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      setK(Math.max(0.2, Math.min(1, avail / frameW)))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [frameW])

  // ---- measure the page inside the iframe
  const measure = () => {
    const doc = frame.current?.contentDocument
    if (!doc?.body) return
    const main = doc.querySelector<HTMLElement>('main[data-page]')
    const docPos = (el: HTMLElement) => {
      let x = 0
      let y = 0
      for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) {
        x += n.offsetLeft
        y += n.offsetTop
      }
      return { x, y }
    }
    const widgets = pageWidgets(draftRef.current, props.pageId)
    const byId = new Map(widgets.map((w, i) => [w.id, { w, i }]))
    const isFree = draftRef.current.pages.find((p) => p.id === props.pageId)?.free === true
    const out: Measured[] = []
    for (const el of doc.querySelectorAll<HTMLElement>('[data-w]')) {
      const info = byId.get(el.getAttribute('data-w') ?? '')
      if (!info || el.offsetWidth === 0 || el.offsetHeight === 0) continue
      const p = docPos(el)
      const l = info.w.layout
      const angle = (isFree ? (l.angle ?? 0) : 0) + info.w.style.tilt * 0.8
      const z = isFree ? freeZIndex(Math.min(20, Math.max(0, l.layer ?? 0)), info.i) : info.i
      out.push({ id: info.w.id, rect: { x: p.x, y: p.y, w: el.offsetWidth, h: el.offsetHeight }, angle, z })
    }
    setMeasured(out)
    const mp = main ? docPos(main) : { x: 0, y: 0 }
    const c = { x: mp.x, y: mp.y, w: main?.offsetWidth ?? frameW, h: main?.offsetHeight ?? 640 }
    setCanvas(c)
    prop.current.apiRef.current.canvasWidth = c.w
    prop.current.apiRef.current.gridBoxes = () => {
      if (prop.current.device !== 'desktop') return undefined
      const boxes: D.MeasuredGrid['boxes'] = {}
      for (const m of out) boxes[m.id] = { x: m.rect.x - c.x, y: m.rect.y - c.y, w: m.rect.w, h: m.rect.h }
      return { canvasWidth: c.w, boxes }
    }
    setFrameH(Math.max(560, doc.documentElement.scrollHeight))
  }

  useEffect(() => {
    const el = frame.current
    if (!el) return
    const onLoad = () => {
      const doc = el.contentDocument
      if (!doc) return
      const style = doc.createElement('style')
      style.textContent = EDITOR_CSS
      doc.head.append(style)
      observer.current?.disconnect()
      const Ro = (doc.defaultView as (Window & { ResizeObserver?: typeof ResizeObserver }) | null)?.ResizeObserver ?? ResizeObserver
      observer.current = new Ro(measure)
      observer.current.observe(doc.body)
      // Pictures and fonts that arrive late change the sizes.
      doc.addEventListener('load', measure, true)
      measure()
      window.clearTimeout(clearTimer.current)
      if (liveRef.current && !drag.current) setLive(null)
    }
    el.addEventListener('load', onLoad, { once: true })
    el.srcdoc = html
    return () => el.removeEventListener('load', onLoad)
  }, [html, frameW])

  useEffect(() => () => observer.current?.disconnect(), [])

  // ---- bring a selection made elsewhere (the outline list) into view
  const lastFromCanvas = useRef(false)
  const primary = selection[selection.length - 1] ?? null
  useEffect(() => {
    if (!primary || lastFromCanvas.current) {
      lastFromCanvas.current = false
      return
    }
    const m = measured.find((x) => x.id === primary)
    const el = stage.current
    if (!m || !el) return
    const top = m.rect.y * k
    const bottom = (m.rect.y + m.rect.h) * k
    if (top < el.scrollTop || bottom > el.scrollTop + el.clientHeight) {
      const quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollTo({ top: Math.max(0, top - 60), behavior: quiet ? 'auto' : 'smooth' })
    }
  }, [primary])

  // ---- live painting of the page inside the iframe while a gesture is running
  const paint = (id: string, r: Rect | undefined, angle: number | undefined) => {
    const el = frame.current?.contentDocument?.querySelector<HTMLElement>(`[data-w="${CSS.escape(id)}"]`)
    if (!el) return
    if (!r) {
      for (const p of ['left', 'top', 'width', 'height', 'transform', 'translate']) el.style.removeProperty(p)
      return
    }
    const c = geo.current.canvas
    if (geo.current.free) {
      el.style.left = `${r.x - c.x}px`
      el.style.top = `${r.y - c.y}px`
      el.style.width = `${r.w}px`
      el.style.height = `${r.h}px`
      if (angle !== undefined) el.style.transform = `rotate(${angle}deg)`
    } else {
      const m = geo.current.measured.find((x) => x.id === id)
      if (m) el.style.translate = `${r.x - m.rect.x}px ${r.y - m.rect.y}px`
    }
  }

  const clearPaint = (ids: Iterable<string>) => {
    for (const id of ids) paint(id, undefined, undefined)
  }

  // ---- pointer gestures
  type Gesture =
    | { kind: 'move'; pointer: number; startClient: { x: number; y: number }; ids: string[]; start: Map<string, Rect>; moved: boolean; tapId: string | null; type: string }
    | { kind: 'resize'; pointer: number; startClient: { x: number; y: number }; id: string; handle: Handle; start: Rect; angle: number; moved: boolean }
    | { kind: 'rotate'; pointer: number; startClient: { x: number; y: number }; id: string; center: { x: number; y: number }; a0: number; base: number; tilt: number; moved: boolean; t0: number; held: boolean; start: Rect }
    | { kind: 'tap'; pointer: number; startClient: { x: number; y: number }; id: string | null; toggle: boolean; moved: boolean }

  /** Pointer position in frame (document) pixels. */
  const toDoc = (e: { clientX: number; clientY: number }) => {
    const r = overlay.current!.getBoundingClientRect()
    const s = geo.current.k
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }
  }

  const rectOf = (id: string) => geo.current.measured.find((m) => m.id === id)?.rect
  const toCanvas = (r: Rect): Rect => ({ ...r, x: r.x - geo.current.canvas.x, y: r.y - geo.current.canvas.y })

  const others = (ids: string[]): Rect[] => geo.current.measured.filter((m) => !ids.includes(m.id)).map((m) => toCanvas(m.rect))

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const target = e.target as HTMLElement
    const handle = target.closest<HTMLElement>('[data-handle]')?.dataset.handle
    const padId = target.closest<HTMLElement>('[data-pad]')?.dataset.pad ?? null
    overlay.current?.focus({ preventScroll: true })
    const g = geo.current
    const startClient = { x: e.clientX, y: e.clientY }
    const touch = e.pointerType === 'touch'
    const sel = selected.current
    const multiKey = e.shiftKey || e.ctrlKey || e.metaKey
    overlay.current?.setPointerCapture(e.pointerId)

    if (handle && g.editable && sel.length === 1) {
      const id = sel[0]!
      const m = g.measured.find((x) => x.id === id)
      if (!m) return
      e.preventDefault()
      if (handle === 'rot') {
        const w = draftRef.current.widgets.find((x) => x.id === id)!
        const c = centerOf(m.rect)
        drag.current = { kind: 'rotate', pointer: e.pointerId, startClient, id, center: c, a0: angleAround(c, toDoc(e)), base: w.layout.angle ?? 0, tilt: w.style.tilt * 0.8, moved: false, t0: performance.now(), held: false, start: m.rect }
      } else {
        drag.current = { kind: 'resize', pointer: e.pointerId, startClient, id, handle: handle as Handle, start: m.rect, angle: m.angle, moved: false }
      }
      return
    }

    if (padId) {
      const inSel = sel.includes(padId)
      if (multiKey || prop.current.several) {
        // Adding / removing is decided when the pointer is released (a drag must not toggle).
        drag.current = { kind: 'tap', pointer: e.pointerId, startClient, id: padId, toggle: true, moved: false }
        return
      }
      if (touch && !inSel) {
        drag.current = { kind: 'tap', pointer: e.pointerId, startClient, id: padId, toggle: false, moved: false }
        return
      }
      let ids = sel
      if (!inSel) {
        ids = [padId]
        lastFromCanvas.current = true
        prop.current.onSelect(ids, true)
      }
      if (!g.editable) return
      const all = D.withGroupMates(draftRef.current, ids)
      const start = new Map<string, Rect>()
      for (const id of all) {
        const r = rectOf(id)
        if (r) start.set(id, r)
      }
      if (!start.size) return
      if (touch) e.preventDefault()
      drag.current = { kind: 'move', pointer: e.pointerId, startClient, ids: all, start, moved: false, tapId: padId, type: e.pointerType }
      return
    }
    drag.current = { kind: 'tap', pointer: e.pointerId, startClient, id: null, toggle: false, moved: false }
  }

  const onPointerMove = (e: PointerEvent) => {
    const gst = drag.current
    if (!gst || gst.pointer !== e.pointerId) return
    const s = geo.current.k
    const sx = e.clientX - gst.startClient.x
    const sy = e.clientY - gst.startClient.y
    if (!gst.moved && Math.hypot(sx, sy) < TAP) return
    gst.moved = true
    const dx = sx / s
    const dy = sy / s
    const c = geo.current.canvas
    const canSnap = prop.current.snap && !e.altKey

    if (gst.kind === 'move') {
      const union = unionRect([...gst.start.values()].map(toCanvas))!
      let mx = Math.min(Math.max(dx, -union.x), c.w - (union.x + union.w))
      let my = Math.min(Math.max(dy, -union.y), 5000 - (union.y + union.h))
      let guides: Guide[] = []
      if (geo.current.free) {
        if (canSnap) {
          const snapped = snapMove({ ...union, x: union.x + mx, y: union.y + my }, others([...gst.start.keys()]), { w: c.w, h: c.h }, SNAP_PX / s)
          mx = Math.min(Math.max(mx + snapped.dx, -union.x), c.w - (union.x + union.w))
          my = Math.min(Math.max(my + snapped.dy, -union.y), 5000 - (union.y + union.h))
          guides = snapped.guides
        }
      } else {
        mx = Math.round(Math.min(80, Math.max(-80, dx)))
        my = Math.round(Math.min(80, Math.max(-80, dy)))
      }
      const rects = new Map<string, Rect>()
      for (const [id, r] of gst.start) {
        const moved = { ...r, x: r.x + mx, y: r.y + my }
        rects.set(id, moved)
        paint(id, moved, geo.current.measured.find((m) => m.id === id)?.angle)
      }
      setLive({ rects, angles: new Map(), guides: guides.map((gd) => shiftGuide(gd, c)) })
      return
    }

    if (gst.kind === 'resize') {
      const wd = draftRef.current.widgets.find((x) => x.id === gst.id)
      if (!wd) return
      if (!geo.current.free) {
        const cols = geo.current.page.columns
        const col = c.w / cols
        const span = Math.min(cols, Math.max(1, wd.layout.span + Math.round(dx / col)))
        const r = { ...gst.start, w: Math.max(col * span - 14, 40) }
        setLive({ rects: new Map([[gst.id, r]]), angles: new Map(), guides: [], chip: `${span}/${cols}` })
        return
      }
      const start = toCanvas(gst.start)
      let r = resizeRotated(start, gst.angle, gst.handle, { x: dx, y: dy }, { minW: c.w * 0.08, minH: 60, maxW: c.w, maxH: 1800, aspect: e.shiftKey })
      let guides: Guide[] = []
      if (canSnap && Math.abs(gst.angle) < 0.01) {
        const sn = snapEdges(r, { left: gst.handle.endsWith('w'), right: gst.handle.endsWith('e'), top: gst.handle.startsWith('n'), bottom: gst.handle.startsWith('s') }, others([gst.id]), { w: c.w, h: c.h }, SNAP_PX / s)
        if (sn.rect.w >= c.w * 0.08 && sn.rect.h >= 60) r = sn.rect
        guides = sn.guides
      }
      const docRect = { ...r, x: r.x + c.x, y: r.y + c.y }
      paint(gst.id, docRect, gst.angle)
      setLive({ rects: new Map([[gst.id, docRect]]), angles: new Map(), guides: guides.map((gd) => shiftGuide(gd, c)), chip: `${Math.round((r.w / c.w) * 100)}% × ${Math.round(r.h)}px` })
      return
    }

    if (gst.kind === 'rotate') {
      if (!gst.held && performance.now() - gst.t0 >= 350 && e.pointerType === 'touch') gst.held = true
      const a = angleAround(gst.center, toDoc(e))
      let model = wrapAngle(gst.base + (a - gst.a0))
      const step = e.shiftKey || prop.current.rotateSnap || gst.held
      model = step ? snapAngle(model, 15) : magnetAngle(model, 3)
      const shown = model + gst.tilt
      paint(gst.id, { ...gst.start, x: gst.start.x, y: gst.start.y }, shown)
      setLive({ rects: new Map([[gst.id, gst.start]]), angles: new Map([[gst.id, shown]]), guides: [], chip: `${Math.round(model)}°` })
      return
    }
  }

  const finish = (e: PointerEvent, cancelled: boolean) => {
    const gst = drag.current
    if (!gst || gst.pointer !== e.pointerId) return
    drag.current = null
    overlay.current?.releasePointerCapture?.(e.pointerId)
    const lv = liveRef.current
    const c = geo.current.canvas
    const ids = gst.kind === 'move' ? [...gst.start.keys()] : gst.kind === 'tap' ? [] : [gst.id]
    if (cancelled) {
      clearPaint(ids)
      setLive(null)
      return
    }

    if (gst.kind === 'tap') {
      if (gst.moved) return
      lastFromCanvas.current = true
      const sel = selected.current
      if (gst.id === null) prop.current.onSelect([], true)
      else if (gst.toggle) prop.current.onSelect(sel.includes(gst.id) ? sel.filter((x) => x !== gst.id) : [...sel, gst.id], true)
      else prop.current.onSelect([gst.id], true)
      return
    }

    if (!gst.moved || !lv) {
      clearPaint(ids)
      setLive(null)
      return
    }

    const commit = (op: D.DesignOp, key?: string) => {
      prop.current.onOp(op, key)
      // Keep showing the result until the reloaded preview has been measured.
      window.clearTimeout(clearTimer.current)
      clearTimer.current = window.setTimeout(() => setLive(null), 400)
    }

    if (gst.kind === 'move') {
      const first = [...gst.start.entries()][0]!
      const now = lv.rects.get(first[0])!
      const ddx = now.x - first[1].x
      const ddy = now.y - first[1].y
      if (geo.current.free) commit(D.moveWidgetsBy([...gst.start.keys()], (ddx / c.w) * 100, ddy))
      else {
        const w = draftRef.current.widgets.find((x) => x.id === gst.tapId)
        const lim = (n: number) => Math.max(-80, Math.min(80, Math.round(n)))
        if (w) commit(D.setWidgetLayout(w.id, { offsetX: lim((w.layout.offsetX ?? 0) + ddx), offsetY: lim((w.layout.offsetY ?? 0) + ddy) }))
      }
      return
    }
    if (gst.kind === 'resize') {
      const r = lv.rects.get(gst.id)!
      if (geo.current.free) {
        const b = toDesignBox({ ...r, x: r.x - c.x, y: r.y - c.y }, c.w)
        commit(D.setCanvasBox(gst.id, b))
      } else {
        const w = draftRef.current.widgets.find((x) => x.id === gst.id)
        const cols = geo.current.page.columns
        if (w) commit(D.setWidgetLayout(w.id, { span: Math.min(cols, Math.max(1, w.layout.span + Math.round((e.clientX - gst.startClient.x) / geo.current.k / (c.w / cols)))) }))
      }
      return
    }
    if (gst.kind === 'rotate') {
      const shown = lv.angles.get(gst.id) ?? 0
      commit(D.setCanvasBox(gst.id, { angle: wrapAngle(shown - gst.tilt) }))
    }
  }

  const shiftGuide = (g: Guide, c: { x: number; y: number }): Guide => (g.axis === 'x' ? { ...g, at: g.at + c.x, from: g.from + c.y, to: g.to + c.y } : { ...g, at: g.at + c.y, from: g.from + c.x, to: g.to + c.x })

  // ---- what to draw
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
  const minHit = (coarse ? 44 : 20) / k
  const boxes: (Box & { id: string; hit: Rect })[] = measured.map((m) => {
    const r = live?.rects.get(m.id) ?? m.rect
    const angle = live?.angles.get(m.id) ?? m.angle
    // Small components get a bigger touch target, around the same centre.
    const hw = Math.max(r.w, minHit)
    const hh = Math.max(r.h, minHit)
    return { id: m.id, rect: r, angle, z: m.z, hit: { x: r.x - (hw - r.w) / 2, y: r.y - (hh - r.h) / 2, w: hw, h: hh } }
  })
  const selBoxes = boxes.filter((b) => selection.includes(b.id))
  const single = selection.length === 1 ? selBoxes[0] : undefined
  const union = !single && selBoxes.length > 1 ? unionRect(selBoxes.map((b) => b.rect)) : undefined
  const showHandles = editable && single !== undefined
  const maxZ = Math.max(1, ...boxes.map((b) => b.z)) + 1

  const hs = single ? { x: single.rect.x, y: single.rect.y, w: single.rect.w, h: single.rect.h } : undefined

  const px = (n: number) => `${Math.round(n * 100) / 100}px`
  const style = { width: px(frameW * k), height: px(frameH * k) }
  const scaled = { width: px(frameW), height: px(frameH), transform: `scale(${k})`, '--k': k } as never

  return (
    <div class={`at-stage af-stage at-${props.device}${phone ? ' af-phone' : ''}`} ref={stage}>
      {editable && k < 0.99 && <p class="af-zoom muted small" aria-hidden="true">{ts('fs.zoom', { n: Math.round(k * 100) })}</p>}
      <div class="af-wrap" style={style}>
        <div class="af-scaled" style={scaled}>
          <iframe ref={frame} class="af-frame" title={props.title} sandbox="allow-same-origin" tabIndex={-1} style={css({width: px(frameW), height: px(frameH)})} />
          <div
            ref={overlay}
            class={`af-overlay${editable ? '' : ' is-readonly'}${props.several ? ' is-several' : ''}`}
            tabIndex={0}
            role="application"
            aria-label={ts('fs.canvas')}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={(e) => finish(e, false)}
            onPointerCancel={(e) => finish(e, true)}
          >
            {boxes.map((b) => (
              <div
                key={b.id}
                data-pad={b.id}
                role="button"
                aria-label={props.labels[b.id] ?? b.id}
                aria-pressed={selection.includes(b.id)}
                class={`af-pad${selection.includes(b.id) ? ' on' : ''}${b.id === primary ? ' primary' : ''}`}
                style={css({ left: b.hit.x, top: b.hit.y, width: b.hit.w, height: b.hit.h, transform: `rotate(${b.angle}deg)`, zIndex: b.z })}
              >
                <i class="af-ring" style={css({left: (b.rect.x - b.hit.x), top: (b.rect.y - b.hit.y), width: b.rect.w, height: b.rect.h})} />
              </div>
            ))}
            {live?.guides.map((g, i) => (
              <i key={i} class={`af-guide af-guide-${g.axis}`} style={css(g.axis === 'x' ? { left: g.at, top: g.from, height: g.to - g.from } : { top: g.at, left: g.from, width: g.to - g.from })} />
            ))}
            {union && <i class="af-union" style={css({left: union.x, top: union.y, width: union.w, height: union.h, zIndex: maxZ})} />}
            {showHandles && hs && single && (
              <div class="af-sel" style={css({ left: hs.x, top: hs.y, width: hs.w, height: hs.h, transform: `rotate(${single.angle}deg)`, zIndex: maxZ + 1 })}>
                {(['nw', 'ne', 'se', 'sw'] as const).map((h) => (
                  <b key={h} data-handle={h} class={`af-handle af-h-${h}`} aria-label={ts('fs.resize')} title={ts('fs.resize')}><i /></b>
                ))}
                {free && (
                  <>
                    <i class="af-stem" />
                    <b data-handle="rot" class="af-handle af-h-rot" aria-label={ts('fs.rotate')} title={ts('fs.rotate')}><i /></b>
                  </>
                )}
              </div>
            )}
            {single && props.labels[single.id] && !live && <span class="af-label" style={css({left: single.rect.x, top: single.rect.y, zIndex: maxZ + 2})}>{props.labels[single.id]}</span>}
            {live?.chip && single && <span class="af-chip" style={css({left: centerOf(single.rect).x, top: single.rect.y + single.rect.h + 8, zIndex: maxZ + 3})}>{live.chip}</span>}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Exposed so the editor can unit-check what it passes in. */
export type { SiteWidget }
