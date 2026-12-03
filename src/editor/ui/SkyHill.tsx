import { useEffect, useRef, useState } from 'preact/hooks'
import { addKeep, countKeeps } from '../../core/keeps.ts'
import type { Peer } from '../../core/presence.ts'
import { FireflyGame, jarFor, type FlyEvent } from '../../perception/fireflies.ts'
import { Starlight, type SkyCommand, type StarPose } from '../../perception/starlight.ts'
import type { Hand } from '../../perception/types.ts'
import { Pet } from '../../room3d/pet.ts'
import { NightSky } from '../../room3d/nightsky.ts'
import { PLACES_DEF, type PlaceId } from '../../world/places.ts'
import { useLang } from '../i18n.ts'
import { PresenceClient, presenceName, type PresenceStatus } from '../presenceClient.ts'
import { CameraControl } from './CameraControl.tsx'
import { setPostObject } from '../commands.ts'
import { randomId } from '../ids.ts'
import { run, type Ctx } from './common.tsx'
import { Icon } from './icons.tsx'
import { primeSound, sfx, startAmbient, stopAmbient } from './sfx.ts'
import { saveCreation, snapshotCanvas, type SavedCreation } from '../../gesture/creations.ts'
import { starlightPrint } from '../../gesture/starlightPrint.ts'
import { StrokeCollector } from '../../gesture/patterns.ts'
import { StarMagic } from '../../gesture/starMagic.ts'
import { StarPicker } from '../../gesture/StarPicker.tsx'
import { HeartKeepsake } from '../../gesture/HeartKeepsake.tsx'

export type InputSource = 'none' | 'mouse' | 'touch' | 'pen' | 'camera'
const sourceOf = (pointerType: string): InputSource => (pointerType === 'touch' ? 'touch' : pointerType === 'pen' ? 'pen' : 'mouse')
const inputLabel = (k: InputSource, zh: boolean): string =>
  k === 'camera' ? (zh ? '输入：摄像头里的手' : 'Input: camera hand')
  : k === 'touch' ? (zh ? '输入：触摸' : 'Input: touch')
  : k === 'pen' ? (zh ? '输入：笔' : 'Input: pen')
  : k === 'mouse' ? (zh ? '输入：鼠标' : 'Input: mouse')
  : zh ? '输入：等待你的手' : 'Input: waiting for your hand'

/**
 * Star hill. The whole screen is the night sky. You draw in it with a finger, a mouse or a pen, or with your hands if you
 * turn the camera on; what you let off is seen by everyone else on the hill, and what they let off is seen by you.
 *
 * What is shared is a small message: "a firework, here, this big". Never your hands, your face, or any picture.
 */
