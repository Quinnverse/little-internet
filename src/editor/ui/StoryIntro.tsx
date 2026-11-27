import { useEffect, useRef, useState } from 'preact/hooks'
import { getLang } from '../i18n.ts'
import { MOVEIN_BEATS } from '../../core/movein.ts'

/**
 * The opening. Before any form, before any choice: a short look at the town the house sits in.
 *
 * Three beats, each one picture and one sentence, and the owner can skip at any time. It is not a tutorial
 * and it does not explain the product — it just says where you are, so that filling in a name afterwards
 * feels like arriving somewhere rather than starting an app.
 */
export function StoryIntro(props: { onDone: () => void }) {
  const zh = getLang() === 'zh'
  const [beat, setBeat] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const done = useRef(false)
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

  const finish = () => {
    if (done.current) return
    done.current = true
    setLeaving(true)
    window.setTimeout(props.onDone, reduce ? 120 : 520)
  }

  useEffect(() => {
    if (reduce) return
    // Each beat gets a few seconds to breathe, then the next one arrives on its own.
    const id = window.setTimeout(() => {
      setBeat((b) => {
        if (b >= MOVEIN_BEATS.length - 1) {
          finish()
          return b
        }
        return b + 1
      })
    }, 4200)
    return () => window.clearTimeout(id)
  }, [beat])

  const cur = MOVEIN_BEATS[beat]!

  return (
    <div class={`story${leaving ? ' is-leaving' : ''}`} role="dialog" aria-label={zh ? '开场' : 'The opening'}>
      <div class={`story-art art-${cur.art}`} aria-hidden="true">
        <span class="sky" />
        <span class="hill hill-1" />
        <span class="hill hill-2" />
        <span class="house">
          <span class="roof" />
          <span class="body">
            <span class="window" />
            <span class="door" />
          </span>
        </span>
        <span class="mail">
          <span class="stamp" />
        </span>
        <span class="mat" />
        <span class="key" />
        <span class="spark s1" />
        <span class="spark s2" />
        <span class="spark s3" />
      </div>

      <div class="story-copy" key={cur.id}>
        <h2>{zh ? cur.title.zh : cur.title.en}</h2>
        <p>{zh ? cur.body.zh : cur.body.en}</p>
      </div>

      <div class="story-foot">
        <ol class="story-dots" aria-label={zh ? '进度' : 'progress'}>
          {MOVEIN_BEATS.map((b, i) => (
            <li key={b.id} class={i === beat ? 'is-now' : i < beat ? 'is-done' : ''} />
          ))}
        </ol>
        <button type="button" class="story-skip" onClick={finish}>
          {zh ? '跳过，直接开始' : 'Skip and start'}
        </button>
      </div>
    </div>
  )
}
