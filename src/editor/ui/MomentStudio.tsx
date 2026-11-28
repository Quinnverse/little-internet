import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { MOMENT_KINDS, type Moment, type MomentKind } from '../../core/schema.ts'
import { run, assetUrl, type Ctx } from './common.tsx'
import { WishCandle } from './WishCandle.tsx'
import { primeSound, sfx } from './sfx.ts'
import { idbGet } from '../idb.ts'

/**
 * Moment Studio. A moment is one day, one photograph, one letter, one song and the light the room
 * should be in while it plays. The editor writes that; the player performs it in five beats and
 * nothing here is on a timer the owner cannot stop — skip, pause and leave all work at any beat.
 */

const KIND_LABEL: Record<MomentKind, [string, string]> = {
  birthday: ['生日', 'Birthday'],
  anniversary: ['纪念日', 'Anniversary'],
  graduation: ['毕业', 'Graduation'],
  reunion: ['重逢', 'Reunion'],
  thanks: ['感谢', 'Thank you'],
  farewell: ['告别', 'Farewell'],
  blessing: ['一句祝福', 'A blessing'],
}
const momentLabelShort = (k: MomentKind) => ({ birthday: 'Happy birthday', anniversary: 'Still us', graduation: 'You did it', reunion: 'Welcome back', thanks: 'Thank you', farewell: 'Go well', blessing: 'For you' })[k]
const KIND_ICON: Record<MomentKind, string> = {
  birthday: '🎂', anniversary: '✿', graduation: '✦', reunion: '⌂', thanks: '✉', farewell: '☾', blessing: '✶',
}
type Beat = 'letter' | 'candle' | 'sky' | 'after' | 'kept'

type Spark = { x: number; y: number; dx: number; dy: number; life: number; hue: number; g: number }

