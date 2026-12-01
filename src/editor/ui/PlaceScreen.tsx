import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Anim, Emote, Peer } from '../../core/presence.ts'
import { beatMs, beatPhase, grade as gradeBeat, MAX_LEVEL, press as pressBeat, startRhythm, TEMPOS, type Grade, type Tempo } from '../../core/rhythm.ts'
import { lookOf, presenceLook } from '../../core/look.ts'
import { worldTimeOf } from '../../core/worldclock.ts'
import type { OutdoorView } from '../../room3d/outdoor.ts'
import { PLACES_DEF, type PlaceId, type Portal } from '../../world/places.ts'
import { useLang } from '../i18n.ts'
import { PresenceClient, presenceName, setShowNamePref, showNamePref, type PresenceStatus } from '../presenceClient.ts'
import type { Ctx } from './common.tsx'
import { Icon } from './icons.tsx'
import { primeSound, sfx, startAmbient, stopAmbient } from './sfx.ts'
import { PastimeSheet } from './PastimeSheet.tsx'
import { Sheet } from './common.tsx'
import type { PastimeId } from '../../room3d/outdoor.ts'

/**
 * A public or private place you walk around in. The 3D view is loaded only when you first step outside, so the home
 * screen does not pay for it.
 *
 * Everything on screen here is either a way to move, something you can do where you stand, or a plain statement about
 * who is here. Nothing is a task.
 */

export type Arrival = { x: number; z: number; h: number }

