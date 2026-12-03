import { useEffect, useState } from 'preact/hooks'
import '../styles/gesture.css'
import { tg, type GestureKey } from '../editor/i18nGesture.ts'
import { useLang } from '../editor/i18n.ts'
import { SavedNote } from './SavedNote.tsx'
import { PATTERNS, patternPreview, sizeWord, type PatternId } from './patterns.ts'
import type { StarMagic } from './starMagic.ts'
import type { SavedCreation } from './creations.ts'

/** A small outline of the shape, drawn from the same points the firework uses. */
function Glyph({ pattern }: { pattern: PatternId }) {
  const pts = patternPreview(pattern, pattern === 'peony' ? 70 : 48)
  return (
    <svg viewBox="-1.2 -1.2 2.4 2.4" width="30" height="30" aria-hidden="true">
      {pts.map((p, i) => <circle key={i} cx={p.x} cy={-p.y} r={pattern === 'peony' || pattern === 'willow' ? 0.07 : 0.085} fill="currentColor" />)}
    </svg>
  )
}

/**
 * Pick the next firework without a camera: a shape, a size, and the buttons for letting one go and keeping the sky.
 * Closed it is one small button. Everything it does, the hands do as well (distance between the hands sets the size).
 */
export function StarPicker(props: {
  magic: StarMagic
  placement: 'window' | 'hill'
  onLetGo: () => void
  onKeep: () => Promise<SavedCreation>
  /** Opens the heart keepsake: the button stand-in for making a heart with both hands. */
  onHeart?: () => void
  /**
   * Put "keep this" beside the panel instead of inside it. Out on the hill, the thing you just drew is the whole point,
   * and hiding the only way to keep it behind a button called "Fireworks · Peony" meant nobody found it.
   */
  keepLabel?: string
  artworkName?: { value: string; change: (value: string) => void }
  onHang?: (postId: string) => boolean
  onNewDrawing?: () => void
  /** After keeping: take the print home. It is hung first if it is not hung yet. */
  onHome?: () => void
  keepInTheOpen?: boolean
}) {
  const zh = useLang() === 'zh'
  const m = props.magic
  const [, tick] = useState(0)
  const [open, setOpen] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const [saved, setSaved] = useState<SavedCreation | null>(null)
  const [hung, setHung] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => { m.onChange = () => tick((n) => n + 1); return () => { m.onChange = null } }, [m])
  useEffect(() => () => { if (saved?.ok) URL.revokeObjectURL(saved.url) }, [saved])
  const word = sizeWord(m.size)
  const name = tg(`star.p.${m.pattern}` as GestureKey)
  const keep = async () => {
    setKeeping(true); setFailed(false)
    try {
      const r = await props.onKeep()
      if (r.ok) { setHung(false); setSaved(r); setOpen(false) }
      else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setKeeping(false)
    }
  }
  return (
    <div class={`gesture-picker is-${props.placement}`} data-testid="star-picker">
      {props.artworkName && !saved?.ok && (
        <input class="gesture-artwork-name" maxLength={80}
          aria-label={zh ? '作品名称' : 'Artwork name'}
          placeholder={zh ? '给星光起个名字' : 'Name your starlight'}
          value={props.artworkName.value}
          onInput={(e) => props.artworkName?.change(e.currentTarget.value)}
        />
      )}
      {props.keepInTheOpen && !saved?.ok && (
        <button type="button" class="chip gesture-keep-first" data-testid="star-keep-open" disabled={keeping} onClick={() => void keep()}>
          {keeping ? tg('star.keeping') : props.keepLabel ?? tg('star.keep')}
        </button>
      )}
      <button type="button" class="chip gesture-toggle" aria-expanded={open} aria-controls="star-panel" onClick={() => setOpen(!open)}>
        <svg viewBox="-1 -1 2 2" width="14" height="14" aria-hidden="true"><path d="M0-1 L.26-.26 L1 0 L.26.26 L0 1 L-.26.26 L-1 0 L-.26-.26Z" fill="currentColor" /></svg> {tg('star.open')} · {name}
      </button>
      {open && (
        <div class="gesture-panel" id="star-panel" role="group" aria-label={tg('star.title')}>
          <div class="gesture-patterns" role="group" aria-label={tg('star.pattern')}>
            {PATTERNS.map((p) => (
              <button type="button" key={p} class="gesture-pat" data-pattern={p} aria-pressed={m.pattern === p} onClick={() => m.setPattern(p)}>
                <Glyph pattern={p} />
                <span>{tg(`star.p.${p}` as GestureKey)}</span>
              </button>
            ))}
          </div>
          {m.pattern === 'custom' && (
            <p class="gesture-note" role="status">
              {m.customReady ? tg('star.customReady') : tg('star.customEmpty')}
              {m.customReady && <> <button type="button" class="chip" onClick={() => m.clearShape()}>{tg('star.clearShape')}</button></>}
            </p>
          )}
          <label class="gesture-size">
            <span>{tg('star.size')}: <output>{tg(`star.size.${word}` as GestureKey)}</output>{m.sizeFromHands ? ` · ${tg('star.sizeHands')}` : ''}</span>
            <input type="range" min="0" max="100" value={Math.round(m.size * 100)} aria-valuetext={tg(`star.size.${word}` as GestureKey)} onInput={(e) => m.setSize(Number(e.currentTarget.value) / 100)} />
          </label>
          <div class="gesture-row">
            <button type="button" class="chip" data-testid="star-letgo" onClick={props.onLetGo}>{tg('star.letGo')}</button>
            <button type="button" class="chip" data-testid="star-keep" disabled={keeping} onClick={() => void keep()}>{keeping ? tg('star.keeping') : props.keepLabel ?? tg('star.keep')}</button>
            {props.onHeart && <button type="button" class="chip" data-testid="star-heart" onClick={props.onHeart}>{tg('heart.open')}</button>}
          </div>

          <p class="gesture-small">{tg('star.hint')}</p>
        </div>
      )}
      {failed && <p class="gesture-note" role="alert">{tg('star.keepFail')}</p>}
      {saved?.ok && props.onHang && (
        <button type="button" class="chip" disabled={hung} onClick={() => setHung(props.onHang?.(saved.postId) ?? false)}>
          {hung ? (zh ? '已挂在家里' : 'Hanging at home') : (zh ? '挂到家里' : 'Hang at home')}
        </button>
      )}
      {saved?.ok && props.onHome && (
        <button type="button" class="chip is-primary" data-testid="star-home" onClick={() => {
          if (!hung && props.onHang) setHung(props.onHang(saved.postId) ?? false)
          props.onHome?.()
        }}>{hung ? (zh ? '回家' : 'Go home') : (zh ? '带回家' : 'Take it home')}</button>
      )}
      {saved?.ok && props.onNewDrawing && <button type="button" class="chip" onClick={() => {
        setSaved(null)
        props.onNewDrawing?.()
      }}>{zh ? '另画一幅' : 'Start a new drawing'}</button>}
      {saved?.ok && <SavedNote url={saved.url} keptKey="star.kept" altKey="star.alt" />}
    </div>
  )
}
