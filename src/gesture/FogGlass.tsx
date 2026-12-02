import { useEffect, useRef, useState } from 'preact/hooks'
import '../styles/gesture.css'
import type { Action } from '../perception/router.ts'
import { FOG_FILTER, OneEuroFilter2D } from '../perception/oneEuro.ts'
import { CameraControl } from '../editor/ui/CameraControl.tsx'
import type { Ctx } from '../editor/ui/common.tsx'
import { useLang } from '../editor/i18n.ts'
import { tg } from '../editor/i18nGesture.ts'
import { saveCreation, type SavedCreation } from './creations.ts'
import { Droplets, FogField, REGROW_DEFAULT, REGROW_SECONDS, StrokeSmoother, type Pt, type Regrow } from './fog.ts'
import { FogScene } from './fogRender.ts'
import { SavedNote } from './SavedNote.tsx'
import { prefersReducedMotion } from './sound.ts'

/**
 * The foggy window. A full-screen pane of condensation over the night view. Wipe it with a finger, a pen or the mouse (that is
 * the main way, and needs nothing else); with the camera on, a pinch is the pen. What you write fogs over again, slowly.
 * "Photograph" keeps the glass as it is, privately, in the album.
 */
export function FogGlass(props: { ctx: Ctx; onClose: () => void; /** A picture of the view to put behind the glass, if the room can give one. */ backdrop?: () => string | null }) {
  useLang()
  const zh = props.ctx.project.site.lang === 'zh'
  const canvas = useRef<HTMLCanvasElement>(null)
  const state = useRef<{ field: FogField; scene: FogScene; drops: Droplets | null; regrow: Regrow } | null>(null)
  const [regrow, setRegrow] = useState<Regrow>(REGROW_DEFAULT)
  const [hands, setHands] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<SavedCreation | null>(null)
  const [failed, setFailed] = useState(false)
  const propsRef = useRef(props)
  propsRef.current = props
  // The pen: one smoother and one "is it down" flag shared by the pointer, the keyboard and the hand.
  const pen = useRef<{ smoother: StrokeSmoother; last: Pt | null; down: boolean; rad: number } | null>(null)
  const cursor = useRef<{ x: number; y: number; down: boolean } | null>(null)
  // The camera pen is noisy at ~20 fps; One Euro keeps the wet line still when the hand pauses.
  const handFilter = useRef<OneEuroFilter2D | null>(null)
  const handAt = useRef(0)

  useEffect(() => { if (state.current) state.current.regrow = regrow }, [regrow])

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const reduced = prefersReducedMotion()
    const scene = new FogScene(el)
    let field = FogField.forSize(el.clientWidth || 1000, el.clientHeight || 600, 200)
    const drops = reduced ? null : new Droplets()
    const st = { field, scene, drops, regrow }
    state.current = st
    const fit = () => {
      const cw = el.clientWidth, ch = el.clientHeight
      if (!cw || !ch) return
      const k = Math.min(window.devicePixelRatio || 1, 1.5, 1280 / cw)
      const w = Math.round(cw * k), h = Math.round(ch * k)
      // The grid follows the shape of the screen; what was written is kept only while the shape is the same.
      const next = FogField.forSize(cw, ch, 200)
      if (next.w !== field.w || next.h !== field.h) { field = next; st.field = next }
      scene.resize(w, h)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    let raf = 0, prev = performance.now(), lastDraw = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const real = Math.min(2, (now - prev) / 1000)
      prev = now
      // The fog follows the clock even when frames are slow; the drops take smaller steps so they do not jump.
      st.field.update(real, REGROW_SECONDS[st.regrow])
      for (let left = real; left > 0; left -= 0.1) st.drops?.update(Math.min(0.1, left), st.field)
      // Wiping is drawn while the pen is down; the slow fog and the drops need only a few frames a second.
      const busyNow = !!pen.current?.down
      const frameGap = busyNow ? 32 : 90
      if (busyNow ? now - lastDraw >= frameGap : now - lastDraw > frameGap) { if (scene.render(st.field, st.drops, cursor.current)) lastDraw = now }
    }
    raf = requestAnimationFrame(loop)
    // A real picture of the room, once the view has settled; until then (or without one) the drawn night is behind the glass.
    let img: HTMLImageElement | null = null
    const timer = window.setTimeout(() => {
      const url = propsRef.current.backdrop?.()
      if (!url) return
      img = new Image()
      img.onload = () => scene.setBackdrop(img)
      img.src = url
    }, 1100)
    const w = window as unknown as { __liFog?: unknown }
    const env = (import.meta as unknown as { env?: { DEV?: boolean; MODE?: string } }).env
    if (env?.DEV || env?.MODE === 'e2e') w.__liFog = { state: () => st, hasBackdrop: () => !!img?.naturalWidth }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.clearTimeout(timer); state.current = null; delete w.__liFog }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') props.onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [props.onClose])

  /** Brush radius in grid cells: finger-sized on any screen. */
  const radius = (pressure = 0.5, pen_ = false) => {
    const s = state.current!, el = canvas.current!
    // A finger leaves a slim line, not a mop. The old radius (36 px at 720p) turned every letter into a soft blob;
    // thin enough to read as handwriting, wide enough to still clear the glass.
    const px = Math.min(18, Math.max(9, Math.min(el.clientWidth, el.clientHeight) * 0.018))
    return ((px * s.field.w) / el.clientWidth) * (pen_ && pressure > 0 ? 0.7 + 0.6 * pressure : 1)
  }
  const cell = (cx: number, cy: number): Pt => {
    const r = canvas.current!.getBoundingClientRect(), f = state.current!.field
    return { x: ((cx - r.left) / r.width) * f.w, y: ((cy - r.top) / r.height) * f.h }
  }
  const wipeTo = (pts: Pt[]) => {
    const p = pen.current, s = state.current
    if (!p || !s) return
    for (const q of pts) { s.field.line(p.last ?? q, q, p.rad); p.last = q }
  }
  const down = (at: Pt, rad: number) => {
    const s = state.current
    if (!s) return
    const smoother = new StrokeSmoother(Math.max(0.6, rad * 0.25))
    pen.current = { smoother, last: null, down: true, rad }
    wipeTo(smoother.begin(at))
    cursor.current = null
  }
  const move = (at: Pt) => { const p = pen.current; if (p?.down) wipeTo(p.smoother.add(at)) }
  const up = () => {
    const p = pen.current
    if (p?.down) { wipeTo(p.smoother.end()); p.down = false }
  }

  // --- the keyboard: arrows move a ring over the glass, Space wipes while held.
  const keyPos = useRef<Pt>({ x: 100, y: 56 })
  const onKeyDown = (e: KeyboardEvent) => {
    const s = state.current
    if (!s) return
    const step = (e.shiftKey ? 8 : 3)
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (d[e.key]) {
      e.preventDefault()
      const k = keyPos.current
      k.x = Math.min(s.field.w - 1, Math.max(0, k.x + d[e.key]![0])); k.y = Math.min(s.field.h - 1, Math.max(0, k.y + d[e.key]![1]))
      if (pen.current?.down) move({ ...k }); else cursor.current = { ...k, down: false }
      s.field.version++
    } else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault()
      down({ ...keyPos.current }, radius())
      cursor.current = { ...keyPos.current, down: true }
    }
  }
  const onKeyUp = (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { up(); const s = state.current; if (s) { cursor.current = { ...keyPos.current, down: false }; s.field.version++ } } }

  /** Filter the camera pen in normalised glass coordinates; a new stroke snaps instead of dragging the old point. */
  const smoothHand = (x: number, y: number, snap = false) => {
    const t = performance.now() / 1000
    if (!handFilter.current || t - handAt.current > 0.35) {
      handFilter.current = new OneEuroFilter2D(FOG_FILTER)
      handAt.current = t
      return handFilter.current.snap(x, y, t)
    }
    handAt.current = t
    return snap ? handFilter.current.snap(x, y, t) : handFilter.current.filter(x, y, t)
  }

  // --- the hand: a pinch is the pen, in the same place on the glass the fingertip is on the picture.
  const onHand = (a: Action) => {
    const s = state.current
    if (!s || (a.kind !== 'draw' && a.kind !== 'cursor')) return
    const gain = 1.25
    // Filter in camera coordinates first: the gain would otherwise make the same hand movement look faster.
    const p = smoothHand(a.x, a.y, a.kind === 'draw' && a.op === 'begin')
    const rawX = Math.min(1, Math.max(0, 0.5 + (p.x - 0.5) * gain))
    const rawY = Math.min(1, Math.max(0, 0.5 + (p.y - 0.5) * gain))
    const at = { x: rawX * s.field.w, y: rawY * s.field.h }
    keyPos.current = { ...at }
    if (a.kind === 'cursor') {
      cursor.current = { ...at, down: false }
      s.field.version++
      return
    }
    if (a.op === 'begin') {
      down(at, radius()); cursor.current = { ...at, down: true }
    } else if (a.op === 'point') {
      if (!pen.current?.down) down(at, radius()); else move(at)
      cursor.current = { ...at, down: true }
    } else {
      up()
      cursor.current = { ...at, down: false }
      handFilter.current = null
    }
    s.field.version++
  }

  /**
   * The writing on its own, without the glass. A photo of the fog keeps the room behind it, which is a picture of a
   * place; this keeps the stroke — the warm line your finger cleared — so it can hang on a wall and go on the site as
   * the thing you actually made.
   */
  const inkBlob = (field: FogField, scale = 5): Promise<Blob | null> => {
    const out = document.createElement('canvas')
    out.width = Math.max(1, field.w * scale)
    out.height = Math.max(1, field.h * scale)
    const g = out.getContext('2d')
    if (!g) return Promise.resolve(null)
    const img = g.createImageData(out.width, out.height)
    for (let y = 0; y < field.h; y++) {
      for (let x = 0; x < field.w; x++) {
        const c = field.clarity[y * field.w + x]!
        const a = Math.max(0, Math.min(1, (c - 0.2) / 0.62))
        if (a <= 0.03) continue
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const i = (((y * scale + sy) * out.width) + (x * scale + sx)) * 4
            img.data[i] = 230; img.data[i + 1] = 162; img.data[i + 2] = 96; img.data[i + 3] = Math.round(a * 255)
          }
        }
      }
    }
    g.putImageData(img, 0, 0)
    return new Promise((r) => out.toBlob((b) => r(b), 'image/png'))
  }

  const keepWriting = async () => {
    const s = state.current
    if (!s) return
    // Nothing written, nothing kept: an empty pane is not a drawing, and a blank frame on the wall is worse than none.
    let most = 0
    for (let i = 0; i < s.field.clarity.length; i++) if (s.field.clarity[i]! > most) most = s.field.clarity[i]!
    if (most < 0.35) { setFailed(true); return }
    setBusy(true); setFailed(false)
    const blob = await inkBlob(s.field)
    const r = blob ? await saveCreation(props.ctx, { blob, title: zh ? '雾上写的一行' : 'A line written on the fog', tags: ['writing', 'fog'], kind: 'photo' }) : ({ ok: false } as const)
    setBusy(false)
    if (r.ok) setSaved(r); else setFailed(true)
  }

  const photograph = async () => {
    const s = state.current
    if (!s) return
    setBusy(true); setFailed(false)
    const blob = await s.scene.photo(s.field, s.drops, 'image/png')
    const r = blob ? await saveCreation(props.ctx, { blob, title: zh ? '起雾的窗' : 'The foggy window', tags: ['fog'], kind: 'photo' }) : ({ ok: false } as const)
    setBusy(false)
    if (r.ok) setSaved(r); else setFailed(true)
  }

  return (
    <div class="gesture-fog" role="dialog" aria-modal="true" aria-label={tg('fog.title')}>
      <canvas
        ref={canvas}
        class="gesture-fog-canvas"
        data-testid="fog-canvas"
        tabIndex={0}
        role="application"
        aria-label={`${tg('fog.canvas')} ${tg('fog.keys')}`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus(); down(cell(e.clientX, e.clientY), radius(e.pressure, e.pointerType === 'pen')) }}
        onPointerMove={(e) => { if (pen.current?.down) for (const ev of (e as unknown as { getCoalescedEvents?: () => PointerEvent[] }).getCoalescedEvents?.() ?? [e]) move(cell(ev.clientX, ev.clientY)) }}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={onKeyDown as never}
        onKeyUp={onKeyUp as never}
        onBlur={() => { up(); cursor.current = null }}
      />
      <header class="gesture-fog-bar">
        <h2>{tg('fog.title')}</h2>
        <button type="button" class="chip" onClick={props.onClose} aria-label={zh ? '关闭' : 'Close'}>×</button>
      </header>
      <div class="gesture-fog-tools" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" class="chip" data-testid="fog-clear" onClick={() => { state.current?.field.refog(); setSaved(null) }}>{tg('fog.clear')}</button>
        <button type="button" class="chip" data-testid="fog-photo" disabled={busy} onClick={() => void photograph()}>{tg('fog.photo')}</button>
        <button type="button" class="chip" data-testid="fog-keep" disabled={busy} onClick={() => void keepWriting()}>{zh ? '留住这行字' : 'Keep the writing'}</button>
        <label class="gesture-regrow">{tg('fog.regrow')}
          <select value={regrow} onChange={(e) => setRegrow(e.currentTarget.value as Regrow)} data-testid="fog-regrow">
            <option value="slow">{tg('fog.regrow.slow')} · 90 s</option>
            <option value="mid">{tg('fog.regrow.mid')} · 60 s</option>
            <option value="fast">{tg('fog.regrow.fast')} · 30 s</option>
          </select>
        </label>
        <button type="button" class="chip" aria-pressed={hands} onClick={() => setHands(!hands)}>{tg('fog.hands')}</button>
      </div>
      {hands && (
        <div class="gesture-fog-cam night-cam" onPointerDown={(e) => e.stopPropagation()}>
          <CameraControl mode="draw" hint="Fog" onAction={onHand} />
          <p class="muted small">{tg('fog.handsHint')}</p>
        </div>
      )}
      <p class="gesture-fog-hint">{tg('fog.hint')}</p>
      {failed && <p class="gesture-fog-fail" role="alert">{tg('fog.fail')}</p>}
      {saved?.ok && <div class="gesture-fog-saved"><SavedNote url={saved.url} keptKey="fog.kept" altKey="fog.alt" /></div>}
    </div>
  )
}