/** A single canvas sky: a gradient, the star field, the photograph and every spark share it. */
function Sky({ moment, photo, sparks, paused, onPoint, onBurst, playing }: {
  moment: Moment; photo?: string; sparks: { current: Spark[] }; paused: boolean; playing: Beat
  onPoint: (x: number, y: number, big: boolean) => void; onBurst: () => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const g = c.getContext('2d')!
    let raf = 0
    let prev = 0
    const stars = Array.from({ length: 260 }, () => ({ x: Math.random(), y: Math.random() * 0.72, r: Math.random() * 1.4 + 0.3, p: Math.random() * 6.28, s: 0.2 + Math.random() * 0.8 }))
    const img = photo ? new Image() : null
    if (img && photo) img.src = photo
    let t = 0
    const draw = (now: number) => {
      const w = c.clientWidth
      const h = c.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (c.width !== w * dpr || c.height !== h * dpr) { c.width = w * dpr; c.height = h * dpr }
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      const dt = prev ? Math.min(2, (now - prev) / 16) : 1
      prev = now
      if (!paused) t += 0.01 * dt
      const night = moment.light === 'midnight'
      const grad = g.createLinearGradient(0, 0, 0, h)
      if (night) { grad.addColorStop(0, '#0c1228'); grad.addColorStop(0.6, '#2a2f5a'); grad.addColorStop(1, '#5b3f63') }
      else { grad.addColorStop(0, '#2d2a4f'); grad.addColorStop(0.55, '#8f5a74'); grad.addColorStop(1, '#e0a070') }
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
      for (const s of stars) {
        const a = (0.25 + 0.55 * (Math.sin(t * s.s + s.p) * 0.5 + 0.5)) * (night ? 1 : 0.6)
        g.beginPath(); g.arc(s.x * w, s.y * h + Math.sin(t * 0.2 + s.p) * 1.2, s.r, 0, 6.2832)
        g.fillStyle = `rgba(255,244,220,${a})`; g.fill()
      }
      // The moon is a soft disc with a halo, not a hard circle.
      g.save()
      const mx = w * 0.78, my = h * 0.18, mr = Math.min(w, h) * 0.055
      const halo = g.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 3)
      halo.addColorStop(0, 'rgba(255,240,200,.35)'); halo.addColorStop(1, 'rgba(255,240,200,0)')
      g.fillStyle = halo; g.fillRect(mx - mr * 3, my - mr * 3, mr * 6, mr * 6)
      g.fillStyle = '#fff3d6'; g.beginPath(); g.arc(mx, my, mr, 0, 6.2832); g.fill()
      g.restore()
      // Far hills: two silhouettes, the nearer one darker.
      const hill = (base: number, amp: number, col: string, seed: number) => {
        g.fillStyle = col; g.beginPath(); g.moveTo(0, h)
        for (let x = 0; x <= w; x += 6) g.lineTo(x, h * base + Math.sin(x / 90 + seed) * amp + Math.sin(x / 31 + seed * 2) * amp * 0.3)
        g.lineTo(w, h); g.closePath(); g.fill()
      }
      hill(0.78, 18, night ? '#141a33' : '#3a2a44', 1)
      hill(0.86, 12, night ? '#0b0f22' : '#2a1e33', 2.6)
      // The photograph, taped in the corner the way a print would be, until the sky takes over.
      if (img && img.complete && img.naturalWidth && playing !== 'sky') {
        const pw = Math.min(w * 0.34, 300), ph = pw * (img.naturalHeight / img.naturalWidth)
        const px = w * 0.5 - pw / 2, py = h * 0.5 - ph / 2
        g.save()
        g.translate(px + pw / 2, py + ph / 2); g.rotate(-0.025); g.translate(-pw / 2, -ph / 2)
        g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 30; g.shadowOffsetY = 12
        g.fillStyle = '#fbf4e6'; g.fillRect(-10, -10, pw + 20, ph + 20)
        g.shadowColor = 'transparent'
        g.drawImage(img, 0, 0, pw, ph)
        g.fillStyle = 'rgba(255,240,200,.45)'; g.fillRect(pw * 0.3, -14, pw * 0.4, 10)
        g.restore()
      }
      for (const s of sparks.current) {
        if (!paused) { s.x += s.dx * dt; s.y += s.dy * dt; s.dy += 0.000023 * dt * (s.g ?? 1); s.life -= 0.014 * dt }
        g.fillStyle = `hsla(${s.hue},90%,78%,${Math.max(0, s.life)})`
        g.beginPath(); g.arc(w * s.x, h * s.y, 2.2, 0, 6.2832); g.fill()
      }
      sparks.current = sparks.current.filter((s: Spark) => s.life > 0)
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [photo, paused, moment.light, playing])
  return (
    <canvas ref={ref} class="ms-sky" tabIndex={0}
      aria-label="Draw starlight. Space for fireworks"
      onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); onBurst() } }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); onPoint((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, true) }}
      onPointerMove={(e) => { if (!e.buttons) return; const r = e.currentTarget.getBoundingClientRect(); onPoint((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, false) }}
    />
  )
}

