import { useEffect, useRef, useState } from 'preact/hooks'
import { GUIDE_DAYS, guide, type GuideStep } from '../guide.ts'
import { useLang } from '../i18n.ts'

/** Ask the app to change place — the same thing the menu's "Step outside" does. */
function askGo(place: 'yard' | 'home' | 'map') {
  window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place } }))
}

/** Anything the guide can send the player to: a room hotspot, the map button, a dock item. */
function findTarget(sel: string): HTMLElement | null {
  try {
    return document.querySelector<HTMLElement>(sel)
  } catch {
    return null
  }
}

/**
 * Same gesture a person makes: press and release at a point on the room.
 *
 * The events have to land on the canvas, not on the marker: the room registers a pointer on pointerdown and only
 * counts the tap on pointerup if it recognises the same pointer, so a synthetic click on the <button> is seen by
 * nothing. Aiming at the marker's centre and pressing the surface underneath is what a finger actually does.
 */
function poke(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const x = r.left + r.width / 2
  const y = r.top + r.height / 2
  const host = el.closest('.scene') ?? document
  const surface = (host.querySelector('canvas') as HTMLElement | null) ?? el
  const base = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 91, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1 }
  surface.dispatchEvent(new PointerEvent('pointermove', { ...base, buttons: 0 }))
  surface.dispatchEvent(new PointerEvent('pointerdown', base))
  window.setTimeout(() => {
    surface.dispatchEvent(new PointerEvent('pointerup', { ...base, buttons: 0 }))
    surface.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y }))
    // The marker is a real button and the room answers a tap in its own way; if the surface did not take it —
    // the marker sat over a wall, or the camera view differed — press the marker itself, which is what a finger on
    // the marker physically does. Nothing here decides the outcome for the player; it only presses where they meant.
    window.setTimeout(() => {
      if (!document.querySelector('.sheet')) el.click()
    }, 160)
  }, 90)
}

/**
 * The quest card. One job at a time, a ring around the thing it means, and an arrow when that thing
 * is off screen — the phone camera crops the room, so the arrow is what keeps people unstuck.
 */
