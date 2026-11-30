import { useEffect, useRef, useState } from 'preact/hooks'
import '../styles/gesture.css'
import { setPostObject } from '../editor/commands.ts'
import { useLang } from '../editor/i18n.ts'
import { tg } from '../editor/i18nGesture.ts'
import { randomId } from '../editor/ids.ts'
import type { Ctx } from '../editor/ui/common.tsx'
import { saveCreation, type SavedCreation } from './creations.ts'
import { HEART_TOTAL } from './heart.ts'
import { newHeartParticles, paintHeartCard, paintHeartFrame, paintPostcard } from './heartPaint.ts'
import { SavedNote } from './SavedNote.tsx'
import { prefersReducedMotion } from './sound.ts'

const blobOf = (draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number) =>
  new Promise<Blob | null>((resolve) => {
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const g = c.getContext('2d')
    if (!g) return resolve(null)
    draw(g, w, h)
    c.toBlob(resolve, 'image/png')
  })

/**
 * The heart keepsake. Light gathers into a heart, beats, and cools into a small glass heart; then the owner chooses what to do
 * with it: keep it (private), put it in the room, make a postcard, or send it to a friend through the letter flow that already
 * exists. Nothing here is shared or sent by itself.
 */
export function HeartKeepsake(props: { ctx: Ctx; onClose: () => void; /** Opens the existing "heart letter" flow. Omitted where it is not available. */ onSend?: () => void }) {
  useLang()
  const zh = props.ctx.project.site.lang === 'zh'
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const [step, setStep] = useState<'heart' | 'card'>('heart')
  const [heart, setHeart] = useState<SavedCreation | null>(null)
  const [card, setCard] = useState<SavedCreation | null>(null)
  const [message, setMessage] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const preview = useRef<HTMLCanvasElement>(null)
  const ctxRef = useRef(props.ctx)
  ctxRef.current = props.ctx

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const reduced = prefersReducedMotion()
    const g = el.getContext('2d')!
    const ps = newHeartParticles(reduced ? 120 : 280)
    let raf = 0
    const start = performance.now()
    const size = 520
    const loop = (now: number) => {
      const t = reduced ? HEART_TOTAL : (now - start) / 1000
      paintHeartFrame(g, size, t, ps, reduced)
      if (t >= HEART_TOTAL * 0.8) setReady((r) => r || true)
      // After the animation ends the glass heart keeps breathing, so keep drawing (cheap: one heart).
      if (!reduced) raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); props.onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [props.onClose])

  // The postcard preview follows what is typed.
  useEffect(() => {
    if (step !== 'card') return
    const c = preview.current
    const g = c?.getContext('2d')
    if (!c || !g) return
    paintPostcard(g, c.width, c.height, postcardArgs())
  }, [step, message])

  const postcardArgs = () => ({
    message,
    date: new Date().toLocaleDateString(zh ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' }),
    from: props.ctx.project.site.title,
    zh,
  })

  /** The heart as a private photo, made once and reused by "keep", "room" and the postcard. */
  const ensureHeart = async (): Promise<SavedCreation> => {
    if (heart?.ok) return heart
    const blob = await blobOf(paintHeartCard, 768, 768)
    const r = blob ? await saveCreation(ctxRef.current, { blob, title: tg('heart.title.default'), tags: ['heart'], kind: 'photo' }) : ({ ok: false } as const)
    if (r.ok) setHeart(r)
    return r
  }
  const keep = async () => {
    setBusy(true); setNote('')
    const r = await ensureHeart()
    setBusy(false)
    if (!r.ok) setNote(tg('heart.fail'))
  }
  const place = async (postId: string | null, kind: 'heart' | 'postcard', done: string) => {
    if (!postId) return
    const r = ctxRef.current.apply(setPostObject(postId, kind, randomId()))
    setNote(r.ok ? done : /free spot/i.test(r.reason) ? tg('heart.noSlot') : r.reason)
  }
  const placeHeart = async () => {
    setBusy(true); setNote('')
    const r = await ensureHeart()
    setBusy(false)
    if (!r.ok) return setNote(tg('heart.fail'))
    await place(r.postId, 'heart', tg('heart.placed'))
  }
  const makeCard = async () => {
    setBusy(true); setNote('')
    const args = postcardArgs()
    const blob = await blobOf((g, w, h) => paintPostcard(g, w, h, args), 1200, 800)
    const r = blob ? await saveCreation(ctxRef.current, { blob, title: tg('heart.title.card'), body: message.trim(), tags: ['postcard', 'heart'], kind: 'photo' }) : ({ ok: false } as const)
    setBusy(false)
    if (r.ok) setCard(r); else setNote(tg('heart.fail'))
  }

  return (
    <div class="gesture-heart" role="dialog" aria-modal="true" aria-label={tg('heart.title')} data-testid="heart-keepsake">
      <div class={`gesture-heart-stage${step === 'card' ? ' is-small' : ''}`}>
        <canvas ref={canvas} width={520} height={520} role="img" aria-label={tg('heart.alt')} />
        <p class="gesture-heart-title" aria-live="polite">{ready && step === 'heart' ? tg('heart.made') : ''}</p>
      </div>
      {step === 'heart' && (
        <div class={`gesture-heart-actions${ready ? ' is-ready' : ''}`}>
          <button type="button" class="chip" data-testid="heart-keep" disabled={!ready || busy} onClick={() => void keep()}>{tg('heart.keep')}</button>
          <button type="button" class="chip" data-testid="heart-place" disabled={!ready || busy} onClick={() => void placeHeart()}>{tg('heart.place')}</button>
          <button type="button" class="chip" data-testid="heart-postcard" disabled={!ready || busy} onClick={() => setStep('card')}>{tg('heart.postcard')}</button>
          {props.onSend && <button type="button" class="chip" data-testid="heart-send" disabled={!ready || busy} onClick={props.onSend}>{tg('heart.send')}</button>}
          <button type="button" class="chip" onClick={props.onClose} aria-label={zh ? '关闭' : 'Close'}>×</button>
        </div>
      )}
      {step === 'card' && (
        <div class="gesture-card">
          <canvas ref={preview} width={600} height={400} role="img" aria-label={tg('heart.cardAlt')} />
          <label>{tg('heart.message')}
            <input maxLength={80} value={message} placeholder={tg('heart.messagePh')} data-testid="heart-message" onInput={(e) => setMessage(e.currentTarget.value)} />
          </label>
          <div class="gesture-row">
            {!card?.ok && <button type="button" class="chip" data-testid="heart-card-make" disabled={busy} onClick={() => void makeCard()}>{tg('heart.card')}</button>}
            {card?.ok && <button type="button" class="chip" data-testid="heart-card-place" onClick={() => void place(card.postId, 'postcard', tg('heart.cardPlaced'))}>{tg('heart.cardPlace')}</button>}
            <button type="button" class="chip" onClick={() => setStep('heart')}>{tg('heart.back')}</button>
            <button type="button" class="chip" onClick={props.onClose} aria-label={zh ? '关闭' : 'Close'}>×</button>
          </div>
        </div>
      )}
      {heart?.ok && step === 'heart' && <SavedNote url={heart.url} keptKey="heart.kept" altKey="heart.alt" />}
      {card?.ok && step === 'card' && <SavedNote url={card.url} keptKey="heart.cardKept" altKey="heart.cardAlt" />}
      {note && <p class="gesture-heart-note" role="status" data-testid="heart-note">{note}</p>}
    </div>
  )
}
