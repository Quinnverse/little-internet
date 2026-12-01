import { TEX } from './textures.generated.ts'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { FloorId, WallId } from '../core/room.ts'

export const WALL_COLORS: Record<WallId, string> = {
  cream: '#e7dac2',
  sage: '#a8a794',
  blush: '#d7bab0',
  sky: '#abc1cd',
  plum: '#a49aac',
}

export const WALL_SWATCH = WALL_COLORS

export const FLOOR_SWATCH: Record<FloorId, string> = {
  oak: '#b8844f',
  walnut: '#63412c',
  tile: '#d3ccbd',
  checker: '#82958a',
}

export function mat(color: string | number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.02, ...opts })
}

/** Rounded box. Rounding gives the toy-like, hand-made look of a miniature. */
export function box(
  w: number,
  h: number,
  d: number,
  color: string | number,
  radius = 0.025,
  opts: Partial<THREE.MeshStandardMaterialParameters> = {},
): THREE.Mesh {
  const r = Math.min(radius, w / 2.01, h / 2.01, d / 2.01)
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat(color, opts))
  m.castShadow = true
  m.receiveShadow = true
  return m
}

export function cyl(rt: number, rb: number, h: number, color: string | number, seg = 24): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color))
  m.castShadow = true
  m.receiveShadow = true
  return m
}

export function ball(r: number, color: string | number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(color, opts))
  m.castShadow = true
  m.receiveShadow = true
  return m
}

export function place<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z)
  return o
}

function canvasTex(draw: (g: CanvasRenderingContext2D, s: number) => void, repeat: number, soften = 0): THREE.CanvasTexture {
  const s = 512
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  draw(g, s)
  if (soften > 0) {
    // Drawn lines at 512px tile into a 3m floor at three repeats: every stroke ends up one texel wide
    // on screen, which is why hand-drawn seams read as vector lines rather than as a photograph.
    // Compositing a blurred copy back over itself pulls the edges into the grain without erasing them.
    const tmp = document.createElement('canvas')
    tmp.width = tmp.height = s
    const tg = tmp.getContext('2d')!
    tg.filter = `blur(${Math.round(soften * 2.4)}px)`
    tg.drawImage(c, 0, 0)
    g.globalAlpha = soften
    g.drawImage(tmp, 0, 0)
    g.globalAlpha = 1
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 8
  return t
}

let wallpaperMap: THREE.CanvasTexture | undefined

/**
 * A papered wall, not a plaster one. The photographed plaster tile read as bare concrete from across a
 * six-metre room: grey, blotchy, and with no sign that anyone had ever chosen it. This is a quiet striped
 * paper — white enough that the wall colour still owns the tone, with a thin seam every 17 cm and a
 * scattered sprig so the surface has a scale the eye can hold on to.
 */
export function wallpaperTex(): THREE.Texture {
  if (wallpaperMap) return wallpaperMap
  wallpaperMap = canvasTex((g, s) => {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, s, s)
    // Two shafts per 32px: a warm half and a shade half, the way a stripe paper is printed.
    for (let x = 0; x < s; x += 32) {
      g.fillStyle = 'rgba(255, 244, 222, 0.55)'
      g.fillRect(x, 0, 15, s)
      g.fillStyle = 'rgba(126, 102, 74, 0.045)'
      g.fillRect(x + 15, 0, 1, s)
      g.fillStyle = 'rgba(255, 255, 255, 0.5)'
      g.fillRect(x + 16, 0, 16, s)
    }
    // A sprig on the stripe, every other row, so the repeat does not read as a barcode.
    g.fillStyle = 'rgba(138, 110, 78, 0.055)'
    for (let x = 8; x < s; x += 64) {
      for (let y = 16; y < s; y += 64) {
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2
          g.beginPath()
          g.ellipse(x + Math.cos(a) * 4.2, y + Math.sin(a) * 4.2, 2.5, 1.5, a, 0, Math.PI * 2)
          g.fill()
        }
        g.beginPath()
        g.arc(x, y, 1.4, 0, Math.PI * 2)
        g.fill()
      }
    }
    // Paper tooth: sparse, faint, so a close-up has grain without the wall looking dirty.
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * s, y = Math.random() * s
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(120,96,70,0.035)'
      g.fillRect(x, y, 1.2, 1.2)
    }
  }, 1)
  wallpaperMap.userData.roomOwned = true
  return wallpaperMap
}