export function SkyHill(props: { ctx: Ctx; onGo: (to: PlaceId) => void; onMap: () => void }) {
  const zh = useLang() === 'zh'
  const def = PLACES_DEF.hill
  const host = useRef<HTMLDivElement>(null)
  const sky = useRef<NightSky | null>(null)
  const client = useRef<PresenceClient | null>(null)
  const ctl = useRef(new Starlight())
  const magic = useRef(new StarMagic())
  const [heartOpen, setHeartOpen] = useState(false)
  const heartRef = useRef(false)
  heartRef.current = heartOpen
  const capture = useRef<(() => Promise<Blob | null>) | null>(null)
  const showCaughtPrint = useRef<((url: string) => void) | null>(null)
  const caughtAt = useRef(-Infinity)
  const space = useRef(0)
  const game = useRef(new FireflyGame())
  const [aspect, setAspect] = useState(1.6)
  const [mode, setMode] = useState<'sky' | 'flies'>('sky')
  // Once something has been drawn, keeping it becomes a button in the open rather than a line inside the fireworks panel.
  const paper = useRef(new StrokeCollector())
  const [printTitle, setPrintTitle] = useState('')
  const [drew, setDrew] = useState(false)
  const modeRef = useRef(mode)
  modeRef.current = mode
  const ctxRef = useRef(props.ctx)
  ctxRef.current = props.ctx
  const lastPointer = useRef<[number, number]>([0, -0.2])
  const [ready, setReady] = useState(false)
  const [sensing, setSensing] = useState(false)
  const [pose, setPose] = useState<StarPose>('none')
  // A faint tracing guide, on while the camera is on. It is drawn in screen space, the same space the
  // starlight ribbon uses, so a fingertip following it leaves a line on top of the letters.
  const [guideOn, setGuideOn] = useState(false)
  // The first time on the hill, Boo says what to do in one line. It goes on the first stroke, or after nine seconds.
  const hintKey = 'boo-hill-hint:' + props.ctx.project.site.slug
  const [booHint, setBooHint] = useState(() => { try { return !localStorage.getItem(hintKey) } catch { return false } })
  useEffect(() => {
    if (!booHint) return
    try { localStorage.setItem(hintKey, '1') } catch { /* the line may appear again; harmless */ }
    const h = window.setTimeout(() => setBooHint(false), 9000)
    return () => window.clearTimeout(h)
  }, [])
  // Where the last input came from. A person's hand in front of the camera, a mouse, a finger on glass and a
  // pen are different things and the product says which one it is hearing, so a recording of a real hand
  // cannot be mistaken for a mouse (and the other way round). Counts are kept for the hand-test report.
  const [source, setSource] = useState<InputSource>('none')
  const counts = useRef<Record<InputSource, number>>({ none: 0, mouse: 0, touch: 0, pen: 0, camera: 0 })
  const [, refresh] = useState(0)
  const heard = (k: InputSource) => {
    counts.current[k]++
    if (k !== source) setSource(k)
    else if (k === 'camera' && counts.current.camera % 15 === 0) refresh((n) => n + 1) // keep the counter text fresh
  }
  const [status, setStatus] = useState<PresenceStatus>('connecting')
  const [others, setOthers] = useState<Peer[]>([])
  const { project } = props.ctx
  const name = presenceName(project.site.title)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let disposed = false
    let raf = 0
    let ro: ResizeObserver | null = null
    let cleanup: (() => void) | null = null
    void import('three').then(({ Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Texture, WebGLRenderer }) => {
      if (disposed) return
      const renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
      renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none'
      el.appendChild(renderer.domElement)
      const s = new NightSky()
      sky.current = s
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
      const catchStage = new Group()
      catchStage.position.z = -3.4
      const boo = new Pet(project.ghost.color, reduced)
      boo.frozen = true
      boo.placeXZ(0, 0)
      catchStage.add(boo.group)
      const printTexture = new Texture()
      printTexture.colorSpace = SRGBColorSpace
      const print = new Mesh(new PlaneGeometry(0.38, 0.285), new MeshBasicMaterial({ map: printTexture }))
      catchStage.add(print)
      catchStage.visible = false
      s.group.add(s.camera)
      s.camera.add(catchStage)
      let printImage: HTMLImageElement | null = null
      showCaughtPrint.current = (url) => {
        const image = new Image()
        printImage = image
        image.onload = () => {
          if (disposed || printImage !== image) return
          printTexture.image = image
          printTexture.needsUpdate = true
          caughtAt.current = performance.now()
          boo.nudge()
        }
        image.src = url
      }
      const resize = () => {
        const w = el.clientWidth, h = el.clientHeight
        if (!w || !h) return
        renderer.setSize(w, h, false)
        s.resize(w, h, renderer.getPixelRatio())
        game.current.aspect = w / h
        magic.current.aspect = () => el.clientWidth / Math.max(1, el.clientHeight)
        setAspect(w / h)
      }
      resize()
      ro = new ResizeObserver(resize)
      ro.observe(el)
      let prev = performance.now()
      const loop = (now: number) => {
        if (disposed) return
        raf = requestAnimationFrame(loop)
        const dt = Math.min(0.05, (now - prev) / 1000)
        s.update(dt)
        const sinceCatch = (now - caughtAt.current) / 1000
        catchStage.visible = sinceCatch >= 0 && sinceCatch < 2.6
        if (catchStage.visible) {
          boo.update(dt, now / 1000)
          catchStage.position.set(0, reduced ? -0.6 : -0.6 - Math.max(0, 1 - sinceCatch * 3) * 0.7 - Math.max(0, sinceCatch - 2.1) * 1.7, -3.4)
          const fall = reduced ? 0 : Math.max(0, 1 - sinceCatch * 2.6)
          print.position.set(fall * 0.65, 0.62 + fall * 1.25, 0.34)
          print.rotation.z = fall * 1.5 - 0.11
        }
        if (modeRef.current === 'flies') {
          const g = game.current
          g.update(dt)
          s.setFlies([
            ...g.flies.map((f) => ({ x: f.x, y: f.y, kind: 'fly' as const, seed: f.ph })),
            ...(g.held ? [{ x: g.held.x, y: g.held.y, kind: 'held' as const }] : []),
            ...(g.cursor ? [{ x: g.cursor.x, y: g.cursor.y, kind: 'cursor' as const, closed: g.cursor.closed }] : []),
          ])
        } else s.setFlies([])
        prev = now
        renderer.render(s.group, s.camera)
      }
      raf = requestAnimationFrame(loop)
      capture.current = () => snapshotCanvas(renderer.domElement, () => renderer.render(s.group, s.camera), { crop: [0.04, 0.02, 0.96, 0.7] })
      setReady(true)
      cleanup = () => {
        showCaughtPrint.current = null
        printImage = null
        cancelAnimationFrame(raf)
        ro?.disconnect()
        s.group.traverse((o) => {
          const m = o as { material?: { dispose(): void; map?: { dispose(): void } }; geometry?: { dispose(): void } }
          m.geometry?.dispose?.()
          m.material?.map?.dispose?.()
          m.material?.dispose?.()
        })
        renderer.dispose()
        renderer.domElement.remove()
      }
    })
    client.current = new PresenceClient(
      { room: 'hill', name, look: project.privateHome?.outfit === 'cool' ? 'cool' : 'warm' },
      {
        onStatus: setStatus,
        onPeers: setOthers,
        onState: () => undefined,
        onEmote: () => undefined,
        onLantern: () => undefined,
        onLanterns: () => undefined,
        // Someone else let one off: it goes up in your sky too.
        onBurst: (_id, x, y, p) => {
          sfx('boom')
          sky.current?.burst(x, y, undefined, p)
        },
      },
    )
    startAmbient()
    return () => {
      disposed = true
      client.current?.close()
      cleanup?.()
      magic.current.dispose()
      stopAmbient()
    }
  }, [])

  function apply(cmds: SkyCommand[]) {
    const s = sky.current
    if (!s) return
    for (const c of cmds) {
      if (c.type === 'draw') {
        magic.current.draw(s, c.x, c.y)
        paper.current.add(c.x, c.y, magic.current.aspect())
        if (!drew && paper.current.count) setDrew(true)
      } else if (c.type === 'lift') {
        magic.current.lift(s)
        paper.current.lift()
      }
      else if (c.type === 'gather') magic.current.gather(s, c.x, c.y, c.level)
      else if (c.type === 'launch') {
        primeSound()
        magic.current.launch(s, c)
        client.current?.burst(c.tx, c.ty, c.power)
      } else if (c.type === 'orb') magic.current.orb(s, c.x, c.y, c.radius, c.size)
      else if (c.type === 'heart' && !heartRef.current) {
        primeSound()
        sfx('chime')
        s.heart(c.x, c.y)
        client.current?.burst(c.x, c.y, 0.6)
        // The heart in the sky is followed by the keepsake: it is offered, never kept or sent on its own.
        window.setTimeout(() => setHeartOpen(true), 900)
      }
    }
  }
  function playFlies(events: FlyEvent[]) {
    for (const e of events) {
      if (e.type === 'catch') { primeSound(); sfx('chime') }
      else if (e.type === 'keep') {
        primeSound()
        sfx('lamp')
        { const j = jarFor(game.current.aspect); sky.current?.sparkle(j.x, j.y) }
        // Saved with the home, privately. The id is random; the time is the real time.
        const id = 'f' + crypto.randomUUID().replaceAll('-', '').slice(0, 12)
        ctxRef.current.apply(addKeep({ id, kind: 'firefly', place: 'hill', at: new Date().toISOString() }))
      }
    }
  }
  const letGo = () => {
    const [x, y] = lastPointer.current
    primeSound()
    if (sky.current) magic.current.letGo(sky.current, x, Math.max(0.1, y + 0.3), 0.8)
    client.current?.burst(x, Math.max(0.1, y + 0.3), 0.8)
  }
  /** Keep this sky: a still of what is on screen, saved as a private photo in the album. */
  const keepSky = async (): Promise<SavedCreation> => {
    const paths = paper.current.strokes()
    const blob = paths.length ? await starlightPrint(paths) : await capture.current?.()
    if (!blob) return { ok: false }
    const kept = await saveCreation(ctxRef.current, { blob, title: printTitle.trim() || (zh ? '山丘上的夜空' : 'The sky from the hill'), tags: ['star'], kind: 'photo' })
    if (kept.ok && paths.length && project.ghost.enabled) {
      showCaughtPrint.current?.(kept.url)
      sfx('chime')
    }
    return kept
  }
  const feed = (hands: readonly Hand[]) => {
    if (hands.length) heard('camera')
    if (modeRef.current === 'flies') return playFlies(game.current.feed(hands))
    apply(ctl.current.feed(hands, performance.now()))
    if (ctl.current.pose !== pose) setPose(ctl.current.pose)
  }
  useEffect(() => {
    if (!sensing) {
      apply(ctl.current.reset())
      playFlies(game.current.reset())
      setPose('none')
    } else {
      // Turning the camera on is also "I want to write this"; the guide can be turned off in one tap.
      setGuideOn(true)
    }
  }, [sensing])
  useEffect(() => {
    // A fist means "gather light" in one mode and "catch" in the other, so nothing may carry over.
    apply(ctl.current.reset())
    playFlies(game.current.reset())
    sky.current?.lift()
  }, [mode])
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!space.current) return
      if (sky.current) magic.current.gather(sky.current, lastPointer.current[0], lastPointer.current[1], Math.min(1, (performance.now() - space.current) / 1500))
    }, 50)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    const env = (import.meta as unknown as { env?: { DEV?: boolean; MODE?: string } }).env
    if (!env?.DEV && env?.MODE !== 'e2e') return
    const w = window as unknown as { __liFeedHands?: typeof feed; __liFlies?: unknown; __liStar?: unknown }
    w.__liFeedHands = feed
    w.__liStar = { magic: magic.current, sky: () => sky.current, inputCounts: () => ({ ...counts.current }) }
    w.__liFlies = { game: game.current, mode: () => modeRef.current, kept: () => countKeeps(ctxRef.current.project, 'firefly') }
    return () => { delete w.__liFeedHands; delete w.__liFlies; delete w.__liStar }
  })

  const ndc = (e: { clientX: number; clientY: number }) => {
    const r = host.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)] as const
  }
  const onControl = (e: { target: EventTarget | null }) => !!(e.target as HTMLElement | null)?.closest?.('button, input, label, a, .night-cam, .place-top, .place-do, .gesture-picker')

  const kept = countKeeps(project, 'firefly')
  const jar = jarFor(aspect)
  const count = others.length + (status === 'live' ? 1 : 0)
  const line =
    status === 'live' ? (count <= 1 ? (zh ? '现在只有你' : 'Just you right now') : zh ? `${count} 人在山丘上` : `${count} on the hill`)
    : status === 'connecting' ? (zh ? '正在连接…' : 'connecting…')
    : status === 'reconnecting' ? (zh ? '连接断了，正在重连…' : 'connection lost, reconnecting…')
    : status === 'full' ? (zh ? '山丘上满了，你可以看，但别人看不到你放的烟花' : 'The hill is full. You can watch, but others will not see yours')
    : zh ? '没有连上实时服务，你是一个人' : 'Not connected to the live service. You are on your own'

  return (
    <div class="place place-hill is-night">
      <div
        class="hill-sky"
        ref={host}
        tabIndex={0}
        role="application"
        aria-label={zh ? '星空：画星光，空格放烟花' : 'The night sky: draw starlight, space for fireworks'}
        onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); primeSound(); if (!e.repeat && !space.current) space.current = performance.now() } }}
        onKeyUp={(e) => {
          if (e.key !== ' ' || !space.current) return
          const held = performance.now() - space.current
          space.current = 0
          const [x, y] = lastPointer.current
          apply([{ type: 'launch', x, y, tx: x, ty: Math.min(0.9, y + 0.55), power: Math.min(1, 0.25 + (held / 1500) * 0.75) }])
        }}
        onPointerDown={(e) => { if (onControl(e)) return; heard(sourceOf(e.pointerType)); e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus(); const [x, y] = ndc(e); lastPointer.current = [x, y]; if (mode === 'flies') return playFlies(game.current.pointerDown(x, y)); apply([{ type: 'lift' }, { type: 'draw', x, y }]) }}
        onPointerMove={(e) => { if (onControl(e)) return; const [x, y] = ndc(e); lastPointer.current = [x, y]; if (mode === 'flies') return playFlies(game.current.pointerMove(x, y)); if (e.buttons) apply([{ type: 'draw', x, y }]) }}
        onPointerUp={() => { if (mode === 'flies') return playFlies(game.current.pointerUp()); apply([{ type: 'lift' }]) }}
        onPointerCancel={() => { if (mode === 'flies') playFlies(game.current.reset()); else apply([{ type: 'lift' }]) }}
        onDblClick={(e) => { if (onControl(e) || mode === 'flies') return; const [x, y] = ndc(e); primeSound(); if (sky.current) magic.current.letGo(sky.current, x, y, 0.7); client.current?.burst(x, y, 0.7) }}
      />
      {!ready && <div class="place-loading">{zh ? '抬头…' : 'looking up…'}</div>}
      {mode === 'sky' && guideOn && (
        <div class="sky-guide" aria-hidden="true">
          <span>kiroween</span>
          <span>little internet</span>
          <em>{zh ? '跟着淡字慢慢写 · 不用描得很准' : 'trace the faint letters · close is enough'}</em>
        </div>
      )}

      <header class="place-top">
        <div class="place-title">
          <h1>{zh ? def.name.zh : def.name.en}</h1>
          <p>{zh ? def.blurb.zh : def.blurb.en}</p>
          <span class={`presence presence-${status}`}><i aria-hidden="true" /> {line}</span>
          {(sensing || source !== 'none') && (
            <span class={`presence input-source input-${source}`} data-testid="input-source" data-input-source={source} role="status">
              <i aria-hidden="true" /> {inputLabel(source, zh)}{source === 'camera' ? ` · ${counts.current.camera}` : ''}
            </span>
          )}
        </div>
        <div class="place-actions">
          <button type="button" class="round" data-guide="map" onClick={props.onMap} aria-label={zh ? '世界地图' : 'World map'}><Icon name="globe" size={20} /></button>
          <button type="button" class="round" onClick={() => props.onGo('plaza')} aria-label={zh ? '回广场' : 'Back to the plaza'}><Icon name="door" size={20} /></button>
        </div>
      </header>

      <nav class="place-do" aria-label={zh ? '在这里可以做的事' : 'What you can do here'}>
        <button type="button" class="chip place-chip" onClick={() => setSensing(!sensing)}>{sensing ? (zh ? '关掉手势' : 'Stop the camera') : mode === 'flies' ? (zh ? '用手来抓' : 'Use your hands') : zh ? '用手势画星光' : 'Paint with your hands'}</button>
        {mode === 'sky' && (
          <button type="button" class={`chip place-chip ${guideOn ? 'is-on' : ''}`} aria-pressed={guideOn} onClick={() => setGuideOn(!guideOn)}>
            {guideOn ? (zh ? '隐藏描红' : 'Hide the guide') : zh ? '描红：kiroween little internet' : 'Trace “kiroween little internet”'}
          </button>
        )}
        <button type="button" class={`chip place-chip ${mode === 'flies' ? 'is-on' : ''}`} aria-pressed={mode === 'flies'} onClick={() => setMode(mode === 'flies' ? 'sky' : 'flies')}>{mode === 'flies' ? (zh ? '回到星光' : 'Back to starlight') : zh ? '抓萤火虫' : 'Catch fireflies'}</button>
        <button type="button" class="chip place-chip" onClick={() => letGo()}>{zh ? '放一束烟花' : 'Let one go'}</button>
      </nav>
      {mode === 'flies' && (
        <div class="hill-jar" style={{ left: `${((jar.x + 1) / 2) * 100}%`, top: `${((1 - jar.y) / 2) * 100}%`, height: `${jar.r * 100}%` }} role="img" aria-label={zh ? `玻璃罐，里面有 ${kept} 只萤火虫` : `Glass jar with ${kept} fireflies`}>
          <b>{kept}</b>
        </div>
      )}
      {mode === 'sky' && <StarPicker magic={magic.current} placement="hill" keepInTheOpen={drew} keepLabel={drew ? (zh ? '收藏这幅星光' : 'Keep this starlight') : undefined} artworkName={drew ? { value: printTitle, change: setPrintTitle } : undefined} onHang={(postId) => run(ctxRef.current, setPostObject(postId, 'photo', randomId(), true))} onHome={() => props.onGo('home')}
        onNewDrawing={() => {
        setPrintTitle('')
        paper.current.clear()
        magic.current.clearShape(sky.current)
        setDrew(false)
      }} onLetGo={letGo} onKeep={keepSky} onHeart={() => setHeartOpen(true)} />}
      {sensing && <div class="night-cam"><CameraControl mode="boo" hint="Starlight" onHands={feed} onAction={() => undefined} fullHand /></div>}
      {heartOpen && <HeartKeepsake ctx={props.ctx} onClose={() => setHeartOpen(false)} />}
      {booHint && !drew && <p class="hill-boo" role="status" data-testid="hill-boo"><b>{props.ctx.project.ghost.name || 'Boo'}</b> {zh ? '随便画点什么。收藏它，我帮你带回家。' : 'Draw anything you like. Keep it, and I will carry it home.'}</p>}
      <p class="place-hint">{mode === 'flies' ? fliesHint(sensing, zh) : sensing ? hint(pose, zh) : zh ? '拖动画星光 · 双击放烟花 · 按住空格聚光，松开放出' : 'Drag to draw starlight · double-click for fireworks · hold Space to gather, release to let go'}</p>
    </div>
  )
}