export function PlaceScreen(props: { ctx: Ctx; place: PlaceId; arrive: Arrival | undefined; onGo: (to: PlaceId, at?: Arrival) => void; onMap: () => void }) {
  const lang = useLang()
  const zh = lang === 'zh'
  const def = PLACES_DEF[props.place]
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<OutdoorView | null>(null)
  const client = useRef<PresenceClient | null>(null)
  const [status, setStatus] = useState<PresenceStatus>(def.presence ? 'connecting' : 'offline')
  const [peers, setPeers] = useState<Peer[]>([])
  const [near, setNear] = useState({ seat: false, lantern: null as number | null, sitting: false })
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [people, setPeople] = useState(false)
  const [pastime, setPastime] = useState<PastimeId | null>(null)
  const [bed, setBed] = useState(false)
  const [knocks, setKnocks] = useState(0)
  const [lit, setLit] = useState<boolean[]>([])
  const going = useRef(false)

  const { project } = props.ctx
  const look = presenceLook(project)
  const person = lookOf(project).person
  const [showName, setShowName] = useState(showNamePref())
  const name = presenceName(project.site.title)
  const wt = worldTimeOf(project.privateHome?.period, project.room.light, new Date())

  useEffect(() => {
    const el = host.current
    if (!el) return
    let disposed = false
    const arrive = props.arrive ?? def.spawn
    void import('../../room3d/outdoor.ts').then(({ OutdoorView }) => {
      if (disposed) return
      let v: OutdoorView
      try {
        v = new OutdoorView({
          container: el,
          place: def,
          period: wt.period,
          house: project.room.house,
          wall: project.room.wall,
          look,
          person,
          reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          at: arrive,
          onPortal: (p: Portal) => {
            if (going.current) return
            going.current = true
            sfx('door')
            props.onGo(p.to, p.arrive)
          },
          onSelf: (x: number, z: number, h: number, a: Anim) => client.current?.pos(x, z, h, a),
          onLantern: (i: number, on: boolean) => {
            primeSound()
            sfx(on ? 'lamp' : 'lampOff')
            client.current?.lantern(i, on)
            // Offline, or before the server answers, the lantern still lights for you.
            if (!client.current || client.current.status !== 'live') view.current?.setLanterns(setAt(lit, i, on))
          },
          onNear: setNear,
          onPastime: (id: PastimeId) => setPastime(id),
          onBed: () => setBed(true),
        })
      } catch {
        setFailed(true)
        return
      }
      view.current = v
      // Development and the `e2e` build mode only: lets a browser test walk the avatar and read the 3D view's state.
      const env = (import.meta as unknown as { env?: { DEV?: boolean; MODE?: string } }).env
      if (env?.DEV || env?.MODE === 'e2e') (window as unknown as { __liPlace?: unknown }).__liPlace = v
      setReady(true)
    })
    if (def.presence) {
      client.current = new PresenceClient(
        { room: def.presence, name, look },
        {
          onStatus: setStatus,
          onPeers: (list) => {
            setPeers(list)
            view.current?.setPeers(list)
          },
          onState: (id, x, z, h, a) => view.current?.movePeer(id, x, z, h, a),
          onEmote: (id, k) => view.current?.showEmote(id, k),
          onLantern: (i, on) => {
            setLit((cur) => {
              const next = setAt(cur, i, on)
              view.current?.setLanterns(next)
              return next
            })
          },
          onLanterns: (all) => {
            setLit(all)
            view.current?.setLanterns(all)
          },
          // On the lawn a burst means somebody landed a beat: the lit rings flare for a moment.
          onBurst: (_id, _x, _y, p) => {
            if (props.place === 'lawn') view.current?.flashBeat(p)
            // In the temple a burst is a knock: it arrives from whoever hit the fish, so you hear theirs too.
            else if (props.place === 'temple') { primeSound(); sfx('tock'); setKnocks((n) => n + 1) }
          },
        },
      )
    }
    if (def.night) startAmbient()
    return () => {
      disposed = true
      client.current?.close()
      client.current = null
      view.current?.dispose()
      view.current = null
      stopAmbient()
    }
  }, [props.place])

  // Peers can arrive before the 3D view exists; give it the list as soon as it does.
  useEffect(() => {
    if (ready) view.current?.setPeers(peers)
  }, [ready])

  const emote = (k: Emote) => {
    primeSound()
    view.current?.showEmote('self', k)
    client.current?.emote(k)
  }

  const count = peers.length + (status === 'live' ? 1 : 0)
  const where = zh ? def.name.zh : def.name.en

  return (
    <div class={`place place-${def.id}${wt.isNight || def.night ? ' is-night' : ''}`}>
      <div class="place-view" ref={host} role="application" aria-label={where} />

      {!ready && !failed && <div class="place-loading">{zh ? '走出去…' : 'stepping out…'}</div>}
      {failed && (
        <div class="place-loading" role="alert">
          {zh ? '这台设备画不出户外场景。' : 'This device could not draw the outdoors.'}
          <button type="button" class="chip" onClick={() => props.onGo('home')}>{zh ? '回家' : 'Go home'}</button>
        </div>
      )}

      <header class="place-top">
        <div class="place-title">
          <h1>{where}</h1>
          <p>{zh ? def.blurb.zh : def.blurb.en}</p>
          {def.presence && <PresenceLine status={status} count={count} zh={zh} onPeople={() => setPeople(!people)} />}
        </div>
        <div class="place-actions">
          <button type="button" class="round" data-guide="map" onClick={props.onMap} aria-label={zh ? '世界地图' : 'World map'}><Icon name="globe" size={20} /></button>
          <button type="button" class="round" onClick={() => props.onGo('home')} aria-label={zh ? '回家' : 'Go home'}><Icon name="home" size={20} /></button>
        </div>
      </header>

      {people && (
        <section class="place-people" aria-label={zh ? '这里的人' : 'People here'}>
          <h2>{zh ? '这里的人' : 'People here'}</h2>
          {peers.length === 0 && <p class="muted small">{zh ? '现在只有你。' : 'Just you right now.'}</p>}
          <ul>
            {peers.map((p) => (
              <li key={p.id}>
                <span>{p.name}</span>
                <button type="button" class="chip" onClick={() => client.current?.block(p.id)}>{zh ? '屏蔽' : 'Mute'}</button>
                <button type="button" class="chip" onClick={() => { client.current?.report(p.id, 'reported from the list'); client.current?.block(p.id) }}>{zh ? '举报' : 'Report'}</button>
              </li>
            ))}
          </ul>
          <label class="place-name-toggle">
            <input type="checkbox" checked={showName} onChange={(e) => { setShowNamePref(e.currentTarget.checked); setShowName(e.currentTarget.checked); client.current?.rename(presenceName(project.site.title)) }} />
            {zh ? '向这里的人显示我家的名字' : 'Show my home’s name to people here'}
          </label>
          <p class="muted small">{zh ? '默认匿名，别人看到的是「Guest」加一串字母。' : 'Anonymous by default: others see "Guest" and a few letters.'}</p>
          <p class="muted small">{zh ? '屏蔽后你看不到也听不到对方，只存在这台设备上。举报会留给站点管理员查看。' : 'Muting hides someone from you and is kept only on this device. A report is left for the site owner to read.'}</p>
        </section>
      )}

      {props.place === 'yard' && (
        <nav class="place-pastimes" aria-label={zh ? '院子里能做的事' : 'Things to do in the yard'}>
          {(['fishing', 'chess', 'qin', 'tea'] as PastimeId[]).map((id) => (
            <button key={id} type="button" class="chip place-chip" onClick={() => { primeSound(); setPastime(id) }}>
              {{ fishing: zh ? '钓鱼' : 'Fish', chess: zh ? '下棋' : 'Chess', qin: zh ? '弹琴' : 'Qin', tea: zh ? '煮茶' : 'Tea' }[id]}
            </button>
          ))}
          <button type="button" class="chip place-chip" onClick={() => setBed(true)}>{zh ? '花圃' : 'Flower bed'}</button>
        </nav>
      )}
      {props.place === 'temple' && (
        <nav class="place-pastimes" aria-label={zh ? '殿里能做的事' : 'Things to do in the hall'}>
          <button
            type="button"
            class="chip place-chip"
            onClick={() => { primeSound(); sfx('tock'); setKnocks((n) => n + 1); client.current?.burst(0, -3.4, 0.5) }}
          >
            {zh ? '敲一下木鱼' : 'Knock the wooden fish'}
          </button>
          <p class="pastime-blurb">
            {knocks === 0
              ? (zh ? '木鱼就在殿前，槌子搭在上面。敲一下，声音会在木头里停一会儿。' : 'The fish sits in front of the hall, its mallet resting on top. Knock once and the sound stays in the wood a while.')
              : (zh ? `这间殿里响过 ${knocks} 声了。别人敲的，你也听得见。` : `${knocks} knock${knocks > 1 ? 's' : ''} in this hall so far, yours and anyone else's.`)}
          </p>
        </nav>
      )}
      {bed && (
        <Sheet title={zh ? '花圃' : 'The flower bed'} onClose={() => setBed(false)}>
          <p class="pastime-blurb">
            {zh
              ? '土是松的，三个小牌子空着。种子在屋里——种下之后就自己长，不用你每天来看。'
              : 'The soil is turned and three markers are waiting. The seeds are indoors; once planted, they grow without being watched.'}
          </p>
          <button type="button" class="btn btn-primary" onClick={() => props.onGo('home')}>
            {zh ? '回屋里种' : 'Go in and plant'}
          </button>
        </Sheet>
      )}
      {pastime && <PastimeSheet id={pastime} zh={zh} onClose={() => setPastime(null)} />}
      {props.place === 'garden' && <Breathing zh={zh} />}
      {props.place === 'lawn' && <Rhythm zh={zh} view={() => view.current} send={(p) => client.current?.burst(0, 0, p)} />}
      {props.place === 'lawn' && <Stretch zh={zh} />}

      <nav class="place-do" aria-label={zh ? '在这里可以做的事' : 'What you can do here'}>
        {near.sitting ? (
          <button type="button" class="chip place-chip" onClick={() => view.current?.standUp()}>{zh ? '站起来' : 'Stand up'}</button>
        ) : (
          near.seat && <button type="button" class="chip place-chip is-offer" onClick={() => view.current?.sit()}>{zh ? '坐下' : 'Sit'}</button>
        )}
        {near.lantern !== null && (
          <button type="button" class="chip place-chip is-offer" onClick={() => view.current?.toggleNearLantern()}>
            {lit[near.lantern] ? (zh ? '熄灭灯笼' : 'Put the lantern out') : (zh ? '点亮灯笼' : 'Light the lantern')}
          </button>
        )}
        {def.presence && (
          <>
            <button type="button" class="chip place-chip" onClick={() => emote('wave')}>{zh ? '挥手' : 'Wave'}</button>
            <button type="button" class="chip place-chip" onClick={() => emote('heart')}>{zh ? '爱心' : 'Heart'}</button>
            <button type="button" class="chip place-chip" onClick={() => emote('cheer')}>{zh ? '欢呼' : 'Cheer'}</button>
          </>
        )}
      </nav>

      <Stick onMove={(x, y) => view.current?.setStick(x, y)} zh={zh} />
      <p class="place-hint">{zh ? '点地面走过去 · WASD 或方向键 · 走进发光的拱门去下一个地方' : 'Tap the ground to walk · WASD or arrows · walk into a glowing arch to go on'}</p>
    </div>
  )
}

