import { wetEdge, type Droplets, type FogField } from './fog.ts'

/**
 * Draws the foggy window onto a 2D canvas: the view behind the glass (a real capture of the room, or a drawn night when there
 * is none), a blurred frosted layer with grain and standing beads that is cut away where the glass has been wiped, a faint wet
 * edge around the wiped places, and the running drops. All local canvas work; nothing leaves the page.
 */

function seeded(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}

function make(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

/** A night with something in it: sky, moon, stars, three ridges, a lawn and a few warm lights for the blur to smear. */
export function drawNight(g: CanvasRenderingContext2D, w: number, h: number): void {
  const r = seeded(7)
  const sky = g.createLinearGradient(0, 0, 0, h * 0.7)
  sky.addColorStop(0, '#080c26'); sky.addColorStop(0.55, '#2c2655'); sky.addColorStop(1, '#a56a82')
  g.fillStyle = sky; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 160; i++) {
    const y = r() * h * 0.55
    g.fillStyle = `rgba(255,244,220,${0.25 + r() * 0.6})`
    g.beginPath(); g.arc(r() * w, y, 0.5 + r() * 1.3, 0, 7); g.fill()
  }
  const mx = w * 0.74, my = h * 0.2
  const halo = g.createRadialGradient(mx, my, 0, mx, my, h * 0.28)
  halo.addColorStop(0, 'rgba(255,238,200,.55)'); halo.addColorStop(1, 'rgba(255,238,200,0)')
  g.fillStyle = halo; g.fillRect(0, 0, w, h)
  g.fillStyle = '#fff3d6'; g.beginPath(); g.arc(mx, my, h * 0.035, 0, 7); g.fill()
  const ridge = (base: number, amp: number, col: string, seed: number) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, h)
    for (let x = 0; x <= w; x += w / 60) g.lineTo(x, h * base + Math.sin(x / (w * 0.09) + seed) * h * amp + Math.sin(x / (w * 0.031) + seed * 2) * h * amp * 0.35)
    g.lineTo(w, h); g.closePath(); g.fill()
  }
  ridge(0.6, 0.05, '#24244a', 1); ridge(0.68, 0.04, '#171a38', 3); ridge(0.76, 0.03, '#0e1128', 5)
  const lawn = g.createLinearGradient(0, h * 0.78, 0, h)
  lawn.addColorStop(0, '#16231f'); lawn.addColorStop(1, '#0a1210')
  g.fillStyle = lawn; g.fillRect(0, h * 0.8, w, h * 0.2)
  for (let i = 0; i < 9; i++) {
    const x = w * (0.08 + r() * 0.84), y = h * (0.66 + r() * 0.22), rad = 6 + r() * 14
    const l = g.createRadialGradient(x, y, 0, x, y, rad * 2.2)
    l.addColorStop(0, 'rgba(255,205,120,.95)'); l.addColorStop(0.35, 'rgba(255,170,80,.4)'); l.addColorStop(1, 'rgba(255,170,80,0)')
    g.fillStyle = l; g.beginPath(); g.arc(x, y, rad * 2.2, 0, 7); g.fill()
  }
}

function drawCover(g: CanvasRenderingContext2D, img: CanvasImageSource, iw: number, ih: number, w: number, h: number): void {
  const k = Math.max(w / iw, h / ih)
  g.drawImage(img, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k)
}

/** A cheap blur that works everywhere (no ctx.filter): shrink a lot, and stretch back with smoothing, twice. */
function blur(src: HTMLCanvasElement, w: number, h: number, passes: number[]): HTMLCanvasElement {
  let cur = src
  for (const f of passes) {
    const small = make(w / f, h / f)
    const sg = small.getContext('2d')!
    sg.imageSmoothingQuality = 'high'
    sg.drawImage(cur, 0, 0, small.width, small.height)
    const big = make(w, h)
    const bg = big.getContext('2d')!
    bg.imageSmoothingQuality = 'high'
    bg.drawImage(small, 0, 0, w, h)
    cur = big
  }
  return cur
}

