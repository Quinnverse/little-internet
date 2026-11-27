import { useEffect, useRef, useState } from 'preact/hooks'
import type { Ctx } from '../common.tsx'

type Screen = 'home' | 'gallery' | 'clock' | 'web'

const SCREENS: readonly { id: Screen; label: string; en: string }[] = [
  { id: 'home', label: '草地', en: 'Meadow' },
  { id: 'gallery', label: '相册', en: 'Album' },
  { id: 'clock', label: '时钟', en: 'Clock' },
  { id: 'web', label: '网站', en: 'Site' },
]

/** The CRT desk: a warm, slightly cluttered corner that feels used rather than arranged. */
export function DeskScene(props: { ctx: Ctx; onAtelier: () => void; onWebsite: () => void }) {
  const zh = typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')
  const [screen, setScreen] = useState<Screen>('home')
  const [lampOn, setLampOn] = useState(true)
  const [clock, setClock] = useState(() => new Date())
  const stars = useRef<HTMLDivElement>(null)
  const title = props.ctx.project.site.title || (zh ? '我的小角落' : 'My corner')

  useEffect(() => {
    if (screen !== 'clock') return
    const id = window.setInterval(() => setClock(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [screen])

  useEffect(() => {
    const el = stars.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let seed = 2718
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const dots = Array.from({ length: 130 }, () => {
      const s = document.createElement('i')
      s.style.left = `${rand() * 100}%`
      s.style.top = `${rand() * 100}%`
      s.style.setProperty('--s', `${(0.6 + rand() * 1.8).toFixed(2)}px`)
      s.style.setProperty('--d', `${(2 + rand() * 5).toFixed(1)}s`)
      s.style.setProperty('--delay', `${(rand() * 5).toFixed(1)}s`)
      return s
    })
    el.append(...dots)
    return () => dots.forEach((d) => d.remove())
  }, [])

  const time = `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}:${String(clock.getSeconds()).padStart(2, '0')}`

  return (
    <div class={`desk-scene${lampOn ? ' lamp-on' : ''}`}>
      <div class="desk-window" aria-hidden="true">
        <div class="desk-stars" ref={stars} />
        <span class="desk-hill h1" />
        <span class="desk-hill h2" />
        <span class="desk-shooting s1" />
        <span class="desk-shooting s2" />
      </div>

      <div class="desk-wall" aria-hidden="true">
        <span class="desk-note n1">to do: be gentle</span>
        <span class="desk-note n2">记得好好吃饭</span>
      </div>

      <button type="button" class="desk-lamp" onClick={() => setLampOn((v) => !v)} aria-label={zh ? '开关台灯' : 'Toggle lamp'}>
        <span class="desk-lamp-base" />
        <span class="desk-lamp-arm a1" />
        <span class="desk-lamp-arm a2" />
        <span class="desk-lamp-shade" />
        <span class="desk-lamp-glow" />
      </button>

      <div class="desk-plant" aria-hidden="true">
        <span class="desk-pot" />
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} class={`desk-leaf l${i}`} />
        ))}
      </div>

      <div class="desk-computer">
        <div class="desk-tower" aria-hidden="true">
          <span class="desk-tower-line" />
          <span class="desk-tower-line" />
          <span class="desk-tower-dot" />
          <span class="desk-tower-vent" />
        </div>
        <div class="desk-monitor">
          <div class="desk-crt">
            <div class="desk-screen" data-screen={screen}>
              {screen === 'home' && (
                <div class="crt-meadow">
                  <span class="crt-sun" />
                  <span class="crt-ground" />
                  <span class="crt-tree t1" />
                  <span class="crt-tree t2" />
                  <span class="crt-person p1" />
                  <span class="crt-person p2" />
                  <span class="crt-caption">{title}</span>
                </div>
              )}
              {screen === 'gallery' && (
                <div class="crt-album">
                  {['春', '窗', '你', '夜', '路'].map((c, i) => (
                    <span key={c} class={`crt-photo ph${i}`}>{c}</span>
                  ))}
                </div>
              )}
              {screen === 'clock' && (
                <div class="crt-clockface">
                  <span class="crt-grid" />
                  <strong>{time}</strong>
                  <span class="crt-clock-ring" />
                </div>
              )}
              {screen === 'web' && (
                <div class="crt-web">
                  <div class="crt-browser-bar"><i /><i /><i /><span>{title}.home</span></div>
                  <div class="crt-browser-body">
                    <h3>{title}</h3>
                    <p>{zh ? '房间里最安静的一扇窗。' : 'The quietest window in the room.'}</p>
                    <div class="crt-browser-actions">
                      <button type="button" onClick={props.onWebsite}>{zh ? '打开网站' : 'Open site'}</button>
                      <button type="button" onClick={props.onAtelier}>{zh ? '装修网站' : 'Decorate'}</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div class="desk-scanlines" aria-hidden="true" />
            <div class="desk-crt-label">LI·2000</div>
          </div>
          <div class="desk-monitor-neck" />
          <div class="desk-monitor-foot" />
        </div>
        <div class="desk-keyboard" aria-hidden="true">
          {Array.from({ length: 42 }, (_, i) => <span key={i} />)}
        </div>
        <div class="desk-mouse" aria-hidden="true" />
      </div>

      <div class="desk-mat" aria-hidden="true" />
      <div class="desk-books" aria-hidden="true">
        <span class="desk-book b1" /><span class="desk-book b2" /><span class="desk-book b3" /><span class="desk-book b4" />
      </div>
      <div class="desk-camera" aria-hidden="true"><span /></div>
      <div class="desk-papers" aria-hidden="true"><span /><span /><span /></div>

      <div class="desk-screen-tabs" role="group" aria-label={zh ? '屏幕内容' : 'Screen'}>
        {SCREENS.map((s) => (
          <button type="button" key={s.id} class={screen === s.id ? 'on' : ''} onClick={() => setScreen(s.id)}>
            {zh ? s.label : s.en}
          </button>
        ))}
      </div>
    </div>
  )
}