function setAt(a: boolean[], i: number, on: boolean): boolean[] {
  const n = a.slice()
  n[i] = on
  return n
}

function PresenceLine(props: { status: PresenceStatus; count: number; zh: boolean; onPeople: () => void }) {
  const { status, count, zh } = props
  // Only ever says what is true: the number is how many connections are open in this place.
  const text =
    status === 'live' ? (count <= 1 ? (zh ? '现在只有你' : 'Just you right now') : zh ? `${count} 人在这里` : `${count} here`)
    : status === 'connecting' ? (zh ? '正在连接…' : 'connecting…')
    : status === 'reconnecting' ? (zh ? '连接断了，正在重连…' : 'connection lost, reconnecting…')
    : status === 'full' ? (zh ? '这里已经满了，你可以看看，但别人看不到你' : 'It is full here. You can look around, but nobody will see you')
    : zh ? '没有连上实时服务，你是一个人' : 'Not connected to the live service. You are on your own'
  return (
    <button type="button" class={`presence presence-${status}`} onClick={props.onPeople} aria-live="polite">
      <i aria-hidden="true" /> {text}
    </button>
  )
}

/** A shared breathing rhythm. It comes from the clock, so everyone in the garden is on the same breath. It does not measure you. */
function Breathing(props: { zh: boolean }) {
  const [now, setNow] = useState(() => Date.now())
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!on) return
    const id = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(id)
  }, [on])
  const cycle = 12_000
  const t = now % cycle
  const phase = t < 4000 ? 'in' : t < 6000 ? 'hold' : 'out'
  const k = phase === 'in' ? t / 4000 : phase === 'hold' ? 1 : 1 - (t - 6000) / 6000
  const label = props.zh ? { in: '吸气', hold: '停一下', out: '慢慢呼气' }[phase] : { in: 'Breathe in', hold: 'Hold', out: 'Breathe out' }[phase]
  return (
    <div class="breath">
      <button type="button" class="chip" aria-pressed={on} onClick={() => setOn(!on)}>{on ? (props.zh ? '停止呼吸引导' : 'Stop the breathing guide') : props.zh ? '一起呼吸' : 'Breathe together'}</button>
      {on && (
        <div class="breath-ring" role="status" aria-label={label}>
          <i style={{ transform: `scale(${0.55 + 0.45 * k})`, opacity: 0.4 + 0.5 * k }} />
          <span>{label}</span>
        </div>
      )}
      {on && <p class="muted small">{props.zh ? '这只是一个节奏，大家按同一个时钟走。它不会测量你。' : 'A rhythm to follow, on a shared clock. It does not measure you.'}</p>}
    </div>
  )
}