const photoCache = new Map<string, THREE.Texture>()
/**
 * Polyhaven CC0 surfaces, inlined as data URIs in `textures.generated.ts`. They ship inside the room
 * bundle, so an exported single-file site keeps its floor and walls instead of falling back to flat
 * colour. Grayscale maps must not be tagged sRGB or the roughness arrives the wrong way round.
 */
export function photoTex(key: keyof typeof TEX, srgb = false): THREE.Texture {
  const hit = photoCache.get(key)
  if (hit) return hit
  const t = new THREE.TextureLoader().load(TEX[key])
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = 8
  t.userData.roomOwned = true
  photoCache.set(key, t)
  return t
}

const softCache = new Map<string, THREE.Texture>()

/**
 * The 1k plaster photograph is honest at 20 cm and noisy at 2 m: from across the room the speckle
 * reads as dirty concrete. This redraws it through a canvas with a blur + contrast trim so the wall
 * becomes a smooth matte with a hint of tooth, the way the rooms in the reference footage look.
 */
export function softenTex(key: keyof typeof TEX, blur: number, contrast = 1, brightness = 1): THREE.Texture {
  const id = `soft:${key}:${blur}:${contrast}:${brightness}`
  const hit = softCache.get(id)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const t = new THREE.CanvasTexture(canvas)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = /_nor$/.test(key) ? THREE.NoColorSpace : THREE.SRGBColorSpace
  t.anisotropy = 8
  t.userData.roomOwned = true
  const img = new Image()
  img.onload = () => {
    const g = canvas.getContext('2d')!
    g.filter = `blur(${blur}px) contrast(${contrast}) brightness(${brightness})`
    g.drawImage(img, 0, 0, 512, 512)
    t.needsUpdate = true
  }
  img.src = TEX[key]
  softCache.set(id, t)
  return t
}

