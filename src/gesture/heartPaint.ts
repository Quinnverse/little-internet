import { HEART_TOTAL, beat, heartScale, makeHeartParticles, particleAt, settleK, type HeartParticle } from './heart.ts'
import { heartOutline } from './patterns.ts'

/** Canvas drawing for the heart keepsake: the animation frame, the picture that is kept, and the postcard. Local only. */

let outlineCache: ReturnType<typeof heartOutline> | null = null
const outline = () => (outlineCache ??= heartOutline(96))

function heartPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  g.beginPath()
  outline().forEach((p, i) => (i === 0 ? g.moveTo(cx + p.x * r, cy - p.y * r) : g.lineTo(cx + p.x * r, cy - p.y * r)))
  g.closePath()
}

/** The small glowing glass heart: a rose body with depth, a bright core, a highlight and a halo. `glow` 0..1. */
export function paintGlassHeart(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, glow = 1): void {
  g.save()
  g.globalCompositeOperation = 'lighter'
  const halo = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.1)
  halo.addColorStop(0, `rgba(255,110,150,${0.5 * glow})`); halo.addColorStop(1, 'rgba(255,110,150,0)')
  g.fillStyle = halo; g.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4)
  g.restore()
  g.save()
  heartPath(g, cx, cy, r)
  const body = g.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r * 1.1)
  body.addColorStop(0, '#ffd0dc'); body.addColorStop(0.35, '#ff7fa0'); body.addColorStop(1, '#b02a58')
  g.fillStyle = body; g.globalAlpha = 0.95; g.fill()
  g.globalAlpha = 1
  g.lineWidth = Math.max(1, r * 0.03); g.strokeStyle = 'rgba(255,225,235,.7)'; g.stroke()
  g.clip()
  // glass: a bright curved highlight top left and a dark soft bottom
  const sheen = g.createLinearGradient(cx - r, cy - r, cx + r * 0.3, cy + r * 0.2)
  sheen.addColorStop(0, 'rgba(255,255,255,.55)'); sheen.addColorStop(0.5, 'rgba(255,255,255,.05)'); sheen.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = sheen; g.fillRect(cx - r, cy - r, r * 2, r * 2)
  const low = g.createLinearGradient(0, cy, 0, cy + r)
  low.addColorStop(0, 'rgba(60,0,30,0)'); low.addColorStop(1, 'rgba(60,0,30,.35)')
  g.fillStyle = low; g.fillRect(cx - r, cy, r * 2, r)
  g.restore()
  g.save()
  g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1.5, r * 0.045); g.lineCap = 'round'
  g.beginPath(); g.arc(cx - r * 0.42, cy - r * 0.32, r * 0.3, Math.PI * 1.1, Math.PI * 1.55); g.stroke()
  g.restore()
}

/** One frame of the animation at time `t` seconds, on a transparent canvas of `size` px. */
export function paintHeartFrame(g: CanvasRenderingContext2D, size: number, t: number, ps: readonly HeartParticle[], reduced = false): void {
  g.clearRect(0, 0, size, size)
  const c = size / 2, R = size * 0.3
  const scale = heartScale(t) * beat(t, reduced)
  g.save()
  g.globalCompositeOperation = 'lighter'
  for (const p of ps) {
    const q = particleAt(p, t)
    if (q.alpha <= 0.01) continue
    const x = c + q.x * R * scale, y = c - q.y * R * scale
    const rad = Math.max(1.2, p.size * size * 0.006)
    const b = g.createRadialGradient(x, y, 0, x, y, rad * 3)
    b.addColorStop(0, `hsla(${p.hue},100%,80%,${0.9 * q.alpha})`); b.addColorStop(0.4, `hsla(${p.hue},100%,62%,${0.35 * q.alpha})`); b.addColorStop(1, `hsla(${p.hue},100%,60%,0)`)
    g.fillStyle = b; g.beginPath(); g.arc(x, y, rad * 3, 0, 7); g.fill()
  }
  g.restore()
  const k = settleK(t)
  if (k > 0.001) {
    g.save()
    g.globalAlpha = k
    paintGlassHeart(g, c, c + size * 0.01, R * heartScale(t) * beat(t, reduced) * 1.02, 0.5 + 0.5 * k)
    g.restore()
  }
}

export function newHeartParticles(count = 260): HeartParticle[] {
  return makeHeartParticles(count)
}