const STRETCHES: { en: string; zh: string; hint: { en: string; zh: string } }[] = [
  { en: 'Roll your shoulders back', zh: '肩膀向后画圈', hint: { en: 'Slow, big circles', zh: '慢一点，圈大一点' } },
  { en: 'Tilt your head to one side', zh: '头慢慢偏向一侧', hint: { en: 'Let the weight of your head do the work', zh: '让头的重量自己往下沉' } },
  { en: 'Circle your wrists', zh: '转一转手腕', hint: { en: 'Both directions', zh: '两个方向都转' } },
  { en: 'Open and close your hands', zh: '张开再握拢双手', hint: { en: 'Spread your fingers wide', zh: '手指尽量张开' } },
  { en: 'Reach one arm overhead', zh: '一只手臂举过头顶', hint: { en: 'Lean a little to the other side', zh: '身体往另一侧轻轻倾' } },
  { en: 'Stand tall and rise onto your toes', zh: '站直，踮起脚尖', hint: { en: 'Then lower slowly', zh: '再慢慢放下' } },
]

/** Everyone on the lawn sees the same prompt at the same moment: it is read off the clock, not sent by anyone. */
function Stretch(props: { zh: boolean }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])
  const slot = 30_000
  const i = Math.floor(now / slot) % STRETCHES.length
  const left = Math.ceil((slot - (now % slot)) / 1000)
  const s = STRETCHES[i]!
  return (
    <aside class="stretch" aria-live="off">
      <b>{props.zh ? s.zh : s.en}</b>
      <span>{props.zh ? s.hint.zh : s.hint.en}</span>
      <em>{left}s</em>
      <i style={{ width: `${((slot - (now % slot)) / slot) * 100}%` }} />
    </aside>
  )
}

