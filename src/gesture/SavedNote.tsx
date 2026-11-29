import { useState } from 'preact/hooks'
import '../styles/gesture.css'
import { tg, type GestureKey } from '../editor/i18nGesture.ts'
import { useLang } from '../editor/i18n.ts'

/**
 * The small "kept" confirmation under a gesture experience: a thumbnail of what was saved, where it went, and a way to look at it.
 * It never says "shared": everything made here is private until the owner makes it public somewhere else.
 */
export function SavedNote(props: { url: string; keptKey: GestureKey; altKey: GestureKey; title?: string }) {
  useLang()
  const [big, setBig] = useState(false)
  return (
    <div class="gesture-saved" role="status" data-testid="gesture-saved">
      <img src={props.url} alt={tg(props.altKey)} width={64} height={40} />
      <span>{tg(props.keptKey)}</span>
      <button type="button" class="chip" aria-expanded={big} onClick={() => setBig(!big)}>{big ? tg('star.hide') : tg('star.view')}</button>
      {big && (
        <div class="gesture-lightbox" onClick={() => setBig(false)}>
          <img src={props.url} alt={tg(props.altKey)} />
        </div>
      )}
    </div>
  )
}
