import { useEffect, useState } from 'preact/hooks'
import { getLang } from '../i18n.ts'

/**
 * The moment the owner arrives. The door is in front of you, the key is on the mat, and light comes from
 * inside. One button opens it. After this the room is yours.
 */
export function Arrival(props: { onPush: () => void; onDone: () => void }) {
  const zh = getLang() === 'zh'
  const [leaving, setLeaving] = useState(false)
  const finish = () => {
    if (leaving) return
    setLeaving(true)
    window.setTimeout(props.onDone, 620)
  }

  return (
    <div class={`arrival arrival-panel${leaving ? ' is-leaving' : ''}`} role="dialog" aria-label={zh ? '到家了' : 'You are home'}>
      <div class="arrival-copy">
        <p class="ar-kicker">{zh ? '到家了' : 'You are home'}</p>
        <h2>{zh ? '门牌上是你的名字。' : 'Your name is on the door.'}</h2>
        <p>{zh ? '门缝里透出暖光，里面有人在等你。' : 'Warm light comes from under the door. Someone is waiting inside.'}</p>
        <button type="button" class="btn btn-primary arrival-enter" onClick={props.onPush}>
          {zh ? '推门进去' : 'Push the door'}
        </button>
        <small onClick={finish}>{zh ? '直接进去' : 'Just go in'}</small>
      </div>
    </div>
  )
}