export function Guide() {
  const lang = useLang()
  const [tick, setTick] = useState(0)
  const [open, setOpen] = useState(false)
  const [toast, setToast] = useState<{ zh: string; en: string } | null>(null)
  const ringRef = useRef<HTMLDivElement | null>(null)
  const arrowRef = useRef<HTMLButtonElement | null>(null)
  const lastStamp = useRef(0)

  useEffect(() => guide.subscribe(() => setTick((n) => n + 1)), [])

  const step: GuideStep | null = guide.step()
  const day = guide.day()
  const count = guide.index()
  const total = guide.total()
  const tomorrow = guide.tomorrow()
  const allDone = guide.allDone()

  // The card introduces the job; Boo says it out loud in the room, one line, once per job. A player who ignores the
  // corner of the screen still hears the room speak, and the voice comes from the thing that is doing the talking.
  const lastSaid = useRef<string>('')
  useEffect(() => {
    const line = step ? (lang === 'zh' ? step.sayZh : step.sayEn) : null
    const key = step ? `${day.n}:${step.id}` : ''
    if (!line || key === lastSaid.current) return
    lastSaid.current = key
    // Wait for the room to be on screen: a line said over a loading canvas belongs to nobody.
    const t = window.setTimeout(() => window.dispatchEvent(new CustomEvent('li-guide-say', { detail: { text: line } })), 900)
    return () => window.clearTimeout(t)
  }, [step?.id, day.n, lang])

  // A finished job deserves a beat of its own — keyed on the moment it was ticked off, so a new day starts quiet.
  useEffect(() => {
    const newest = Object.entries(guide.done()).sort((a, b) => b[1] - a[1])[0] as [string, number] | undefined
    if (!newest) return
    if (newest[1] === lastStamp.current) return
    lastStamp.current = newest[1]
    const justDone = GUIDE_DAYS.flatMap((d) => d.steps).find((s) => s.id === newest[0])
    if (!justDone) return
    setToast({ zh: justDone.zh, en: justDone.en })
    const t = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(t)
  }, [tick])

  // Follow the target every frame; the room moves the hotspots, not the DOM order.
  useEffect(() => {
    let raf = 0
    let marked: HTMLElement | null = null
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const ring = ringRef.current
      const arrow = arrowRef.current
      if (!ring || !arrow) return
      const el = step && !step.go ? findTarget(step.target) : null
      // On a phone every marker at once is a swarm of dots over a small room. The card says one thing, so the room
      // shows one marker; the rest of the furniture is still tappable on the object itself.
      if (marked && marked !== el) marked.removeAttribute('data-guide-on')
      if (el) {
        el.setAttribute('data-guide-on', '')
        marked = el
      }
      if (!el) {
        ring.style.opacity = '0'
        arrow.style.opacity = '0'
        return
      }
      const r = el.getBoundingClientRect()
      const vw = window.innerWidth
      const vh = window.innerHeight
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      const margin = 46
      const on = cx > margin && cx < vw - margin && cy > margin + 60 && cy < vh - margin - 70 && r.width > 0
      ring.style.opacity = on ? '1' : '0'
      ring.style.width = `${Math.max(56, Math.min(96, r.width + 26))}px`
      ring.style.height = `${Math.max(56, Math.min(96, r.height + 26))}px`
      ring.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -50%)`
      if (on) {
        arrow.style.opacity = '0'
        return
      }
      // Off screen (or behind the camera): park an arrow on the nearest edge, pointing at it.
      arrow.style.opacity = '1'
      const ax = Math.max(margin, Math.min(vw - margin, cx))
      const ay = Math.max(margin + 52, Math.min(vh - margin - 78, cy))
      const ang = Math.atan2(cy - ay, cx - ax) * (180 / Math.PI)
      arrow.style.transform = `translate3d(${ax}px, ${ay}px, 0) translate(-50%, -50%)`
      const glyph = arrow.firstElementChild as HTMLElement | null
      if (glyph) glyph.style.transform = `rotate(${ang}deg)`
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      marked?.removeAttribute('data-guide-on')
    }
  }, [step?.id, tick])

  const t = (zh: string, en: string) => (lang === 'zh' ? zh : en)

  if (!step) {
    return (
      <div class="guide guide-done" role="status">
        <button type="button" class="guide-x" aria-label={t('收起', 'Put away')} title={t('收起', 'Put away')} onClick={() => guide.dismissToday()}>
          ×
        </button>
        <span class="guide-spark">✦</span>
        <div class="guide-done-txt">
          <b>{allDone ? t('今天的小事都做完了', 'Nothing left on the list today') : t('这一天做完了', 'That is the day done')}</b>
          <span>
            {tomorrow
              ? t(`明天有新的 ${tomorrow.steps.length} 件小事 · ${tomorrow.zh.split('·')[1]?.trim() ?? ''}`, `Tomorrow: ${tomorrow.steps.length} new little jobs`)
              : t('这间屋子从今天起是你的了。想做什么就做什么。', 'The room is yours now. Do whatever you like.')}
          </span>
        </div>
        {tomorrow && (
          <button type="button" class="guide-go" onClick={() => guide.openNextDay()}>
            {t('现在就开始', 'Start now')}
          </button>
        )}
      </div>
    )
  }

  return (
    <>
      <div class="guide" data-guide="card" role="status" aria-live="polite">
        <button type="button" class={`guide-head${open ? ' is-open' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open}>
          <span class="guide-count">
            <i class="guide-day">{t(`第 ${day.n} 天`, `DAY ${day.n}`)}</i> <b>{count + 1}</b>
            <i>/{total}</i>
          </span>
          <span class="guide-now">{t(step.zh, step.en)}</span>
          <span class="guide-caret" aria-hidden="true">
            {open ? '▴' : '▾'}
          </span>
        </button>
        <p class="guide-hint">{t(step.hintZh, step.hintEn)}</p>
        <div class="guide-row">
          <button
            type="button"
            class="guide-go"
            onClick={() => {
              if (step.go) return askGo(step.go)
              const el = findTarget(step.target)
              // The job lives in the room and we are not in it: take the player home instead of doing nothing.
              if (!el && step.where === 'room') return askGo('home')
              if (el) poke(el)
              else setOpen(true)
            }}
          >
            {t('带我去', 'Take me')} <span aria-hidden="true">→</span>
          </button>
          <div class="guide-dots" aria-hidden="true">
            {day.steps.map((s, i) => (
              <i key={s.id} class={guide.done()[s.id] ? 'on' : i === count ? 'now' : ''} />
            ))}
          </div>
        </div>
        {open && (
          <ol class="guide-list">
            {day.steps.map((s, i) => {
              const ok = !!guide.done()[s.id]
              return (
                <li key={s.id} class={ok ? 'is-done' : i === count ? 'is-now' : ''}>
                  <span class="guide-mark">{ok ? '✓' : i === count ? '›' : '·'}</span>
                  <span>{t(s.zh, s.en)}</span>
                  {!ok && i === count && (
                    <button
                      type="button"
                      class="guide-mini"
                      onClick={() => {
                        if (s.go) return askGo(s.go)
                        const el = findTarget(s.target)
                        if (el) poke(el)
                      }}
                    >
                      {t('去', 'go')}
                    </button>
                  )}
                </li>
              )
            })}
          </ol>
        )}
      </div>

      <div class="guide-ring" ref={ringRef} aria-hidden="true">
        <span class="guide-ring-tag">{t('点这里', 'tap here')}</span>
      </div>
      <button
        type="button"
        class="guide-arrow"
        ref={arrowRef}
        aria-label={t(`去找：${step.zh}`, `go to: ${step.en}`)}
        onClick={() => {
          const el = findTarget(step.target)
          if (el) poke(el)
        }}
      >
        <span class="guide-arrow-glyph" aria-hidden="true">
          ➤
        </span>
        <span class="guide-arrow-txt">{t(step.zh, step.en)}</span>
      </button>

      {toast && (
        <div class="guide-toast" role="status">
          <span class="guide-toast-mark">✓</span>
          <b>{t(toast.zh, toast.en)}</b>
          <span class="guide-toast-xp">{t('完成 · +1 ✦', 'done · +1 ✦')}</span>
        </div>
      )}
    </>
  )
}