export function MomentPlayer({ moment, ctx, close, onKeep }: { moment: Moment; ctx: Ctx; close: () => void; onKeep: () => void }) {
  const zh = ctx.project.site.lang === 'zh'
  const photoAsset = moment.photoId ? ctx.project.assets.find((a) => a.id === moment.photoId) : undefined
  const photo = photoAsset ? assetUrl(photoAsset) : undefined
  const [beat, setBeat] = useState<Beat>('letter')
  const [paused, setPaused] = useState(false)
  const sparks = useRef<Spark[]>([])
  const point = useRef({ x: 0.5, y: 0.38 })
  const audio = useRef<HTMLAudioElement>(null)
  const [musicUrl, setMusicUrl] = useState('')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  // The room goes dark for the sky and comes back to whatever it was when the moment is over.
  useEffect(() => {
    const view = (window as unknown as { __view?: { setNight(n: boolean): void; lampsOn(v: boolean): void } }).__view
    view?.setNight(true)
    primeSound()
    return () => { view?.setNight(false) }
  }, [])
  // The song is the owner's own file, read from the record library; nothing is streamed from anywhere.
  useEffect(() => {
    let live = true
    let url = ''
    if (moment.recordId) {
      const key = 'records:' + (ctx.project.privateHome?.libraryId ?? ctx.project.site.slug)
      idbGet<{ id: string; file: File }[]>(key).then((rows) => {
        const disc = rows?.find((d) => d.id === moment.recordId)
        if (live && disc) { url = URL.createObjectURL(disc.file); setMusicUrl(url) }
      }).catch(() => {})
    }
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [moment.recordId])

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); if (e.key === ' ' && beat === 'sky') { e.preventDefault(); burst() } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [beat])

  const add = (x: number, y: number, n: number) => {
    if (paused) return
    const hue = 30 + Math.random() * 22
    for (let i = 0; i < (reduced ? 1 : n); i++) {
      const a = Math.random() * Math.PI * 2, s = 0.001 + Math.random() * 0.004
      sparks.current.push({ x, y, dx: Math.cos(a) * s, dy: Math.sin(a) * s, life: 1, hue, g: 1 })
    }
    if (sparks.current.length > 520) sparks.current.splice(0, sparks.current.length - 520)
  }
  const burst = () => { sfx('chime'); add(point.current.x, point.current.y, 90) }
  const spell = (text: string) => {
    // Sample the letters into sparks; each spark drifts up slowly so the word hangs for a breath.
    const mask = document.createElement('canvas')
    mask.width = 320; mask.height = 60
    const g = mask.getContext('2d')!
    g.font = 'bold 46px "Times New Roman", Georgia, serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text || '♥', 160, 30, 300)
    const data = g.getImageData(0, 0, 320, 60).data
    // Find the ink so the word lands centred whatever its width; a fixed offset clips anything long.
    let x0 = 320, x1 = 0, y0 = 60, y1 = 0
    for (let y = 0; y < 60; y++) for (let x = 0; x < 320; x++)
      if (data[(y * 320 + x) * 4 + 3] > 100) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    const gw = Math.max(1, x1 - x0)
    // The canvas is wide and short: scale so the word spans ~34% of the width, centred at ~30% height.
    // Sparks live in normalised 0..1 space, so a square glyph has to be scaled by the canvas aspect
    // or the word comes out squashed. 1.78 is the sky's usual shape; close enough for any screen.
    const spanX = 0.34 / gw
    for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2)
      if (data[(y * 320 + x) * 4 + 3] > 100 && sparks.current.length < 520)
        sparks.current.push({ x: 0.5 + (x - (x0 + x1) / 2) * spanX, y: 0.3 + (y - (y0 + y1) / 2) * spanX * 1.78, dx: 0, dy: -0.00006, life: 2.8, hue: 46, g: 0 })
  }
  const light = () => {
    setBeat('sky')
    audio.current?.play().catch(() => {})
    point.current = { x: 0.5, y: 0.32 }
    window.setTimeout(() => burst(), 60)
    window.setTimeout(() => spell(moment.word || moment.to || '♥'), 700)
    if (!reduced) window.setTimeout(() => add(0.25, 0.3, 40), 1500), window.setTimeout(() => add(0.75, 0.26, 40), 1900)
  }
  const keep = () => {
    onKeep()
    setBeat('kept')
  }

  return (
    <div class={`ms ms-at-${beat}`} role="dialog" aria-modal="true" aria-label={zh ? '一个时刻' : 'A moment'}>
      {(beat === 'sky' || beat === 'after') && (
        <Sky moment={moment} photo={photo} sparks={sparks} paused={paused} playing={beat}
          onPoint={(x, y, big) => { point.current = { x, y }; add(x, y, big ? 20 : 3) }} onBurst={burst} />
      )}
      {beat === 'letter' && (
        <div class="ms-letter-stage">
          <div class="ms-letter">
            <span class="ms-kicker">{KIND_LABEL[moment.kind][zh ? 0 : 1]} · {moment.day}</span>
            {photo && <img class="ms-photo" src={photo} alt="" />}
            <strong>{moment.to ? (zh ? `给 ${moment.to}` : `for ${moment.to}`) : (zh ? '给自己' : 'for you')}</strong>
            <p>{moment.message}</p>
          </div>
          <div class="ms-acts">
            <button class="ms-primary" onClick={() => { primeSound(); sfx('stamp'); setBeat('candle') }}>{zh ? '熄灯，点亮蜡烛' : 'Turn the lights down'}</button>
            <button class="ms-ghost" onClick={close}>{zh ? '先不合上' : 'Leave it open'}</button>
          </div>
        </div>
      )}
      {beat === 'candle' && (
        <div class="ms-candle-stage" data-line={moment.to || momentLabelShort(moment.kind)}>
          <div class="ms-kicker">{zh ? '许个愿，然后吹灭它' : 'Make a wish, then blow it out'}</div>
          <WishCandle zh={zh} onBlow={light} />
          <button class="ms-ghost" onClick={light}>{zh ? '跳过' : 'Skip'}</button>
        </div>
      )}
      {beat === 'sky' && (
        <>
          <div class="ms-sky-ui">
            <button class="ms-ghost" onClick={() => setPaused(!paused)}>{paused ? '▶' : 'Ⅱ'}</button>
            <button class="ms-ghost" onClick={burst}>{zh ? '再放一束' : 'Once more'}</button>
            <button class="ms-primary" onClick={() => setBeat('after')}>{zh ? '看祝福' : 'The words'}</button>
          </div>
          {musicUrl && <audio ref={audio} src={musicUrl} loop />}
        </>
      )}
      {beat === 'after' && (
        <div class="ms-after">
          <strong class="ms-word">{moment.word || moment.to || '♥'}</strong>
          <p>{moment.message}</p>
          <div class="ms-acts">
            <button class="ms-primary" onClick={keep}>{zh ? '把它留在屋里' : 'Keep it in the room'}</button>
            <button class="ms-ghost" onClick={() => { setBeat('sky'); }}>{zh ? '回到星空' : 'Back to the sky'}</button>
            <button class="ms-ghost" onClick={close}>{zh ? '回去' : 'Go back'}</button>
          </div>
        </div>
      )}
      {beat === 'kept' && (
        <div class="ms-kept" onClick={close} role="button" tabIndex={0}>
          <span>{zh ? '它已经在你的日历上了。' : 'It is on your calendar now.'}</span>
          <em>{zh ? '推门回去看看' : 'go back in and look'}</em>
        </div>
      )}
      <button class="ms-x" onClick={close} aria-label={zh ? '离开' : 'Leave'}>✕</button>
    </div>
  )
}