/** The picture that is kept: the glass heart, resting, on a quiet night. */
export function paintHeartCard(g: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = g.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#0b0d26'); bg.addColorStop(1, '#2a1633')
  g.fillStyle = bg; g.fillRect(0, 0, w, h)
  let s = 11
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,244,220,${0.2 + r() * 0.6})`; g.beginPath(); g.arc(r() * w, r() * h, 0.5 + r() * 1.2, 0, 7); g.fill() }
  paintGlassHeart(g, w / 2, h / 2, Math.min(w, h) * 0.26, 1)
}

function wrap(g: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  for (const para of text.split(/\n/)) {
    let line = ''
    for (const word of para.split(/(\s+)/)) {
      if (g.measureText(line + word).width > maxWidth && line) { lines.push(line.trim()); line = word.trimStart() } else line += word
      // very long words (and text without spaces, such as Chinese) are broken by character
      while (g.measureText(line).width > maxWidth && line.length > 1) {
        let k = line.length - 1
        while (k > 1 && g.measureText(line.slice(0, k)).width > maxWidth) k--
        lines.push(line.slice(0, k)); line = line.slice(k)
      }
    }
    lines.push(line.trim())
  }
  return lines.filter((l, i) => l || i < lines.length - 1)
}

/** A postcard: the heart on the left, a stamp and a few handwritten lines on the right. */
export function paintPostcard(g: CanvasRenderingContext2D, cw: number, ch: number, o: { message: string; date: string; from: string; zh?: boolean }): void {
  // Drawn on a 1200 x 800 sheet whatever the canvas size, so the preview and the kept picture are the same card.
  g.save()
  g.scale(cw / 1200, ch / 800)
  const w = 1200, h = 800
  g.fillStyle = '#f3ead4'; g.fillRect(0, 0, w, h)
  let s = 5
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(120,90,50,${r() * 0.05})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1) }
  g.strokeStyle = 'rgba(150,110,70,.55)'; g.lineWidth = 3; g.strokeRect(24, 24, w - 48, h - 48)
  // the picture
  const pw = w * 0.42, ph = h - 120, px = 60, py = 60
  g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip()
  g.translate(px, py); paintHeartCard(g, pw, ph); g.restore()
  g.strokeStyle = '#fffaf0'; g.lineWidth = 10; g.strokeRect(px, py, pw, ph)
  // the divider and the writing lines
  const tx = px + pw + 60, tw = w - tx - 70
  g.strokeStyle = 'rgba(120,90,60,.5)'; g.lineWidth = 2
  g.beginPath(); g.moveTo(tx - 30, 70); g.lineTo(tx - 30, h - 70); g.stroke()
  g.fillStyle = '#3d2a1a'
  g.font = `italic ${Math.round(h * 0.055)}px "Georgia", "Times New Roman", "Songti SC", serif`
  g.textBaseline = 'alphabetic'
  const lines = wrap(g, o.message.trim() || (o.zh ? '想你' : 'Thinking of you'), tw).slice(0, 5)
  const lh = Math.round(h * 0.085)
  const y0 = 285
  for (let i = 0; i < 5; i++) {
    g.strokeStyle = 'rgba(120,90,60,.28)'; g.lineWidth = 1.5
    g.beginPath(); g.moveTo(tx, y0 + i * lh + 12); g.lineTo(tx + tw, y0 + i * lh + 12); g.stroke()
  }
  lines.forEach((l, i) => g.fillText(l, tx + 4, y0 + i * lh))
  // the stamp
  const sx = w - 170, sy = 62, sw = 100, sh = 120
  g.fillStyle = '#fff8e8'; g.fillRect(sx, sy, sw, sh)
  g.strokeStyle = 'rgba(150,110,70,.8)'; g.setLineDash([6, 4]); g.lineWidth = 3; g.strokeRect(sx, sy, sw, sh); g.setLineDash([])
  paintGlassHeart(g, sx + sw / 2, sy + sh / 2 - 6, 28, 0.5)
  g.fillStyle = 'rgba(70,45,25,.8)'; g.font = `${Math.round(h * 0.03)}px "Georgia", serif`; g.textAlign = 'center'
  g.fillText(o.date, sx + sw / 2, sy + sh - 8)
  g.textAlign = 'left'
  g.fillStyle = '#5a3f28'; g.font = `italic ${Math.round(h * 0.04)}px "Georgia", "Songti SC", serif`
  g.fillText(`— ${o.from}`.slice(0, 40), tx + 4, h - 80)
  g.restore()
}

export { HEART_TOTAL }