/** Floor surface drawn on a canvas, so there are no image files to ship. */
export function floorTexture(id: FloorId): THREE.CanvasTexture {
  if (id === 'checker') {
    return canvasTex((g, s) => {
      const n = 4
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          g.fillStyle = (x + y) % 2 ? '#7f9788' : '#e7dfd0'
          g.fillRect((x * s) / n, (y * s) / n, s / n, s / n)
        }
    }, 3)
  }
  if (id === 'tile') {
    return canvasTex((g, s) => {
      g.fillStyle = '#e1dbcd'
      g.fillRect(0, 0, s, s)
      g.strokeStyle = '#bdb6a6'
      g.lineWidth = 6
      for (let i = 0; i <= 2; i++) {
        g.strokeRect((i * s) / 2 - 3, -3, s / 2, s + 6)
        g.strokeRect(-3, (i * s) / 2 - 3, s + 6, s / 2)
      }
    }, 3)
  }
  const base = id === 'oak' ? [198, 146, 90] : [120, 80, 52]
  return canvasTex((g, s) => {
    const planks = 6
    const ph = s / planks
    for (let i = 0; i < planks; i++) {
      // Per-board tint rather than the same fill shifted a little: real floors drift in hue.
      const dv = ((i * 37) % 13) - 6
      const dh = ((i * 61) % 9) - 4
      g.fillStyle = `rgb(${base[0]! + dv * 3 + dh},${base[1]! + dv * 2},${base[2]! + dv * 2 - dh})`
      g.fillRect(0, i * ph, s, ph)

      // grain: long wobbling fibres, in bunches, so the boards read as cut timber
      for (let k = 0; k < 26; k++) {
        const y0 = i * ph + ((k * 29 + i * 17) % (ph - 4)) + 2
        g.strokeStyle = k % 3 === 0 ? 'rgba(74,42,16,.10)' : 'rgba(255,226,186,.07)'
        g.lineWidth = k % 3 === 0 ? 1.6 : 1
        g.beginPath()
        g.moveTo(0, y0)
        for (let x = 0; x <= s; x += s / 8) g.lineTo(x, y0 + Math.sin((x / s) * 6.2 + i * 2.1 + k) * 1.7)
        g.stroke()
      }
      // one knot per board at most, mostly near the joint where it would fall in real stock
      if (i % 2 === 0) {
        const kx = ((i * 137) % 7) * (s / 7) + 20
        const ky = i * ph + ph * 0.55
        for (let r = 3; r < 12; r += 2.2) {
          g.strokeStyle = `rgba(70,38,14,${0.16 - r * 0.008})`
          g.lineWidth = 1.2
          g.beginPath()
          g.ellipse(kx, ky, r * 1.9, r, 0.25, 0, Math.PI * 2)
          g.stroke()
        }
      }

      // bevel: a lit lip on the top edge, a contact shadow under the bottom one. The shadows are
      // gradients rather than bands — a crisp 2px band was reading as a drawn black line once the
      // texture was repeated across the floor.
      g.fillStyle = 'rgba(255,238,210,.14)'
      g.fillRect(0, i * ph + 1, s, 2.4)
      const under = g.createLinearGradient(0, i * ph + 3, 0, i * ph + 9)
      under.addColorStop(0, 'rgba(52,28,10,.30)')
      under.addColorStop(1, 'rgba(52,28,10,0)')
      g.fillStyle = under
      g.fillRect(0, i * ph + 3, s, 6)
      const over = g.createLinearGradient(0, (i + 1) * ph - 9, 0, (i + 1) * ph - 1)
      over.addColorStop(0, 'rgba(38,18,5,0)')
      over.addColorStop(1, 'rgba(38,18,5,.34)')
      g.fillStyle = over
      g.fillRect(0, (i + 1) * ph - 9, s, 8)

      // butt joint
      const jx = (((i * 97) % 5) + 1) * (s / 6)
      g.fillStyle = 'rgba(40,20,6,.26)'
      g.fillRect(jx, i * ph, 2.2, ph)
      g.fillStyle = 'rgba(255,236,205,.10)'
      g.fillRect(jx + 2.2, i * ph, 1.2, ph)
    }
    // dust and wear, tighter in the seams
    for (let i = 0; i < 5200; i++) {
      const x = Math.random() * s
      const y = Math.random() * s
      g.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 40},${Math.random() > 0.5 ? 226 : 26},${Math.random() > 0.5 ? 200 : 12},.035)`
      g.fillRect(x, y, 1.6, 1.2)
    }
  }, 3, 0.34)
}

/** Roughness companion for the floor: seams and grain catch the light differently from the boards. */
export function floorRoughness(id: FloorId): THREE.CanvasTexture {
  const s = 512
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  g.fillStyle = '#b4b4b4'
  g.fillRect(0, 0, s, s)
  const planks = id === 'oak' || id === 'walnut' ? 6 : 2
  const ph = s / planks
  for (let i = 0; i < planks; i++) {
    g.fillStyle = `rgba(${150 + (i % 3) * 22},${150 + (i % 3) * 22},${150 + (i % 3) * 22},1)`
    g.fillRect(0, i * ph, s, ph * 0.9)
    g.fillStyle = 'rgba(90,90,90,.9)'
    g.fillRect(0, i * ph + ph * 0.9, s, ph * 0.1)
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(60,60,60,.06)'
    g.fillRect(Math.random() * s, Math.random() * s, 2, 1)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(3, 3)
  t.anisotropy = 8
  return t
}

/** A soft rounded-square sprite used as a blob shadow and hotspot glow. */
export function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Text (such as the entry title) or an image drawn on a small canvas texture. */
export function labelTexture(lines: string[], bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 192
  const g = c.getContext('2d')!
  g.fillStyle = bg
  g.fillRect(0, 0, 256, 192)
  g.fillStyle = fg
  g.font = '600 26px system-ui, "PingFang SC", "Noto Sans CJK SC", sans-serif'
  g.textAlign = 'center'
  lines.slice(0, 3).forEach((l, i) => g.fillText(l.slice(0, 11), 128, 70 + i * 34))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}


/**
 * Painted-paper wall. The previous version dropped a sprig motif every six centimetres, which at camera
 * distance turned into the dashed mush you see in a generated texture. This one is built the other way
 * round: it is a plaster surface first (mottle, roller streaks, grain) and a very quiet print second,
 * with the motif spaced at roughly thirty centimetres and roughly half the contrast.
 */
export function plasterWallpaper(){
  return canvasTex((g,size)=>{
    g.fillStyle='#fbf7ef';g.fillRect(0,0,size,size)
    // large soft mottle: uneven paint absorption
    for(let i=0;i<150;i++){
      const x=Math.random()*size,y=Math.random()*size,r=90+Math.random()*260
      const grd=g.createRadialGradient(x,y,0,x,y,r)
      const dark=Math.random()>0.45
      grd.addColorStop(0,`rgba(${dark?176:255},${dark?166:250},${dark?146:236},.02)`)
      grd.addColorStop(1,'rgba(0,0,0,0)')
      g.fillStyle=grd;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
    }
    // roller streaks, faintly vertical
    for(let i=0;i<20;i++){
      const x=Math.random()*size,w=40+Math.random()*140
      g.fillStyle=`rgba(196,186,166,${0.005+Math.random()*0.007})`
      g.fillRect(x,0,w,size)
    }
    // Paper grain. 7000 specks on a 2.3 m tile averaged out to uniform sandpaper, which the eye
    // reads as noise rather than as a wall; fewer, softer specks plus the mottle carry the texture.
    for(let i=0;i<2400;i++){
      const x=Math.random()*size,y=Math.random()*size
      g.fillStyle=`rgba(${168+Math.random()*44},${158+Math.random()*44},${138+Math.random()*44},.022)`
      g.fillRect(x,y,2.2,2.2)
    }
    // quiet sprig print, half drop, ~30 cm apart given the shader's 1.19 m tile
    const step=192
    for(let row=-1;row<6;row++)for(let col=-1;col<6;col++){
      const x=col*step+(row%2)*step/2,y=row*step
      g.save();g.translate(x,y);g.rotate(((row+col)%3-1)*.22);g.scale(1.45,1.45)
      g.strokeStyle='rgba(199,191,168,.17)';g.lineWidth=.9
      g.beginPath();g.moveTo(-3,14);g.bezierCurveTo(6,6,-4,-2,4,-11);g.stroke()
      for(let j=0;j<4;j++){
        const side=j%2?-1:1
        g.fillStyle=j%2?'rgba(212,206,184,.13)':'rgba(190,195,170,.12)'
        g.beginPath();g.ellipse(side*3,9-j*4,3.2,1.2,side*-.65,0,Math.PI*2);g.fill()
      }
      g.fillStyle='rgba(206,178,166,.10)'
      for(let j=0;j<4;j++){const a=j*Math.PI/2+.4;g.beginPath();g.ellipse(3.6+1.5*Math.cos(a),-9+1.5*Math.sin(a),1.3,1,a,0,Math.PI*2);g.fill()}
      g.restore()
    }
  },1)
}
/** Linen weave: fine crossing threads plus slubs, near white so it only tints what it covers. */
export function weaveTexture(): THREE.CanvasTexture {
  const s = 256
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  g.fillStyle = '#f6f0e7'
  g.fillRect(0, 0, s, s)
  // Threads, not a chequerboard: one pixel line every 8px, warp lighter than weft.
  for (let i = 0; i < s; i += 8) {
    g.fillStyle = 'rgba(255,253,246,.30)'
    g.fillRect(0, i, s, 1)
    g.fillStyle = 'rgba(196,180,160,.22)'
    g.fillRect(0, i + 1, s, 1)
    g.fillStyle = 'rgba(255,252,244,.20)'
    g.fillRect(i, 0, 1, s)
    g.fillStyle = 'rgba(186,170,150,.16)'
    g.fillRect(i + 1, 0, 1, s)
  }
  // slubs and stray fibres break the regularity
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * s
    const y = Math.random() * s
    g.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,250,.20)' : 'rgba(150,134,116,.13)'
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + 4 + Math.random() * 16, y + (Math.random() - 0.5) * 1.6)
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

/** Fine timber grain for the modelled furniture, which otherwise renders as flat painted wood. */
export function woodDetailTexture(): THREE.CanvasTexture {
  const s = 512
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  g.fillStyle = '#f6efe4'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 140; i++) {
    const y = Math.random() * s
    const amp = 1 + Math.random() * 3
    g.strokeStyle = Math.random() > 0.4 ? 'rgba(120,86,56,.10)' : 'rgba(255,246,228,.10)'
    g.lineWidth = 0.8 + Math.random() * 1.6
    g.beginPath()
    for (let x = 0; x <= s; x += s / 10) g.lineTo(x, y + Math.sin(x / s * 8.4 + i) * amp)
    g.stroke()
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 120},${Math.random() > 0.5 ? 246 : 88},${Math.random() > 0.5 ? 226 : 60},.05)`
    g.fillRect(Math.random() * s, Math.random() * s, 2, 1)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}