/**
 * Rhythm rings: a game for the lawn that needs no camera. A ring closes in on a target; press (or tap the button, or press
 * Space) as it arrives. Each press on the beat lights one of the lawn's eight rings. Missing only dims one ring.
 *
 * The beat is read off the wall clock (see core/rhythm.ts), so everyone on the lawn has the same beat without anything being
 * sent. When you land one, others see the lit rings flare: that is the only thing shared, and it carries no name.
 * It works sitting down, and a quiet click track can be turned off.
 */
function Rhythm(props: { zh: boolean; view: () => OutdoorView | null; send: (strength: number) => void }) {
  const zh = props.zh
  const [on, setOn] = useState(false)
  const [tempo, setTempo] = useState<Tempo>('easy')
  const [click, setClick] = useState(true)
  const [level, setLevel] = useState(0)
  const [last, setLast] = useState<Grade | null>(null)
  const ring = useRef<HTMLElement>(null)
  const state = useRef(startRhythm())
  const walked = useRef(false)
  const bpm = TEMPOS[tempo]

  const hit = () => {
    const g = gradeBeat(Date.now(), bpm)
    state.current = pressBeat(state.current, g)
    setLevel(state.current.level)
    setLast(g)
    props.view()?.setBeat(state.current.level, bpm)
    if (g !== 'miss') {
      primeSound()
      sfx('chime')
      props.send(state.current.level / MAX_LEVEL)
    }
  }
  const hitRef = useRef(hit)
  hitRef.current = hit

  useEffect(() => {
    if (!on) {
      props.view()?.setBeat(state.current.level, 0)
      return
    }
    props.view()?.setBeat(state.current.level, bpm)
    let raf = 0
    let lastBeat = Math.floor(Date.now() / beatMs(bpm))
    const loop = () => {
      const now = Date.now()
      const el = ring.current
      if (el) {
        const p = beatPhase(now, bpm)
        el.style.transform = `scale(${(2.2 - 1.2 * p).toFixed(3)})`
        el.style.opacity = String(0.25 + 0.75 * p)
      }
      const idx = Math.floor(now / beatMs(bpm))
      if (idx !== lastBeat) {
        lastBeat = idx
        if (click) sfx(idx % 4 === 0 ? 'tock' : 'tick')
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return
      e.preventDefault()
      if (!e.repeat) hitRef.current()
    }
    const up = (e: KeyboardEvent) => e.code === 'Space' && e.preventDefault()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [on, bpm, click])

  const say: Record<Grade, [string, string]> = { perfect: ['On the beat', '正好'], good: ['Close', '很近'], miss: ['Next one', '下一拍'] }
  return (
    <aside class={`rhythm ${on ? 'is-on' : ''}`}>
      <button type="button" class="chip place-chip" aria-pressed={on} onClick={() => {
        // The first time, stroll to the middle: that is where the rings are, and you can walk off at any moment.
        if (!on && !walked.current) { walked.current = true; props.view()?.walkTo(0, 0) }
        setOn(!on)
      }}>{on ? (zh ? '收起' : 'Hide') : zh ? '节拍圈' : 'Rhythm rings'}</button>
      {on && (
        <div class="rhythm-body">
          <div class="rhythm-target" aria-hidden="true"><i /><b ref={ring} /></div>
          <button type="button" class="rhythm-hit" onPointerDown={(e) => { e.preventDefault(); hit() }} onClick={(e) => { if (e.detail === 0) hit() }}>
            {zh ? '踩点' : 'On the beat'}
          </button>
          <div class="rhythm-pips" role="img" aria-label={zh ? `点亮了 ${level} 圈，共 ${MAX_LEVEL} 圈` : `${level} of ${MAX_LEVEL} rings lit`}>
            {Array.from({ length: MAX_LEVEL }, (_, i) => <i class={i < level ? 'lit' : ''} />)}
          </div>
          <p class="rhythm-say" role="status" aria-live="polite">{last ? say[last][zh ? 1 : 0] : zh ? '空格键也可以，坐着也能玩' : 'Space works too, and you can sit'}</p>
          <div class="rhythm-tempo" role="group" aria-label={zh ? '速度' : 'Tempo'}>
            {(['slow', 'easy', 'brisk'] as const).map((k) => (
              <button type="button" class={`chip ${tempo === k ? 'selected' : ''}`} aria-pressed={tempo === k} onClick={() => setTempo(k)}>{zh ? { slow: '慢', easy: '舒缓', brisk: '轻快' }[k] : { slow: 'Slow', easy: 'Easy', brisk: 'Brisk' }[k]}</button>
            ))}
          </div>
          <label class="rhythm-click"><input type="checkbox" checked={click} onChange={(e) => setClick(e.currentTarget.checked)} /> {zh ? '节拍声' : 'Click track'}</label>
          <p class="rhythm-note">{zh ? '没有分数，也不会失败。踩偏只是暗一圈。' : 'No score and no failing. A miss just dims one ring.'}</p>
        </div>
      )}
    </aside>
  )
}

/** An on-screen stick for touch screens. Hidden where there is a mouse. */
function Stick(props: { onMove: (x: number, y: number) => void; zh: boolean }) {
  const base = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const coarse = useMemo(() => matchMedia('(pointer: coarse)').matches, [])
  if (!coarse) return null
  const move = (e: PointerEvent) => {
    const r = base.current!.getBoundingClientRect()
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2
    let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2)
    const m = Math.hypot(dx, dy)
    if (m > 1) { dx /= m; dy /= m }
    setKnob({ x: dx, y: dy })
    props.onMove(dx, -dy)
  }
  const end = () => {
    setKnob({ x: 0, y: 0 })
    props.onMove(0, 0)
  }
  return (
    <div
      class="stick"
      ref={base}
      role="group"
      aria-label={props.zh ? '移动摇杆' : 'Movement stick'}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={(e) => e.buttons && move(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <i style={{ transform: `translate(${knob.x * 34}px, ${knob.y * 34}px)` }} />
    </div>
  )
}