export function MomentStudio({ ctx, close, edit, onPlay }: {
  ctx: Ctx; close: () => void; edit?: Moment; onPlay: (m: Moment) => void
}) {
  const zh = ctx.project.site.lang === 'zh'
  const p = ctx.project
  const [kind, setKind] = useState<MomentKind>(edit?.kind ?? 'birthday')
  const [day, setDay] = useState(edit?.day ?? new Date().toISOString().slice(0, 10))
  const [to, setTo] = useState(edit?.to ?? '')
  const [message, setMessage] = useState(edit?.message ?? '')
  const [word, setWord] = useState(edit?.word ?? '')
  const [light, setLight] = useState<'dusk' | 'midnight'>(edit?.light ?? 'midnight')
  const [photoId, setPhotoId] = useState(edit?.photoId ?? '')
  const [recordId, setRecordId] = useState(edit?.recordId ?? '')
  const [discs, setDiscs] = useState<{ id: string; title: string }[]>([])
  const [tab, setTab] = useState<'write' | 'light' | 'keep'>(edit ? 'keep' : 'write')
  useEffect(() => {
    idbGet<{ id: string; title: string }[]>('records:' + (p.privateHome?.libraryId ?? p.site.slug)).then((r) => setDiscs(r ?? [])).catch(() => {})
  }, [])
  const photos = useMemo(() => p.posts.flatMap((post) => post.imageIds.map((id) => ({ post, asset: p.assets.find((a) => a.id === id)! }))).filter((x) => x.asset), [p])
  const existing = p.privateHome?.moments ?? []

  const save = (): Moment | null => {
    const m: Moment = {
      id: edit?.id ?? 'm' + crypto.randomUUID().replaceAll('-', '').slice(0, 10), kind, day, to: to || undefined, message,
      photoId: photoId || undefined, recordId: recordId || undefined, word: word || undefined, light, createdAt: edit?.createdAt ?? new Date().toISOString(),
    }
    if (!message.trim()) { ctx.toast(zh ? '写一句话吧' : 'Write a line first', 'error'); return null }
    const next = edit ? existing.map((x) => (x.id === edit.id ? m : x)) : [...existing, m]
    const r = run(ctx, (pr) => ({ ...pr, privateHome: { ...pr.privateHome, moments: next } }))
    return r ? m : null
  }

  return (
    <div class="ms ms-edit" role="dialog" aria-modal="true" aria-label={zh ? '时刻工坊' : 'Moment Studio'}>
      <button class="ms-x" onClick={close} aria-label={zh ? '离开' : 'Leave'}>✕</button>
      <header class="ms-head">
        <span class="ms-kicker">{zh ? '时刻工坊 · Moment Studio' : 'Moment Studio'}</span>
        <h2>{edit ? (zh ? '修改这个时刻' : 'Edit this moment') : (zh ? '为某一天准备一点东西' : 'Prepare something for a day')}</h2>
        <p>{zh ? '可以是自己，也可以是想念的人。' : 'For yourself, or for someone you miss.'}</p>
      </header>
      <div class="ms-kinds">
        {MOMENT_KINDS.map((k) => (
          <button key={k} class={`ms-kind ${kind === k ? 'is-on' : ''}`} onClick={() => setKind(k)}>
            <i>{KIND_ICON[k]}</i>{KIND_LABEL[k][zh ? 0 : 1]}
          </button>
        ))}
      </div>
      <nav class="ms-tabs">
        {(['write', 'light', 'keep'] as const).map((t) => (
          <button class={`ms-tab ${tab === t ? 'is-on' : ''}`} onClick={() => setTab(t)}>{({ write: zh ? '信' : 'The letter', light: zh ? '光' : 'The light', keep: zh ? '留住' : 'Keep' })[t]}</button>
        ))}
      </nav>
      {tab === 'write' && (
        <div class="ms-form">
          <label>{zh ? '哪一天' : 'The day'}<input type="date" value={day} onInput={(e) => setDay(e.currentTarget.value)} /></label>
          <label>{zh ? '给谁（可留空）' : 'For (optional)'}<input maxLength={48} value={to} onInput={(e) => setTo(e.currentTarget.value)} placeholder={zh ? '一个名字' : 'a name'} /></label>
          <label class="ms-area">{zh ? '想说的话' : 'What you want to say'}<textarea maxLength={600} value={message} onInput={(e) => setMessage(e.currentTarget.value)} /></label>
          <label>{zh ? '烟花拼出的字' : 'The fireworks spell'}<input maxLength={14} value={word} onInput={(e) => setWord(e.currentTarget.value)} placeholder={zh ? '比如：生日快乐' : 'e.g. HAPPY BDAY'} /></label>
        </div>
      )}
      {tab === 'light' && (
        <div class="ms-form">
          <div class="ms-row">
            <span>{zh ? '那晚的灯' : 'The light'}</span>
            {(['dusk', 'midnight'] as const).map((l) => (
              <button class={`ms-choice ${light === l ? 'is-on' : ''}`} onClick={() => setLight(l)}>{l === 'dusk' ? (zh ? '黄昏' : 'Dusk') : (zh ? '深夜' : 'Midnight')}</button>
            ))}
          </div>
          <label>{zh ? '一张照片' : 'A photograph'}
            <select value={photoId} onChange={(e) => setPhotoId(e.currentTarget.value)}>
              <option value="">—</option>
              {photos.map((x, i) => <option value={x.asset.id}>{x.post.title} · {i + 1}</option>)}
            </select>
          </label>
          {photoId && <img class="ms-form-photo" src={assetUrl(photos.find((x) => x.asset.id === photoId)!.asset)} alt="" />}
          <label>{zh ? '一首歌（从你的唱片架）' : 'A song (from your records)'}
            <select value={recordId} onChange={(e) => setRecordId(e.currentTarget.value)}>
              <option value="">—</option>
              {discs.map((d) => <option value={d.id}>{d.title}</option>)}
            </select>
          </label>
        </div>
      )}
      {tab === 'keep' && (
        <div class="ms-form">
          <p class="ms-note">{zh ? '保存后，这一天到来时日历会替你记得。之后也可以随时重放。' : 'Once saved, the calendar remembers the day for you, and you can replay it any time.'}</p>
          {existing.length > 0 && (
            <ul class="ms-list">
              {existing.map((m) => (
                <li key={m.id}>
                  <button onClick={() => onPlay(m)}>{KIND_ICON[m.kind]} {m.day} · {KIND_LABEL[m.kind][zh ? 0 : 1]}{m.to ? ` · ${m.to}` : ''}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <footer class="ms-foot">
        <button class="ms-primary" onClick={() => { const m = save(); if (m) onPlay(m) }}>{zh ? '现在就看一次' : 'Play it now'}</button>
        <button class="ms-ghost" onClick={() => { const m = save(); if (m) close() }}>{zh ? '先收好' : 'Save for later'}</button>
      </footer>
    </div>
  )
}
