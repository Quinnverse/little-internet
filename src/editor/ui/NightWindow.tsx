import { useEffect, useRef, useState } from 'preact/hooks'
import { fingersUp, isOpenPalm, pinchRatio, palmCenter } from '../../perception/gestures.ts'
import { NightSky } from '../../room3d/nightsky.ts'
import { WishCandle } from './WishCandle.tsx'
import { CameraControl } from './CameraControl.tsx'
import { Sheet, run, type Ctx } from './common.tsx'
import { addPost } from '../commands.ts'
import { randomId } from '../ids.ts'
import { primeSound, sfx } from './sfx.ts'

/**
 * Outside the window. This used to be a 2D canvas painted with a landscape; it is now a real scene
 * (dome shader, ridgelines, lawn, fireflies) with one particle pool, so the sparks you draw and the
 * fireworks you let off live in the same space and have depth. Mouse, touch and keyboard all work
 * without a camera; the hand tracker only adds itself on top when the owner turns it on.
 */
export function NightWindow({ ctx, close, letter }: { ctx: Ctx; close: () => void; letter?: { name: string; message: string } }) {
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
  const charge = useRef(0)
  const last = useRef(0)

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
      const resize = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); s.resize(w, h, renderer.getPixelRatio()) }
      resize()
      ro = new ResizeObserver(resize)
      ro.observe(el)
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
    return () => { disposed = true; cleanup.current?.(); cleanup.current = null }
  }, [])

  useEffect(() => { pausedRef.current = paused }, [paused])

  function wish() {
    step('after')
    primeSound(); sfx('chime')
    sky.current?.burst(0, 0.32, name || '♥')
  }

  function ndc(e: { clientX: number; clientY: number }) {
    const r = host.current!.getBoundingClientRect()
    return [(e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1)] as const
  }

  return <Sheet sky title={zh ? '窗外的夜空' : 'Outside your window'} onClose={close}>
    <div class="night-window night-3d" ref={host} tabIndex={0}
      aria-label={zh ? '画星光，空格放烟花' : 'Draw starlight. Space for fireworks'}
      onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); primeSound(); sfx('chime'); sky.current?.burst(0, 0.3) } }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus(); const [x, y] = ndc(e); sky.current?.draw(x, y) }}
      onPointerMove={(e) => { if (!e.buttons) return; const [x, y] = ndc(e); sky.current?.draw(x, y) }}
    >
      {!ready && <div class="night-loading">{zh ? '推开窗…' : 'opening the window…'}</div>}
      {stage === 'wish' && <WishCandle zh={zh} onBlow={wish} />}
      {stage === 'after' && <div class="night-greeting"><strong>{name}</strong><p>{message}</p></div>}
      <div class="night-tools">
        <button class="chip" onClick={() => sense(!sensing)}>{sensing ? (zh ? '关掉摄像头' : 'Stop the camera') : (zh ? '用手势画星光' : 'Paint with your hands')}</button>
        <button class="chip" onClick={() => pause(!paused)}>{paused ? '▶' : 'Ⅱ'}</button>
      </div>
      {sensing && <CameraControl mode="boo" hint="Starlight" onHands={(hands) => {
        const h = hands[0]
        if (!h) { charge.current = 0; return }
        const c = palmCenter(h)
        const x = c.x * 2 - 1, y = -(c.y * 2 - 1)
        const now = performance.now()
        if (isOpenPalm(h)) {
          if (charge.current && now - charge.current > 220) { sky.current?.burst(x, y); charge.current = 0 }
          else if (!charge.current) charge.current = now
        } else if (fingersUp(h).every((v) => !v)) {
          charge.current ||= now
        } else {
          charge.current = 0
          if (pinchRatio(h) < 0.3 && now - last.current > 28) { sky.current?.draw(x, y); last.current = now }
        }
      }} onAction={(a) => { if (a.kind === 'cursor') sky.current?.draw(a.x, -a.y); else if (a.kind === 'boo') sky.current?.burst(0, 0.3) }} />}
    </div>
    {stage === 'read' ? <article class="moment-letter"><strong>{name}</strong><p>{message}</p><button onClick={() => step('wish')}>{zh ? '把灯留给这个愿望' : 'Light a candle for this wish'}</button></article>
      : stage === 'letter' ? <div class="moment-letter"><label>{zh ? '灯上的名字' : 'Name in lights'}<input maxLength={48} value={name} onInput={(e) => setName(e.currentTarget.value)} /></label><textarea maxLength={240} value={message} onInput={(e) => setMessage(e.currentTarget.value)} /><button onClick={() => { if (run(ctx, (p) => ({ ...p, privateHome: { ...p.privateHome, wishName: name, wish: message } }))) step('wish') }}>{zh ? '折好信，点亮蜡烛' : 'Fold the letter and light a candle'}</button></div>
      : <div class="choice-row"><button onClick={() => step('letter')}>{stage === 'after' ? (zh ? '再来一次' : 'Replay') : (zh ? '准备一场生日祝福' : 'Prepare a birthday wish')}</button><button onClick={() => { primeSound(); sfx('chime'); sky.current?.burst(0, 0.3) }}>{zh ? '放一束烟花' : 'Release fireworks'}</button>
        {name && <button onClick={() => sky.current?.burst(0, 0.12, name)}>{zh ? `拼出「${name}」` : `Spell "${name}"`}</button>}
        {stage === 'after' && <button onClick={() => { if (run(ctx, addPost({ id: randomId(), title: name, body: message, kind: 'memo', createdAt: new Date().toISOString(), imageIds: [] }))) close() }}>{zh ? '收藏这次祝福' : 'Keep this wish'}</button>}</div>}
  </Sheet>
}
