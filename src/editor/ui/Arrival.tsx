import { useEffect, useState } from 'preact/hooks'
import { getLang } from '../i18n.ts'

/**
 * The moment the owner arrives. The door is in front of you, the key is on the mat, and light comes from
 * inside. One button opens it. After this the room is yours.
 */
export function Arrival(props: { onDone: () => void }) {
  const zh = getLang() === 'zh'
  const [leaving, setLeaving] = useState(false)
  const [open, setOpen] = useState(false)
  const finish = () => {
    if (leaving) return
    setLeaving(true)
    window.setTimeout(props.onDone, 620)
  }
  const enter = () => {
    if (open) return
    setOpen(true)
    window.setTimeout(finish, 900)
  }
  useEffect(() => {
    // Nobody should be stuck on the doorstep: it opens by itself after a while.
    const id = window.setTimeout(enter, 7000)
    return () => window.clearTimeout(id)
  }, [])

  return (
    <div class={`arrival arrival-door${leaving ? ' is-leaving' : ''}${open ? ' is-open' : ''}`} role="dialog" aria-label={zh ? '到家了' : 'You are home'}>
      <div class="arrival-door-art" aria-hidden="true">
        <span class="ad-glow" />
        <span class="ad-door ad-left" />
        <span class="ad-door ad-right" />
        <span class="ad-mat" />
        <span class="ad-key" />
      </div>
      <div class="arrival-copy">
        <p class="ar-kicker">{zh ? '到家了' : 'You are home'}</p>
        <h2>{zh ? '门开着。灯为你留着。' : 'The door is open. The lamp was left on.'}</h2>
        <p>{zh ? '有人在里面等你。' : 'Someone small is waiting inside.'}</p>
        <button type="button" class="btn btn-primary arrival-enter" onClick={enter}>
          {zh ? '推门进去' : 'Push the door'}
        </button>
        <small onClick={finish}>{zh ? '直接进去' : 'Just go in'}</small>
      </div>
    </div>
  )
}
