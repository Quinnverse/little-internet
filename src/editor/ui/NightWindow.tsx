import { useEffect, useRef, useState } from 'preact/hooks'
import { Starlight, type SkyCommand, type StarPose } from '../../perception/starlight.ts'
import { NightSky } from '../../room3d/nightsky.ts'
import { WishCandle } from './WishCandle.tsx'
import { CameraControl } from './CameraControl.tsx'
import { Sheet, run, type Ctx } from './common.tsx'
import { addPost } from '../commands.ts'
import { randomId } from '../ids.ts'
import { primeSound, sfx } from './sfx.ts'
import { saveCreation, snapshotCanvas, type SavedCreation } from '../../gesture/creations.ts'
import { StarMagic } from '../../gesture/starMagic.ts'
import { StarPicker } from '../../gesture/StarPicker.tsx'
import { HeartKeepsake } from '../../gesture/HeartKeepsake.tsx'

/**
 * Outside the window. This used to be a 2D canvas painted with a landscape; it is now a real scene
 * (dome shader, ridgelines, lawn, fireflies) with one particle pool, so the sparks you draw and the
 * fireworks you let off live in the same space and have depth. Mouse, touch and keyboard all work
 * without a camera; the hand tracker only adds itself on top when the owner turns it on.
 */
export function NightWindow({ ctx, close, letter, onSendHeart }: { ctx: Ctx; close: () => void; letter?: { name: string; message: string }; /** Opens the existing heart-letter flow (Home provides it). */ onSendHeart?: () => void }) {
  const zh = ctx.project.site.lang === 'zh'
  const host = useRef<HTMLDivElement>(null)
  const sky = useRef<NightSky | null>(null)
  const raf = useRef(0)
  const cleanup = useRef<(() => void) | null>(null)
  const pausedRef = useRef(false)
  const [stage, step] = useState<'sky' | 'letter' | 'wish' | 'after' | 'read'>(letter ? 'read' : 'sky')
  const [paused, pause] = useState(false)
  const [sensing, sense] = useState(false)
  const [ready, setReady] = useState(false)
  const [message, setMessage] = useState(letter?.message ?? ctx.project.privateHome?.wish ?? (zh ? '愿你每次推门，都有灯等你。' : 'May there always be a light on when you get home.'))
  const [name, setName] = useState(letter?.name ?? ctx.project.privateHome?.wishName ?? 'WELCOME HOME')
  const ctl = useRef(new Starlight())
  const magic = useRef(new StarMagic())
  const [heartOpen, setHeartOpen] = useState(false)
  const heartRef = useRef(false)
  heartRef.current = heartOpen
  const capture = useRef<(() => Promise<Blob | null>) | null>(null)
  const [pose, setPose] = useState<StarPose>('none')
  const space = useRef(0)
  const lastPointer = useRef<[number, number]>([0, -0.2])

  /** What the hand (or the keyboard) asked the sky to do. One place, so the camera and the keys behave the same. */
  function apply(cmds: SkyCommand[]) {
    const s = sky.current
    if (!s) return
    for (const c of cmds) {
      if (c.type === 'draw') magic.current.draw(s, c.x, c.y)
      else if (c.type === 'lift') magic.current.lift(s)
      else if (c.type === 'gather') magic.current.gather(s, c.x, c.y, c.level)
      else if (c.type === 'launch') {
        primeSound()
        magic.current.launch(s, c)
      } else if (c.type === 'orb') magic.current.orb(s, c.x, c.y, c.radius, c.size)
      else if (c.type === 'heart' && !heartRef.current) { primeSound(); sfx('chime'); s.heart(c.x, c.y); window.setTimeout(() => setHeartOpen(true), 900) }
    }
  }
  const feed = (hands: readonly import('../../perception/types.ts').Hand[]) => {
    apply(ctl.current.feed(hands, performance.now()))
    if (ctl.current.pose !== pose) setPose(ctl.current.pose)
  }
  // Keyboard stand-in for the fist: hold Space to gather light, let go to release it.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!space.current) return
      const level = Math.min(1, (performance.now() - space.current) / 1500)
      if (sky.current) magic.current.gather(sky.current, lastPointer.current[0], lastPointer.current[1], level)
    }, 50)
    return () => window.clearInterval(id)
  }, [])
  // Stopping the camera ends any stroke it left open.
  useEffect(() => {
    if (!sensing) { apply(ctl.current.reset()); setPose('none') }
  }, [sensing])
  // Development and the `e2e` build mode only (never the production build): lets a browser test feed hand landmarks through the real controller and the real sky.
  useEffect(() => {
    const env = (import.meta as unknown as { env?: { DEV?: boolean; MODE?: string } }).env
    if (!env?.DEV && env?.MODE !== 'e2e') return
    const w = window as unknown as { __liFeedHands?: typeof feed; __liStar?: unknown }
    w.__liFeedHands = feed
    w.__liStar = { magic: magic.current, sky: () => sky.current }
    return () => { delete w.__liFeedHands; delete w.__liStar }
  })

  useEffect(() => {
    const el = host.current
    if (!el) return
    let disposed = false
    let ro: ResizeObserver | null = null
    void import('three').then(({ WebGLRenderer }) => {
      if (disposed) return
      const renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
      renderer.outputColorSpace = 'srgb' as never
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
      renderer.domElement.style.display = 'block'
      el.appendChild(renderer.domElement)
      const s = new NightSky()
      sky.current = s
      magic.current.aspect = () => el.clientWidth / Math.max(1, el.clientHeight)
      const resize = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); s.resize(w, h, renderer.getPixelRatio()) }
      resize()
      ro = new ResizeObserver(resize)
      ro.observe(el)
      capture.current = () => snapshotCanvas(renderer.domElement, () => renderer.render(s.group, s.camera))
      setReady(true)
      let prev = performance.now()
      const loop = (now: number) => {
        if (disposed) return
        raf.current = requestAnimationFrame(loop)
        const dt = Math.min(0.05, (now - prev) / 1000)
        prev = now
        if (!pausedRef.current) s.update(dt)
        renderer.render(s.group, s.camera)
      }
      raf.current = requestAnimationFrame(loop)
      cleanup.current = () => { cancelAnimationFrame(raf.current); ro?.disconnect(); renderer.dispose(); s.group.traverse((o) => { const m = (o as { material?: { dispose(): void } }).material; if (m && 'dispose' in m) m.dispose() }) }
    })
    return () => { disposed = true; cleanup.current?.(); cleanup.current = null; magic.current.dispose() }
  }, [])

  useEffect(() => { pausedRef.current = paused }, [paused])

  /** Keep this sky: a still of what is on screen, saved as a private photo in the album. */
  async function keepSky(): Promise<SavedCreation> {
    const blob = await capture.current?.()
    if (!blob) return { ok: false }
    return saveCreation(ctx, { blob, title: zh ? '窗外的夜空' : 'The sky outside my window', tags: ['star'], kind: 'photo' })
  }

  function wish() {
    step('after')
    primeSound(); sfx('chime')
    sky.current?.burst(0, 0.32, name || '♥')
  }

  /** Buttons and the camera panel live inside the sky. Touching them must press them, not draw, and must not capture the pointer
   *  (a captured pointer sends the click to the sky, so the button never fires). */
  function onControl(e: { target: EventTarget | null }) {
    return !!(e.target as HTMLElement | null)?.closest?.('button, input, textarea, select, label, a, .night-tools, .camera-control, .night-hint, .moment-letter, .gesture-picker')
  }

  function ndc(e: { clientX: number; clientY: number }) {
    const r = host.current!.getBoundingClientRect()
    return [(e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1)] as const
  }

  return <>
  {/* The heart keepsake sits beside the sheet, not inside it: the sheet is transformed, which would pin a full-screen overlay to its own box. */}
  {heartOpen && <HeartKeepsake ctx={ctx} onClose={() => setHeartOpen(false)} {...(onSendHeart ? { onSend: onSendHeart } : {})} />}
  <Sheet sky title={zh ? '窗外的夜空' : 'Outside your window'} onClose={close}>
    <div class="night-window night-3d" ref={host} tabIndex={0}
      aria-label={zh ? '画星光，空格放烟花' : 'Draw starlight. Space for fireworks'}
      onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); primeSound(); if (!e.repeat && !space.current) space.current = performance.now() } }}
      onKeyUp={(e) => {
        if (e.key !== ' ' || !space.current) return
        const held = performance.now() - space.current
        space.current = 0
        const [x, y] = lastPointer.current
        // A tap is a small firework straight up; a long hold is the full charge. Same as a fist and an open hand.
        apply([{ type: 'launch', x, y, tx: x, ty: Math.min(0.9, y + 0.55), power: Math.min(1, 0.25 + (held / 1500) * 0.75) }])
      }}
      onPointerDown={(e) => { if (onControl(e)) return; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus(); const [x, y] = ndc(e); lastPointer.current = [x, y]; if (sky.current) { magic.current.lift(sky.current); magic.current.draw(sky.current, x, y) } }}
      onPointerMove={(e) => { if (onControl(e)) return; const [x, y] = ndc(e); lastPointer.current = [x, y]; if (!e.buttons) return; if (sky.current) magic.current.draw(sky.current, x, y) }}
      onPointerUp={() => { if (sky.current) magic.current.lift(sky.current) }}
      onDblClick={(e) => { if (onControl(e)) return; const [x, y] = ndc(e); primeSound(); if (sky.current) magic.current.letGo(sky.current, x, y, 0.7) }}
    >
      {!ready && <div class="night-loading">{zh ? '推开窗…' : 'opening the window…'}</div>}
      {stage === 'wish' && <WishCandle zh={zh} onBlow={wish} />}
      {stage === 'after' && <div class="night-greeting"><strong>{name}</strong><p>{message}</p></div>}
      <StarPicker magic={magic.current} placement="window" onLetGo={() => { const [x, y] = lastPointer.current; primeSound(); if (sky.current) magic.current.letGo(sky.current, x, Math.max(0.1, y + 0.3), 0.8) }} onKeep={keepSky} onHeart={() => setHeartOpen(true)} />
      <div class="night-tools">
        <button class="chip" onClick={() => sense(!sensing)}>{sensing ? (zh ? '关掉摄像头' : 'Stop the camera') : (zh ? '用手势画星光' : 'Paint with your hands')}</button>
        <button class="chip" onClick={() => pause(!paused)}>{paused ? '▶' : 'Ⅱ'}</button>
      </div>
      {sensing && <div class="night-cam"><CameraControl mode="boo" hint="Starlight" onHands={feed} onAction={() => undefined} /></div>}
      {sensing && <p class="night-hint" role="status" aria-live="polite">{poseHint(pose, zh)}</p>}
    </div>
    {stage === 'read' ? <article class="moment-letter"><strong>{name}</strong><p>{message}</p><button onClick={() => step('wish')}>{zh ? '把灯留给这个愿望' : 'Light a candle for this wish'}</button></article>
      : stage === 'letter' ? <div class="moment-letter"><label>{zh ? '灯上的名字' : 'Name in lights'}<input maxLength={48} value={name} onInput={(e) => setName(e.currentTarget.value)} /></label><textarea maxLength={240} value={message} onInput={(e) => setMessage(e.currentTarget.value)} /><button onClick={() => { if (run(ctx, (p) => ({ ...p, privateHome: { ...p.privateHome, wishName: name, wish: message } }))) step('wish') }}>{zh ? '折好信，点亮蜡烛' : 'Fold the letter and light a candle'}</button></div>
      : <div class="choice-row"><button onClick={() => step('letter')}>{stage === 'after' ? (zh ? '再来一次' : 'Replay') : (zh ? '准备一场生日祝福' : 'Prepare a birthday wish')}</button><button onClick={() => { primeSound(); if (sky.current) magic.current.letGo(sky.current, 0, 0.3, 1) }}>{zh ? '放一束烟花' : 'Release fireworks'}</button>
        {name && <button onClick={() => sky.current?.burst(0, 0.12, name)}>{zh ? `拼出「${name}」` : `Spell "${name}"`}</button>}
        {stage === 'after' && <button onClick={() => { if (run(ctx, addPost({ id: randomId(), title: name, body: message, kind: 'memo', createdAt: new Date().toISOString(), imageIds: [] }))) close() }}>{zh ? '收藏这次祝福' : 'Keep this wish'}</button>}</div>}
  </Sheet>
  </>
}

/** What the hand is doing and what it can do next. Shown while the camera is on, so nobody has to guess. */
function poseHint(p: StarPose, zh: boolean): string {
  const tip = zh ? '食指画星光 · 握拳聚光 · 张开手放出 · 双手拉出星球 · 双手比心' : 'Point to draw · fist to gather light · open to release · two hands hold a ball of stars · make a heart'
  const now: Record<StarPose, [string, string]> = {
    none: ['Show a hand', '把手放到镜头前'],
    point: ['Drawing with your finger', '正在用手指画'],
    pinch: ['Drawing with a pinch', '正在用捏合画'],
    fist: ['Gathering light… open your hand to let it go', '正在聚光…张开手放出'],
    open: ['Open hand', '张开的手'],
    other: ['', ''],
  }
  const [e, z] = now[p]
  return `${zh ? z : e}${(zh ? z : e) ? ' — ' : ''}${tip}`
}
