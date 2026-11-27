import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { clampFree, FREE_CANVAS, type FreeLayout } from '../../../core/design.ts'
import { renderPreviewPage } from '../../../core/generate.ts'
import { MIME_EXT, type Project } from '../../../core/schema.ts'
import { blobUrl } from '../common.tsx'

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

const EDITOR_CSS = `[data-w]{cursor:pointer;transition:outline-color .12s}
[data-w]:hover{outline:2px dashed rgba(255,106,61,.7);outline-offset:4px}
[data-w].li-sel{outline:3px solid #ff6a3d;outline-offset:4px}
[data-w].li-sel::after{content:attr(data-label);position:absolute;top:-30px;left:-3px;z-index:9;font:700 11px/1 system-ui,sans-serif;background:#ff6a3d;color:#fff;padding:5px 8px;border-radius:6px 6px 6px 0;white-space:nowrap;pointer-events:none}
[data-w].li-sel{position:relative}
[data-w].li-drop{outline:3px solid #2f8f5b;outline-offset:4px}
a,button,input,textarea{pointer-events:none}
audio{pointer-events:auto}`

type Box = { x: number; y: number; w: number; h: number }

/**
 * The live preview: the real page renderer (same as publish/export), inlined into a sandboxed
 * iframe without scripts. Clicking a component selects it in the editor.
 *
 * Layout is dragged from the editor's own handles rather than from inside the frame: the frame
 * reloads whenever the design changes, so an in-frame drag would be interrupted mid-gesture.
 * Sideways changes how many columns the block takes; up or down moves it in the order.
 */
