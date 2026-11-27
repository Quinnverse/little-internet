import { useEffect, useRef, useState } from 'preact/hooks'
import { frameAtTime } from '../../../core/composition.ts'

type Particle = {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
  tx?: number
  ty?: number
  text?: boolean
}

const PALETTE = ['#ffd166', '#ff7ba9', '#8be9fd', '#b794f4', '#fff3b0', '#9bffd1']

function sampleText(text: string, width: number, height: number): { x: number; y: number }[] {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')
  if (!g) return []
  g.fillStyle = '#fff'
  g.font = `700 ${Math.floor(height * 0.42)}px system-ui, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, width / 2, height / 2)
  const data = g.getImageData(0, 0, width, height).data
  const pts: { x: number; y: number }[] = []
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      if (data[(y * width + x) * 4 + 3]! > 90) pts.push({ x, y })
    }
  }
  return pts
}

/** The outdoor ritual: a real particle sky where a wish becomes fireworks made of letters. */
export function SkyScene() {
  const zh = typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')
  const canvas = useRef<HTMLCanvasElement>(null)
  const particles = useRef<Particle[]>([])
  const frame = useRef(0)
  const wishRef = useRef(zh ? '生日快乐' : 'HAPPY BIRTHDAY')
  const celebrateAt = useRef(0)
  const [wish, setWish] = useState(zh ? '生日快乐' : 'HAPPY BIRTHDAY')
  const [blowing, setBlowing] = useState(false)
  const [count, setCount] = useState(0)

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const g = el.getContext('2d')
    if (!g) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let start = 0
    let w = 0
    let h = 0

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const r = el.getBoundingClientRect()
      w = r.width
      h = r.height
      el.width = Math.floor(w * dpr)
      el.height = Math.floor(h * dpr)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const stars = Array.from({ length: 180 }, (_, i) => ({
      x: ((i * 137.508) % 100) / 100,
      y: ((i * 61.803) % 72) / 100,
      r: 0.5 + ((i * 17) % 13) / 13,
      p: (i % 11) / 11,
    }))

    const draw = (now: number) => {
      if (!start) start = now
      const f = frameAtTime(now - start, 30)
      frame.current = f
      const sky = g.createLinearGradient(0, 0, 0, h)
      sky.addColorStop(0, '#080d2b')
      sky.addColorStop(0.48, '#2a1b5d')
      sky.addColorStop(1, '#5b2d64')
      g.fillStyle = sky
      g.fillRect(0, 0, w, h)

      g.globalCompositeOperation = 'lighter'
      stars.forEach((s) => {
        const tw = 0.45 + 0.55 * Math.sin(f * 0.05 + s.p * Math.PI * 2) ** 2
        g.fillStyle = `rgba(255,246,220,${tw.toFixed(3)})`
        g.beginPath()
        g.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2)
        g.fill()
      })
      g.globalCompositeOperation = 'source-over'

      // distant hills, drawn every frame so fireworks stay behind them
      g.fillStyle = '#121126'
      g.beginPath()
      g.moveTo(0, h)
      g.lineTo(0, h * 0.77)
      for (let x = 0; x <= w; x += 40) {
        g.lineTo(x, h * (0.76 + 0.05 * Math.sin(x * 0.011) + 0.025 * Math.sin(x * 0.031)))
      }
      g.lineTo(w, h)
      g.closePath()
      g.fill()

      const list = particles.current
      g.globalCompositeOperation = 'lighter'
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i]!
        p.life -= 1
        if (p.tx !== undefined && p.ty !== undefined) {
          p.vx += (p.tx - p.x) * 0.012
          p.vy += (p.ty - p.y) * 0.012
        } else {
          p.vy += 0.035
          p.vx *= 0.992
        }
        p.x += p.vx
        p.y += p.vy
        const a = Math.max(0, p.life / p.max)
        g.globalAlpha = a
        g.fillStyle = p.color
        g.beginPath()
        g.arc(p.x, p.y, p.size * (p.text ? 0.9 : a), 0, Math.PI * 2)
        g.fill()
        if (p.life <= 0) list.splice(i, 1)
      }
      g.globalAlpha = 1
      g.globalCompositeOperation = 'source-over'
      const elapsed = now - celebrateAt.current
      if (celebrateAt.current && elapsed > 420 && elapsed < 5600) {
        const fade = Math.min(1, (elapsed - 420) / 700) * Math.max(0, (5600 - elapsed) / 1400)
        g.save()
        g.globalAlpha = fade
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.font = `700 ${Math.min(76, Math.max(34, w * 0.072))}px "Kaiti SC", system-ui, sans-serif`
        g.shadowColor = 'rgba(255,190,230,.95)'
        g.shadowBlur = 28
        g.fillStyle = '#fff7e6'
        g.fillText(wishRef.current, w / 2, h * 0.2)
        g.restore()
      }
      if (!reduce) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  const burst = (x: number, y: number, color: string, n = 80) => {
    const list = particles.current
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2
      const speed = 1.6 + Math.random() * 3.2
      list.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 0.6, life: 60 + Math.random() * 50, max: 110, size: 1.2 + Math.random() * 1.8, color })
    }
    if (list.length > 1400) list.splice(0, list.length - 1400)
  }

  const writeWish = () => {
    const el = canvas.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const text = wish.trim().slice(0, 14)
    if (!text) return
    const pts = sampleText(text, Math.min(620, Math.floor(r.width * 0.8)), 140)
    const ox = (r.width - Math.min(620, Math.floor(r.width * 0.8))) / 2
    const oy = r.height * 0.24
    pts.slice(0, 420).forEach((p, i) => {
      particles.current.push({
        x: r.width * (0.2 + Math.random() * 0.6),
        y: r.height * (0.7 + Math.random() * 0.2),
        vx: (Math.random() - 0.5) * 2,
        vy: -Math.random() * 2,
        life: 150 + Math.random() * 70,
        max: 220,
        size: 1.1 + Math.random(),
        color: PALETTE[i % PALETTE.length]!,
        tx: ox + p.x,
        ty: oy + p.y,
        text: true,
      })
    })
    burst(r.width * 0.22, r.height * 0.36, PALETTE[1]!, 90)
    burst(r.width * 0.78, r.height * 0.42, PALETTE[2]!, 90)
    setCount((n) => n + 1)
  }

  const celebrate = () => {
    wishRef.current = wish.trim().slice(0, 14) || (zh ? '生日快乐' : 'HAPPY BIRTHDAY')
    celebrateAt.current = performance.now()
    setBlowing(true)
    const el = canvas.current
    if (el) {
      const r = el.getBoundingClientRect()
      burst(r.width / 2, r.height * 0.46, PALETTE[0]!, 140)
      burst(r.width * 0.32, r.height * 0.3, PALETTE[3]!, 110)
      burst(r.width * 0.7, r.height * 0.34, PALETTE[4]!, 110)
    }
    window.setTimeout(writeWish, 650)
    window.setTimeout(() => setBlowing(false), 3600)
  }

  return (
    <div class={`sky-scene${blowing ? ' is-celebrating' : ''}`}>
      <canvas ref={canvas} class="sky-canvas" aria-hidden="true" />
      <div class="sky-vignette" aria-hidden="true" />
      <div class="sky-cake" aria-hidden="true">
        <span class="sky-cake-plate" />
        <span class="sky-cake-stand" />
        <span class="sky-cake-body">
          <i class="cake-layer l1" /><i class="cake-layer l2" /><i class="cake-layer l3" />
          <i class="cake-deco d1" /><i class="cake-deco d2" /><i class="cake-deco d3" />
        </span>
        <span class="sky-candles">
          {[0, 1, 2, 3].map((i) => <i key={i} class={`sky-candle c${i}`}><b /></i>)}
        </span>
      </div>

      <div class="sky-console">
        <label>
          <span>{zh ? '把这句话放上天空' : 'Put this in the sky'}</span>
          <input value={wish} maxLength={14} onInput={(e) => setWish(e.currentTarget.value)} />
        </label>
        <button type="button" class="sky-go" onClick={celebrate}>{zh ? '许愿，吹蜡烛' : 'Make a wish'}</button>
        <span class="sky-count">{count > 0 ? (zh ? `已经放过 ${count} 次` : `${count} wishes lit`) : (zh ? '今天也值得庆祝' : 'Today is worth celebrating')}</span>
      </div>
    </div>
  )
}
