import { useRef, useState } from 'preact/hooks'
import { Icon } from './icons.tsx'

/**
 * Your hand, in the room.
 *
 * Everything the hand can do used to be buried: the fog glass lived behind Window → a text button, the stars behind
 * another panel, the heart behind a third. A grid of tiles that do nothing until you already know what they are is
 * not a guide — it is a menu. So this is three living cards that say what the hand does, and answer the moment you
 * touch them: a card lifts, a ring leaves your finger, and the thing it promises is already open behind it.
 */
export type HandCard = {
  id: 'write' | 'star' | 'heart'
  icon: 'pen' | 'star' | 'moon'
  en: string
  zh: string
  hintEn: string
  hintZh: string
  /** A tiny stroke that shows the motion, drawn in the card. */
  preview: 'write' | 'star' | 'heart'
  run: () => void
}

export function GestureStrip(props: { zh: boolean; cards: HandCard[] }) {
  const [down, setDown] = useState<string | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  return (
    <div class="hand-strip" role="group" aria-label={props.zh ? '手的动作' : 'What your hand can do'}>
      <p class="hand-strip-who">
        <span class="hand-dot" aria-hidden="true" />
        {props.zh ? '用手做点什么' : 'Do it with your hand'}
      </p>
      <div class="hand-cards">
        {props.cards.map((c) => (
          <button
            key={c.id}
            type="button"
            class={`hand-card${down === c.id ? ' is-down' : ''}`}
            data-testid={`hand-${c.id}`}
            onPointerDown={() => {
              setDown(c.id)
              window.clearTimeout(timer.current)
              // The card answers the finger, not the click: open on press, so there is never a dead tap.
              c.run()
            }}
            onPointerUp={() => setDown(null)}
            onPointerLeave={() => {
              setDown(null)
              setHint(null)
            }}
            onPointerEnter={() => setHint(c.id)}
          >
            <span class="hand-icon"><Icon name={c.icon} size={17} /></span>
            <span class="hand-name">{props.zh ? c.zh : c.en}</span>
            <span class={`hand-preview p-${c.preview}`} aria-hidden="true">
              <i /><i /><i />
            </span>
            {hint === c.id && <span class="hand-hint">{props.zh ? c.hintZh : c.hintEn}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