export function PreviewFrame(props: {
  project: Project
  pageId: string
  selected: string | null
  labels: Record<string, string>
  device: 'desktop' | 'phone'
  title: string
  onSelect: (id: string | null) => void
  onWidth: (id: string, span: number) => void
  onFree: (id: string, patch: Partial<FreeLayout>) => void
  free: boolean
  order: string[]
  onMove: (id: string, to: number) => void
}) {
  const ref = useRef<HTMLIFrameElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const scroll = useRef(0)
  const [box, setBox] = useState<Box | null>(null)
  const [drag, setDrag] = useState<'wide' | 'move' | null>(null)
  const [hint, setHint] = useState('')
  const html = useMemo(() => renderPreviewPage(props.project, props.pageId, urlResolver(props.project)), [props.project, props.pageId])
  const onSelect = useRef(props.onSelect)
  onSelect.current = props.onSelect
  const selectedRef = useRef(props.selected)
  selectedRef.current = props.selected
  const labelsRef = useRef(props.labels)
  labelsRef.current = props.labels

  const mark = (scrollTo: boolean) => {
    const doc = ref.current?.contentDocument
    if (!doc) return
    for (const el of doc.querySelectorAll('[data-w]')) {
      const id = el.getAttribute('data-w')!
      el.setAttribute('data-label', labelsRef.current[id] ?? '')
      el.classList.toggle('li-sel', id === selectedRef.current)
      if (scrollTo && id === selectedRef.current) (el as HTMLElement).scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
    measure()
  }

  /** Where the selected block sits on screen (viewport coordinates, so it never drifts on scroll). */
  const measure = () => {
    const frame = ref.current
    const doc = frame?.contentDocument
    const id = selectedRef.current
    if (!frame || !doc || !id) return setBox(null)
    const el = doc.querySelector(`[data-w="${id}"]`) as HTMLElement | null
    if (!el) return setBox(null)
    const fr = frame.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    if (r.width < 4 || r.bottom < 0 || r.top > fr.height) return setBox(null)
    const nx = fr.left + r.left
    const ny = fr.top + r.top
    setBox((cur) =>
      cur && Math.abs(cur.x - nx) < 0.5 && Math.abs(cur.y - ny) < 0.5 && Math.abs(cur.w - r.width) < 0.5 && Math.abs(cur.h - r.height) < 0.5
        ? cur
        : { x: nx, y: ny, w: r.width, h: r.height },
    )
  }

  /** One grid column, in pixels, read from the page itself. */
  const unit = (): { px: number; cols: number } => {
    const doc = ref.current?.contentDocument
    const id = selectedRef.current
    if (!doc || !id) return { px: 0, cols: 0 }
    const el = doc.querySelector(`[data-w="${id}"]`) as HTMLElement | null
    let grid = el?.parentElement ?? null
    const view = ref.current?.contentWindow
    if (!view) return { px: 0, cols: 0 }
    while (grid) {
      if (view.getComputedStyle(grid).display.includes('grid')) break
      grid = grid.parentElement
    }
    if (!grid) return { px: 0, cols: 0 }
    const gs = view.getComputedStyle(grid)
    const cols = (gs.gridTemplateColumns || '').split(/\s+/).filter((v) => /px$/.test(v)).map(parseFloat)
    if (cols.length < 2) return { px: 0, cols: 0 }
    return { px: cols[0]! + (parseFloat(gs.columnGap || '0') || 0), cols: cols.length }
  }

  const spanNow = () => props.project.web.draft.widgets.find((w) => w.id === props.selected)?.layout.span ?? 1
  const freeNow = (): FreeLayout | null => props.project.web.draft.widgets.find((w) => w.id === props.selected)?.layout.free ?? null
  const scale = () => (ref.current?.getBoundingClientRect().width ?? FREE_CANVAS.width) / FREE_CANVAS.width

  const dragFreeMove = (e: PointerEvent) => {
    const id = props.selected
    const start = freeNow()
    if (!id || !start) return
    e.preventDefault()
    setDrag('move')
    const x0 = e.clientX
    const y0 = e.clientY
    const s = scale()
    const at = (ev: PointerEvent) =>
      clampFree({ ...start, x: start.x + (ev.clientX - x0) / s, y: start.y + (ev.clientY - y0) / s })
    const move = (ev: PointerEvent) => {
      const f = at(ev)
      setHint(`${f.x}, ${f.y}`)
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDrag(null)
      setHint('')
      const f = at(ev)
      props.onFree(id, { x: f.x, y: f.y })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const dragFreeResize = (e: PointerEvent) => {
    const id = props.selected
    const start = freeNow()
    if (!id || !start) return
    e.preventDefault()
    setDrag('wide')
    const x0 = e.clientX
    const y0 = e.clientY
    const s = scale()
    const at = (ev: PointerEvent) =>
      clampFree({ ...start, w: start.w + (ev.clientX - x0) / s, h: start.h + (ev.clientY - y0) / s })
    const move = (ev: PointerEvent) => {
      const f = at(ev)
      setHint(`${f.w} × ${f.h}`)
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDrag(null)
      setHint('')
      const f = at(ev)
      props.onFree(id, { w: f.w, h: f.h })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const dragFreeRotate = (e: PointerEvent) => {
    const id = props.selected
    const start = freeNow()
    if (!id || !start || !box) return
    e.preventDefault()
    setDrag('wide')
    const cx = box.x + box.w / 2
    const cy = box.y + box.h / 2
    const a0 = Math.atan2(e.clientY - cy, e.clientX - cx)
    const at = (ev: PointerEvent) =>
      clampFree({ ...start, rot: start.rot + Math.round(((Math.atan2(ev.clientY - cy, ev.clientX - cx) - a0) * 180) / Math.PI) })
    const move = (ev: PointerEvent) => setHint(`${at(ev).rot}°`)
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDrag(null)
      setHint('')
      props.onFree(id, { rot: at(ev).rot })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const dragWide = (e: PointerEvent) => {
    const id = props.selected
    if (!id) return
    e.preventDefault()
    const { px, cols } = unit()
    if (!(px > 0)) return
    const span0 = spanNow()
    const x0 = e.clientX
    setDrag('wide')
    setHint(`${span0}/${cols}`)
    const move = (ev: PointerEvent) => {
      const next = Math.max(1, Math.min(cols, Math.round((span0 * px + (ev.clientX - x0)) / px)))
      setHint(`${next}/${cols}`)
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDrag(null)
      setHint('')
      const next = Math.max(1, Math.min(cols, Math.round((span0 * px + (ev.clientX - x0)) / px)))
      if (next !== span0) props.onWidth(id, next)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const dragMove = (e: PointerEvent) => {
    const id = props.selected
    if (!id) return
    e.preventDefault()
    const frame = ref.current
    const doc = frame?.contentDocument
    if (!frame || !doc) return
    setDrag('move')
    let over: HTMLElement | null = null
    const move = (ev: PointerEvent) => {
      const fr = frame.getBoundingClientRect()
      const under = doc.elementFromPoint(ev.clientX - fr.left, ev.clientY - fr.top)?.closest('[data-w]') as HTMLElement | null
      const ok = under && under.getAttribute('data-w') !== id ? under : null
      if (ok !== over) {
        over?.classList.remove('li-drop')
        over = ok
        over?.classList.add('li-drop')
        setHint(over ? labelsRef.current[over.getAttribute('data-w')!] ?? '' : '')
      }
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDrag(null)
      setHint('')
      const target = over?.getAttribute('data-w')
      over?.classList.remove('li-drop')
      if (!target) return
      const to = props.order.indexOf(target)
      if (to >= 0) props.onMove(id, to)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  useEffect(() => {
    const frame = ref.current
    if (!frame) return
    scroll.current = frame.contentWindow?.scrollY ?? scroll.current
    const onLoad = () => {
      const doc = frame.contentDocument
      if (!doc) return
      const style = doc.createElement('style')
      style.textContent = EDITOR_CSS
      doc.head.append(style)
      frame.contentWindow?.scrollTo(0, scroll.current)
      doc.addEventListener(
        'click',
        (e) => {
          const t = e.target as Element | null
          if (t?.closest('audio')) return
          e.preventDefault()
          const w = t?.closest('[data-w]')
          onSelect.current(w ? w.getAttribute('data-w') : null)
        },
        true,
      )
      frame.contentWindow?.addEventListener('scroll', () => {
        scroll.current = frame.contentWindow?.scrollY ?? 0
        measure()
      }, { passive: true })
      // Clicking a block puts focus inside the frame, where Cmd/Ctrl+Z never reaches the studio.
      // Undo and redo must keep working while you are arranging things, so pass them up.
      doc.addEventListener('keydown', (e) => {
        if (!(e.ctrlKey || e.metaKey)) return
        const k = e.key.toLowerCase()
        if (k !== 'z' && k !== 'y') return
        e.preventDefault()
        const body = document.body ?? document.documentElement
        body.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, bubbles: true }))
      })
      mark(false)
    }
    frame.addEventListener('load', onLoad, { once: true })
    frame.srcdoc = html
    return () => frame.removeEventListener('load', onLoad)
  }, [html])

  useEffect(() => mark(true), [props.selected, props.labels])
  useEffect(() => {
    const onMove = () => measure()
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, true)
    const t = window.setInterval(measure, 700)
    return () => {
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, true)
      window.clearInterval(t)
    }
  }, [])

  return (
    <div class={`at-stage at-${props.device}`} ref={stage}>
      <div class="at-device">
        <iframe ref={ref} class="at-frame" title={props.title} sandbox="allow-same-origin" />
      </div>
      {box && props.selected && (
        <div class={`at-grips${drag ? ' is-dragging' : ''}`} style={{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` }}>
          <button
            type="button"
            class="at-grip at-grip-move"
            title={props.title}
            aria-label={`${props.labels[props.selected] ?? ''} — ${props.free ? 'move on canvas' : 'move'}`}
            onPointerDown={props.free ? dragFreeMove : dragMove}
          >
            <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
              <circle cx="3" cy="3" r="1.1" /><circle cx="9" cy="3" r="1.1" /><circle cx="3" cy="9" r="1.1" /><circle cx="9" cy="9" r="1.1" />
            </svg>
          </button>
          {props.free ? (
            <>
              <button
                type="button"
                class="at-grip at-grip-size"
                aria-label={`${props.labels[props.selected] ?? ''} — resize`}
                onPointerDown={dragFreeResize}
              >
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <path d="M4 4h8v8M4 4l8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                </svg>
              </button>
              <button
                type="button"
                class="at-grip at-grip-rotate"
                aria-label={`${props.labels[props.selected] ?? ''} — rotate`}
                onPointerDown={dragFreeRotate}
              >
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <path d="M13 8a5 5 0 1 1-2-4M13 2v4H9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                </svg>
              </button>
            </>
          ) : (
            <button
              type="button"
              class="at-grip at-grip-wide"
              aria-label={`${props.labels[props.selected] ?? ''} — width`}
              onPointerDown={dragWide}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="M2 8h12M2 8l3-3M2 8l3 3M14 8l-3-3M14 8l-3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
            </button>
          )}
          {hint && <span class="at-grip-hint">{hint}</span>}
        </div>
      )}
    </div>
  )
}
