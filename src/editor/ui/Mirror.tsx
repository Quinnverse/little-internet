import { useEffect, useRef, useState } from 'preact/hooks'
import { choosePerson, lookOf, nextPerson, PERSON_NAME } from '../../core/look.ts'
import { PEOPLE, type PersonChoice } from '../../core/schema.ts'
import type { MirrorStage } from '../../room3d/mirror.ts'
import { useLang } from '../i18n.ts'
import type { Ctx } from './common.tsx'
import { primeSound, sfx } from './sfx.ts'

/**
 * The hall mirror. Full screen, one person facing you in warm light; step through who you look like with the arrows, the
 * dots or the arrow keys, drag to turn them, and "This is me" keeps it. Nothing is saved until you say so, and Esc leaves
 * everything as it was. The choice is private; other people on the plaza only ever see one of two colours.
 */
export function Mirror(props: { ctx: Ctx; onClose: () => void }) {
  const zh = useLang() === 'zh'
  const start = lookOf(props.ctx.project).person
  const [pick, setPick] = useState<PersonChoice>(start)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<MirrorStage | null>(null)
  const drag = useRef<number | null>(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let disposed = false
    void import('../../room3d/mirror.ts').then(async ({ MirrorStage }) => {
      if (disposed) return
      try {
        const s = new MirrorStage(el)
        stage.current = s
        await s.show(start)
        if (!disposed) setReady(true)
      } catch {
        if (!disposed) setFailed(true)
      }
    })
    return () => {
      disposed = true
      stage.current?.dispose()
      stage.current = null
    }
  }, [])

  const go = (p: PersonChoice) => {
    if (p === pick) return
    primeSound()
    sfx('paper')
    setPick(p)
    void stage.current?.show(p).catch(() => setFailed(true))
  }
  const step = (d: 1 | -1) => go(nextPerson(pick, d))
  const keep = () => {
    primeSound()
    sfx('chime')
    const r = props.ctx.apply(choosePerson(pick))
    if (!r.ok) return props.ctx.toast(r.reason, 'error')
    void stage.current?.show(pick, true)
    window.setTimeout(props.onClose, 900)
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'Enter') keep()
      else if (e.key === 'Escape') props.onClose()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const name = PERSON_NAME[pick]
  return (
    <div class="gm-screen mirror" role="dialog" aria-modal="true" aria-label={zh ? '玄关镜' : 'Hall mirror'}>
      <header class="gm-top">
        <span class="gm-kicker">{zh ? '玄关镜' : 'The hall mirror'}</span>
        <button type="button" class="gm-round" onClick={props.onClose} aria-label={zh ? '关上，不改变' : 'Close without changing'}>×</button>
      </header>

      <div
        class="mirror-glass"
        ref={host}
        onPointerDown={(e) => {
          // A press on an arrow is a click, not the start of a drag: capturing the pointer would swallow it.
          if ((e.target as HTMLElement).closest('button')) return
          drag.current = e.clientX
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => { if (drag.current !== null) { stage.current?.turn(e.clientX - drag.current); drag.current = e.clientX } }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        {!ready && !failed && <p class="mirror-wait">{zh ? '正在站到镜子前…' : 'stepping up to the mirror…'}</p>}
        {failed && <p class="mirror-wait">{zh ? '没能加载人物。你的选择没有改变。' : 'Could not load the people. Nothing has changed.'}</p>}
        <button type="button" class="gm-arrow left" onClick={() => step(-1)} aria-label={zh ? '上一位' : 'Previous'}>‹</button>
        <button type="button" class="gm-arrow right" onClick={() => step(1)} aria-label={zh ? '下一位' : 'Next'}>›</button>
      </div>

      <div class="mirror-card">
        <h2 class="gm-title">{zh ? name.zh : name.en}</h2>
        <p class="gm-line" aria-live="polite">{zh ? name.blurb.zh : name.blurb.en}</p>
        <div class="gm-dots" role="group" aria-label={zh ? '选择' : 'Choose'}>
          {PEOPLE.map((p) => (
            <button type="button" class={`gm-dot ${p === pick ? 'on' : ''}`} aria-pressed={p === pick} aria-label={zh ? PERSON_NAME[p].zh : PERSON_NAME[p].en} onClick={() => go(p)} />
          ))}
        </div>
        <div class="gm-actions">
          <button type="button" class="gm-btn quiet" onClick={props.onClose}>{zh ? '不改了' : 'Leave as is'}</button>
          <button type="button" class="gm-btn" onClick={keep}>{zh ? '就是我' : 'This is me'}</button>
        </div>
        <p class="gm-hint">{zh ? '拖动可以转身 · 方向键切换 · 回车确定' : 'Drag to turn · arrow keys to change · Enter to keep'}</p>
      </div>
    </div>
  )
}