function fliesHint(sensing: boolean, zh: boolean): string {
  if (sensing) return zh ? '张开手靠近萤火虫，握拳抓住，带到罐子上方张开手放进去；在别处张开它就飞走了' : 'Open your hand near a firefly, close it to catch, carry it over the jar and open to keep it. Open it anywhere else and it flies off'
  return zh ? '按住萤火虫，拖到罐子里松开；松开在别处它就飞走了。想用手，就打开摄像头' : 'Press a firefly, drag it to the jar and let go. Let go anywhere else and it flies off. To use your hands, turn the camera on'
}

function hint(p: StarPose, zh: boolean): string {
  const now: Record<StarPose, [string, string]> = {
    none: ['Show a hand', '把手放到镜头前'],
    point: ['Drawing with your finger', '正在用手指画'],
    pinch: ['Drawing with a pinch', '正在用捏合画'],
    fist: ['Gathering light… open your hand to let it go', '正在聚光…张开手放出'],
    open: ['Open hand', '张开的手'],
    other: ['', ''],
  }
  const [e, z] = now[p]
  const tip = zh ? '食指画 · 握拳聚光 · 张开放出 · 双手拉出星球 · 比心' : 'Point to draw · fist to gather · open to release · two hands for a ball of stars · a heart'
  return `${zh ? z : e}${(zh ? z : e) ? ' — ' : ''}${tip}`
}