export class FogScene {
  readonly canvas: HTMLCanvasElement
  private g: CanvasRenderingContext2D
  private w = 0
  private h = 0
  private image: HTMLImageElement | null = null
  private sharp: HTMLCanvasElement | null = null
  private frost: HTMLCanvasElement | null = null
  private mask: HTMLCanvasElement | null = null
  private edge: HTMLCanvasElement | null = null
  private tmp: HTMLCanvasElement | null = null
  private maskData: ImageData | null = null
  private edgeData: ImageData | null = null
  private lastVersion = -1

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.g = canvas.getContext('2d', { alpha: false })!
  }

  /** Resizes the canvas (pixels) and rebuilds what is drawn behind and in the fog. */
  resize(w: number, h: number): void {
    w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h))
    if (w === this.w && h === this.h && this.sharp) return
    this.w = w; this.h = h
    this.canvas.width = w; this.canvas.height = h
    this.rebuild()
  }

  /** A real picture of the view (from the room) to put behind the glass, or null for the drawn night. */
  setBackdrop(img: HTMLImageElement | null): void {
    this.image = img
    if (this.w) this.rebuild()
  }

  private rebuild(): void {
    const { w, h } = this
    const sharp = make(w, h)
    const sg = sharp.getContext('2d')!
    if (this.image && this.image.naturalWidth) drawCover(sg, this.image, this.image.naturalWidth, this.image.naturalHeight, w, h)
    else drawNight(sg, w, h)
    this.sharp = sharp

    // The frosted layer: the same view, smeared, lightened and tinted like wet glass, with fine grain and standing beads.
    const frost = blur(sharp, w, h, [14, 7])
    const fg = frost.getContext('2d')!
    fg.fillStyle = 'rgba(208,222,238,.34)'; fg.fillRect(0, 0, w, h)
    const veil = fg.createLinearGradient(0, 0, 0, h)
    veil.addColorStop(0, 'rgba(255,255,255,.05)'); veil.addColorStop(1, 'rgba(180,200,225,.16)')
    fg.fillStyle = veil; fg.fillRect(0, 0, w, h)
    const r = seeded(21)
    const grain = make(128, 128)
    const gg = grain.getContext('2d')!
    const gi = gg.createImageData(128, 128)
    for (let i = 0; i < gi.data.length; i += 4) { const v = r() < 0.5 ? 255 : 90; gi.data[i] = gi.data[i + 1] = gi.data[i + 2] = v; gi.data[i + 3] = 6 + r() * 16 }
    gg.putImageData(gi, 0, 0)
    fg.fillStyle = fg.createPattern(grain, 'repeat')!
    fg.fillRect(0, 0, w, h)
    const beads = Math.round((w * h) / 2400)
    for (let i = 0; i < beads; i++) {
      const x = r() * w, y = r() * h, rad = 0.8 + r() * r() * 3.2
      const b = fg.createRadialGradient(x - rad * 0.3, y - rad * 0.35, 0, x, y, rad)
      b.addColorStop(0, 'rgba(255,255,255,.75)'); b.addColorStop(0.5, 'rgba(210,225,240,.22)'); b.addColorStop(1, 'rgba(40,55,80,.28)')
      fg.fillStyle = b; fg.beginPath(); fg.arc(x, y, rad, 0, 7); fg.fill()
    }
    this.frost = frost
    this.tmp = make(w, h)
    this.mask = null; this.edge = null; this.lastVersion = -1
  }

  /**
   * Draws everything. `cursor` is a ring shown where a keyboard or a hand is pointing (left out of photographs).
   * Returns false when nothing had changed and nothing was drawn.
   */
  render(field: FogField, drops: Droplets | null, cursor: { x: number; y: number; down: boolean } | null, force = false): boolean {
    if (!this.sharp || !this.frost || !this.tmp) return false
    if (!force && field.version === this.lastVersion && !drops?.drops.length && !cursor) return false
    this.lastVersion = field.version
    const { w, h, g } = this
    if (!this.mask || this.mask.width !== field.w || this.mask.height !== field.h) {
      this.mask = make(field.w, field.h); this.edge = make(field.w, field.h)
      this.maskData = this.mask.getContext('2d')!.createImageData(field.w, field.h)
      this.edgeData = this.edge.getContext('2d')!.createImageData(field.w, field.h)
    }
    const md = this.maskData!, ed = this.edgeData!
    for (let i = 0; i < field.clarity.length; i++) {
      const c = field.clarity[i]!
      const o = i * 4
      md.data[o] = md.data[o + 1] = md.data[o + 2] = 255
      md.data[o + 3] = Math.round((1 - c) * 255)
      ed.data[o] = 238; ed.data[o + 1] = 247; ed.data[o + 2] = 255
      ed.data[o + 3] = Math.round(wetEdge(c) * 120)
    }
    this.mask.getContext('2d')!.putImageData(md, 0, 0)
    this.edge!.getContext('2d')!.putImageData(ed, 0, 0)

    g.globalCompositeOperation = 'source-over'
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'
    g.drawImage(this.sharp, 0, 0)
    const t = this.tmp.getContext('2d')!
    t.imageSmoothingEnabled = true; t.imageSmoothingQuality = 'high'
    t.globalCompositeOperation = 'copy'
    t.drawImage(this.frost, 0, 0)
    t.globalCompositeOperation = 'destination-in'
    t.drawImage(this.mask, 0, 0, w, h)
    t.globalCompositeOperation = 'source-over'
    g.drawImage(this.tmp, 0, 0)
    g.drawImage(this.edge!, 0, 0, w, h)

    if (drops) {
      const sx = w / field.w, sy = h / field.h
      for (const d of drops.drops) {
        const x = d.x * sx, y = d.y * sy, rad = Math.max(2, d.r * sx * 1.5)
        const b = g.createRadialGradient(x - rad * 0.3, y - rad * 0.35, 0, x, y, rad)
        b.addColorStop(0, 'rgba(255,255,255,.95)'); b.addColorStop(0.55, 'rgba(200,220,240,.35)'); b.addColorStop(1, 'rgba(30,45,70,.45)')
        g.fillStyle = b; g.beginPath(); g.ellipse(x, y, rad * 0.85, rad * 1.2, 0, 0, 7); g.fill()
      }
    }
    if (cursor) {
      const sx = w / field.w, sy = h / field.h
      g.strokeStyle = cursor.down ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.6)'
      g.lineWidth = 2
      g.beginPath(); g.arc(cursor.x * sx, cursor.y * sy, cursor.down ? 14 : 18, 0, 7); g.stroke()
    }
    return true
  }

  /** A photograph of the glass as it is now, without the cursor. */
  photo(field: FogField, drops: Droplets | null, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<Blob | null> {
    this.render(field, drops, null, true)
    return new Promise((resolve) => this.canvas.toBlob(resolve, type, 0.92))
  }
}
