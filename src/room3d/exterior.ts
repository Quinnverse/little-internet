import * as THREE from 'three'
import type { House, WallId } from '../core/room.ts'
import { ball, box, cyl, mat, WALL_COLORS } from './materials.ts'

export type Exterior = {
  group: THREE.Group
  doorPivot: THREE.Group
  /** Where the doorbell is (world), for the hotspot and the ring effect. */
  bell: THREE.Vector3
  /** Where the pet waits for visitors. */
  petSpot: THREE.Vector3
  doorway: THREE.Vector3
  lamps: THREE.PointLight[]
  /** Where the mailbox is (world). */
  mailbox?: THREE.Vector3
}

const DOOR_W = 1.0
const DOOR_H = 1.95
const BODY_W = 5.4
const BODY_H = 2.9

/* ---------------------------------------------------------------- painted textures */

function painted(draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1): THREE.CanvasTexture {
  const s = 256
  const c = document.createElement('canvas')
  c.width = c.height = s
  draw(c.getContext('2d')!, s)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 4
  return t
}

let grassTex: THREE.CanvasTexture | undefined
function grassTexture() {
  if (grassTex) return grassTex
  grassTex = painted((g, s) => {
    g.fillStyle = '#6f9757'
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < 120; i++) {
      const x = Math.random() * s
      const y = Math.random() * s
      const r = 8 + Math.random() * 34
      const grad = g.createRadialGradient(x, y, 0, x, y, r)
      grad.addColorStop(0, Math.random() > 0.45 ? 'rgba(126,166,92,.22)' : 'rgba(88,124,68,.20)')
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = grad
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * s
      const y = Math.random() * s
      g.strokeStyle = Math.random() > 0.5 ? 'rgba(150,186,110,.35)' : 'rgba(64,94,48,.30)'
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (Math.random() - 0.5) * 2, y - 2 - Math.random() * 3)
      g.stroke()
    }
  }, 26)
  return grassTex
}

let shingleTex: THREE.CanvasTexture | undefined
function shingleTexture() {
  if (shingleTex) return shingleTex
  shingleTex = painted((g, s) => {
    g.fillStyle = '#8f4a34'
    g.fillRect(0, 0, s, s)
    const rows = 7
    const rh = s / rows
    for (let r = 0; r < rows; r++) {
      const cols = 6
      const cw = s / cols
      for (let c = 0; c < cols; c++) {
        const off = (r % 2) * cw * 0.5
        const x = c * cw + off
        const j = ((r * 7 + c * 13) % 9) - 4
        g.fillStyle = `rgb(${150 + j * 4},${78 + j * 3},${54 + j * 3})`
        g.beginPath()
        g.roundRect(x + 1, r * rh + 1, cw - 2, rh - 2, 3)
        g.fill()
        g.fillStyle = 'rgba(255,220,190,.10)'
        g.fillRect(x + 2, r * rh + 1, cw - 4, 1.5)
        g.fillStyle = 'rgba(60,24,16,.35)'
        g.fillRect(x + 1, r * rh + rh - 2.5, cw - 2, 2)
      }
    }
  }, 3)
  return shingleTex
}

let stoneTex: THREE.CanvasTexture | undefined
function stoneTexture() {
  if (stoneTex) return stoneTex
  stoneTex = painted((g, s) => {
    g.fillStyle = '#b9b2a2'
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < 900; i++) {
      const v = 150 + Math.random() * 70
      g.fillStyle = `rgba(${v},${v - 6},${v - 18},.5)`
      g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1 + Math.random() * 2)
    }
  }, 2)
  return stoneTex
}

let sidingTex: THREE.CanvasTexture | undefined
function sidingTexture() {
  if (sidingTex) return sidingTex
  sidingTex = painted((g, s) => {
    g.fillStyle = '#f4ead8'
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < 8; i++) {
      const y = (i * s) / 8
      g.fillStyle = 'rgba(255,255,255,.25)'
      g.fillRect(0, y + 1, s, 2)
      g.fillStyle = 'rgba(120,98,74,.22)'
      g.fillRect(0, y + 3, s, 1.5)
    }
    for (let i = 0; i < 700; i++) {
      g.fillStyle = `rgba(150,126,96,${Math.random() * 0.05})`
      g.fillRect(Math.random() * s, Math.random() * s, 2, 1)
    }
  }, 1)
  return sidingTex
}

/** The warm room behind a window: a lamp, a shelf, a plant, and no white rectangle. */
let windowTex: THREE.CanvasTexture | undefined
function windowInteriorTexture() {
  if (windowTex) return windowTex
  const s = 256
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  const sky = g.createLinearGradient(0, 0, 0, s)
  sky.addColorStop(0, '#8a3f22')
  sky.addColorStop(0.18, '#c9713a')
  sky.addColorStop(0.55, '#f2a95f')
  sky.addColorStop(1, '#ffd49a')
  g.fillStyle = sky
  g.fillRect(0, 0, s, s)
  // a lamp glow in the upper left, the way a room reads from outside
  const glow = g.createRadialGradient(s * 0.28, s * 0.3, 4, s * 0.28, s * 0.3, s * 0.55)
  glow.addColorStop(0, 'rgba(255,240,196,.95)')
  glow.addColorStop(0.45, 'rgba(255,206,132,.35)')
  glow.addColorStop(1, 'rgba(255,180,100,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, s, s)
  // a sill with two pots and a plant, in silhouette against the light
  g.fillStyle = 'rgba(74,38,22,.82)'
  g.fillRect(0, s * 0.8, s, s * 0.06)
  g.fillStyle = 'rgba(60,32,18,.9)'
  g.beginPath()
  g.ellipse(s * 0.72, s * 0.79, s * 0.11, s * 0.05, 0, 0, Math.PI * 2)
  g.fill()
  for (let i = 0; i < 6; i++) {
    g.beginPath()
    g.ellipse(s * 0.72 + (i - 2.5) * 9, s * 0.68 - (i % 2) * 10, 5, 15, (i - 2.5) * 0.3, 0, Math.PI * 2)
    g.fill()
  }
  // a picture on the wall and a chair back: small signs that someone lives here
  g.fillStyle = 'rgba(84,44,26,.55)'
  g.fillRect(s * 0.12, s * 0.5, s * 0.16, s * 0.13)
  g.fillStyle = 'rgba(58,30,16,.6)'
  g.fillRect(s * 0.62, s * 0.86, s * 0.26, s * 0.14)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  windowTex = t
  return t
}

/* ---------------------------------------------------------------- small builders */

function leafBlob(r: number, color: string, squash = 0.82) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat(color, { roughness: 0.95 }))
  m.scale.y = squash
  m.castShadow = true
  m.receiveShadow = true
  return m
}

/** A tree with a trunk that forks and a canopy of several clumps instead of three spheres. */
function tree(x: number, z: number, height: number, tint: number) {
  const g = new THREE.Group()
  const trunkH = height * 0.42
  const trunk = cyl(0.13, 0.2, trunkH, '#6f4a33', 9)
  trunk.position.y = trunkH / 2
  g.add(trunk)
  for (const side of [-1, 1]) {
    const limb = cyl(0.06, 0.1, height * 0.24, '#6f4a33', 7)
    limb.position.set(side * 0.16, trunkH * 0.96, 0)
    limb.rotation.z = side * 0.5
    g.add(limb)
  }
  const greens = ['#4c7a4a', '#5c8f55', '#6da362', '#7fb46e']
  const clumps: [number, number, number, number][] = [
    [0, 1.0, 0, 0.95],
    [0.55, 0.86, 0.18, 0.66],
    [-0.52, 0.9, -0.12, 0.62],
    [0.18, 1.2, -0.3, 0.55],
    [-0.25, 1.18, 0.32, 0.5],
    [0.62, 1.06, -0.35, 0.44],
    [-0.7, 1.05, 0.28, 0.42],
  ]
  clumps.forEach(([cx, cy, cz, r], i) => {
    const b = leafBlob(height * 0.24 * r, greens[(i + tint) % greens.length]!, 0.86)
    b.position.set(cx * height * 0.34, height * 0.45 + cy * height * 0.26, cz * height * 0.34)
    g.add(b)
  })
  // a darker mass under the canopy gives the tree a shadowed underside
  const under = leafBlob(height * 0.3, '#3f6841', 0.55)
  under.position.set(0, height * 0.46, 0)
  g.add(under)
  g.position.set(x, 0, z)
  g.rotation.y = tint * 0.7
  return g
}

function flowerClump(x: number, z: number, colors: string[], scale = 1) {
  const g = new THREE.Group()
  for (let i = 0; i < 7; i++) {
    const a = i * 2.2
    const r = (0.08 + (i % 3) * 0.06) * scale
    const stem = cyl(0.006, 0.008, 0.22 * scale, '#4f7a45', 4)
    stem.position.set(Math.cos(a) * r, 0.11 * scale, Math.sin(a) * r)
    g.add(stem)
    const head = ball(0.035 * scale, colors[i % colors.length]!, { roughness: 0.8 })
    head.position.set(Math.cos(a) * r, 0.23 * scale, Math.sin(a) * r)
    head.scale.y = 0.7
    g.add(head)
  }
  g.position.set(x, 0.02, z)
  return g
}

function picketFence(x0: number, x1: number, z: number) {
  const g = new THREE.Group()
  const wood = '#e6d9be'
  for (let x = x0; x <= x1; x += 0.34) {
    const p = box(0.07, 0.52, 0.035, wood, 0.006)
    p.position.set(x, 0.26, 0)
    g.add(p)
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.09, 4), mat(wood))
    tip.rotation.y = Math.PI / 4
    tip.position.set(x, 0.56, 0)
    g.add(tip)
  }
  for (const y of [0.18, 0.4]) {
    const rail = box(x1 - x0, 0.05, 0.03, '#d8c8a8', 0.004)
    rail.position.set((x0 + x1) / 2, y, 0.02)
    g.add(rail)
  }
  for (let x = x0; x <= x1 + 0.01; x += 1.7) {
    const post = box(0.1, 0.62, 0.06, '#cbb894', 0.008)
    post.position.set(x, 0.31, 0)
    g.add(post)
  }
  g.position.z = z
  return g
}

/* ---------------------------------------------------------------- the house */

/** The front of the house, seen when a visitor first arrives: garden, path, door, doorbell. */
export function buildExterior(house: House, wall: WallId): Exterior {
  const g = new THREE.Group()
  const lamps: THREE.PointLight[] = []
  const villa = house === 'villa'
  const wallColor = WALL_COLORS[wall]

  // Ground: a wide lawn with a darker rim so the plot reads as a hill in the night.
  const ground = cyl(12.4, 12.8, 0.5, '#4e6d42', 64)
  ground.position.y = -0.25
  g.add(ground)
  const lawn = cyl(12.0, 12.0, 0.04, '#ffffff', 64)
  lawn.material = new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.96, color: '#ffffff' })
  lawn.position.y = 0.02
  lawn.receiveShadow = true
  g.add(lawn)

  // A stone path from the door to the gate, each slab its own size.
  const slabs: [number, number, number, number][] = [
    [0.0, 1.35, 1.15, 0.02], [0.1, 1.95, 1.0, -0.05], [-0.08, 2.55, 0.95, 0.04],
    [0.06, 3.15, 0.9, -0.03], [-0.04, 3.75, 0.86, 0.06], [0.02, 4.35, 0.8, -0.02],
    [-0.05, 4.9, 0.76, 0.03], [0.03, 5.45, 0.7, -0.04],
  ]
  for (const [x, z, w, rot] of slabs) {
    const s = box(w, 0.07, 0.46, '#ffffff', 0.03)
    s.material = new THREE.MeshStandardMaterial({ map: stoneTexture(), roughness: 0.92, color: '#cfc7b6' })
    s.position.set(x, 0.055, z)
    s.rotation.y = rot
    g.add(s)
  }

  // Body: foundation, siding, corner boards.
  const foundation = box(BODY_W + 0.16, 0.42, 3.4, '#9a9285', 0.02)
  foundation.position.set(0, 0.21, -1.55)
  g.add(foundation)
  const body = box(BODY_W, BODY_H, 3.2, '#ffffff', 0.015)
  body.material = new THREE.MeshStandardMaterial({ map: sidingTexture(), color: wallColor, roughness: 0.93 })
  body.position.set(0, BODY_H / 2, -1.6)
  g.add(body)
  for (const x of [-BODY_W / 2, BODY_W / 2]) {
    const trim = box(0.12, BODY_H, 3.3, villa ? '#f6f3ec' : '#e5d3b3', 0.01)
    trim.position.set(x, BODY_H / 2, -1.6)
    g.add(trim)
  }
  // The doorway is cut through the front wall: two piers and a header, with a lit tunnel behind.
  const hw = DOOR_W / 2
  const pier = (x0: number, x1: number, y0: number, y1: number) => {
    const b = box(x1 - x0, y1 - y0, 0.24, wallColor, 0.01)
    b.material = new THREE.MeshStandardMaterial({ map: sidingTexture(), color: wallColor, roughness: 0.93 })
    b.position.set((x0 + x1) / 2, (y0 + y1) / 2, -0.12)
    g.add(b)
  }
  pier(-BODY_W / 2, -hw, 0, BODY_H)
  pier(hw, BODY_W / 2, 0, BODY_H)
  pier(-hw, hw, DOOR_H, BODY_H)
  // The hall behind the open door: warm wallpaper, a runner, a lamp.
  const hall = box(DOOR_W + 0.4, DOOR_H + 0.25, 2.0, '#c98a52', 0.01)
  hall.material = new THREE.MeshStandardMaterial({ color: '#e8b784', emissive: '#c06a2e', emissiveIntensity: 0.35, roughness: 0.9 })
  hall.position.set(0, DOOR_H / 2, -1.15)
  g.add(hall)
  const innerGlow = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W, DOOR_H), new THREE.MeshBasicMaterial({ map: windowInteriorTexture(), color: '#f3d3ab', transparent: true, opacity: 0.72 }))
  innerGlow.position.set(0, DOOR_H / 2, -0.14)
  g.add(innerGlow)
  const innerLight = new THREE.PointLight('#ffb877', 1.5, 4.2, 1.8)
  innerLight.position.set(0, 1.5, -0.5)
  g.add(innerLight)
  lamps.push(innerLight)
  const spill = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.2),
    new THREE.MeshBasicMaterial({ map: radialWarm(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  spill.rotation.x = -Math.PI / 2
  spill.position.set(0, 0.045, 0.95)
  g.add(spill)

  // Roof: two shingled slopes, a ridge, bargeboards and a gutter, instead of one extruded triangle.
  const eaveY = BODY_H + 0.02
  const ridgeY = BODY_H + (villa ? 0.5 : 1.62)
  const slopeLen = Math.hypot(3.25, ridgeY - eaveY)
  const angle = Math.atan2(ridgeY - eaveY, 3.25)
  for (const side of [-1, 1]) {
    // A flat sheet laid on the slope: geometry turned horizontal once, then the mesh tilted to meet the ridge.
    const geo = new THREE.PlaneGeometry(slopeLen, 4.6)
    geo.rotateX(-Math.PI / 2)
    const slope = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: shingleTexture(), roughness: 0.9, side: THREE.DoubleSide }))
    // A slope falls outward: the right half turns negative around Z, the left half positive.
    slope.rotation.z = -side * angle
    slope.position.set(side * 1.64, (eaveY + ridgeY) / 2, -1.55)
    slope.castShadow = true
    slope.receiveShadow = true
    g.add(slope)
  }
  // thickness under the slopes, so the roof has an edge from the side
  for (const side of [-1, 1]) {
    const under = box(3.5, 0.12, 4.6, '#7a3f2c', 0.01)
    under.position.set(side * 1.63, (eaveY + ridgeY) / 2 - 0.09, -1.55)
    under.rotation.z = -side * angle
    under.castShadow = true
    g.add(under)
  }
  const ridge = box(0.22, 0.16, 5.0, '#6f3a29', 0.03)
  ridge.position.set(0, ridgeY, -1.55)
  g.add(ridge)
  // eaves board and gutter at the front
  const fascia = box(BODY_W + 0.7, 0.16, 0.1, '#f0e3cc', 0.01)
  fascia.position.set(0, eaveY - 0.02, 0.05)
  g.add(fascia)
  const gutter = cyl(0.05, 0.05, BODY_W + 0.6, '#8f9a96', 8)
  gutter.rotation.z = Math.PI / 2
  gutter.position.set(0, eaveY - 0.14, 0.12)
  g.add(gutter)
  // gable end (front): a triangle of siding with a small round attic window
  const gableShape = new THREE.Shape()
  gableShape.moveTo(-3.1, 0)
  gableShape.lineTo(3.1, 0)
  gableShape.lineTo(0, ridgeY - eaveY)
  gableShape.closePath()
  const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(gableShape, { depth: 0.18, bevelEnabled: false }), new THREE.MeshStandardMaterial({ map: sidingTexture(), color: wallColor, roughness: 0.93 }))
  gable.position.set(0, eaveY, -0.02)
  gable.castShadow = true
  gable.receiveShadow = true
  g.add(gable)
  const atticRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 8, 28), mat('#f1e4cc', { roughness: 0.85 }))
  atticRing.position.set(0, eaveY + 0.6, 0.19)
  g.add(atticRing)
  const atticGlass = new THREE.Mesh(new THREE.CircleGeometry(0.27, 28), new THREE.MeshBasicMaterial({ map: windowInteriorTexture(), color: '#ffd2a0' }))
  atticGlass.position.set(0, eaveY + 0.6, 0.185)
  g.add(atticGlass)
  for (const [w, h, r] of [[0.03, 0.52, 0], [0.52, 0.03, 0]] as const) {
    const bar = box(w, h, 0.02, '#f1e4cc', 0.006)
    bar.rotation.z = r
    bar.position.set(0, eaveY + 0.6, 0.2)
    g.add(bar)
  }
  // chimney
  const chimney = box(0.56, 1.5, 0.56, '#9c5b47', 0.02)
  chimney.material = new THREE.MeshStandardMaterial({ map: stoneTexture(), color: '#a4604a', roughness: 0.95 })
  chimney.position.set(1.75, BODY_H + 0.9, -2.4)
  g.add(chimney)
  const cap = box(0.66, 0.1, 0.66, '#6f3a29', 0.01)
  cap.position.set(1.75, BODY_H + 1.68, -2.4)
  g.add(cap)

  if (villa) {
    const upper = box(3.2, 1.2, 2.8, '#efe9dd', 0.02)
    upper.position.set(-0.7, BODY_H + 0.62, -2.5)
    g.add(upper)
  }

  // Door: frame, planks, hinges, a little glass, a brass knob.
  const trim = villa ? '#f6f3ec' : '#8a5a3a'
  for (const [w, h, x, y] of [
    [0.1, DOOR_H + 0.12, -hw - 0.05, DOOR_H / 2],
    [0.1, DOOR_H + 0.12, hw + 0.05, DOOR_H / 2],
    [DOOR_W + 0.3, 0.12, 0, DOOR_H + 0.06],
  ] as const) {
    const f = box(w, h, 0.16, trim, 0.015)
    f.position.set(x, y, 0.3)
    g.add(f)
  }
  const doorPivot = new THREE.Group()
  doorPivot.position.set(-hw, 0, 0.22)
  const leaf = box(DOOR_W - 0.03, DOOR_H - 0.03, 0.08, villa ? '#7fa3a1' : '#9c5f37', 0.012)
  leaf.position.set(DOOR_W / 2, DOOR_H / 2, 0)
  doorPivot.add(leaf)
  for (let i = 0; i < 4; i++) {
    const plank = box(0.015, DOOR_H - 0.1, 0.02, '#000000', 0.002)
    plank.material = mat(i % 2 ? '#8c5330' : '#a4693e', { roughness: 0.9 })
    plank.position.set(0.12 + i * 0.25, DOOR_H / 2, 0.05)
    doorPivot.add(plank)
  }
  const inset = box(0.34, 0.4, 0.02, '#ffd9a0', 0.01)
  inset.material = new THREE.MeshStandardMaterial({ map: windowInteriorTexture(), emissive: '#e09a55', emissiveIntensity: 0.22, emissiveMap: windowInteriorTexture(), color: '#f0cfa4' })
  inset.position.set(DOOR_W / 2, 1.52, 0.06)
  doorPivot.add(inset)
  for (const y of [0.55, 1.52]) {
    const hinge = box(0.16, 0.05, 0.03, '#3b3630', 0.006)
    hinge.position.set(0.12, y, 0.07)
    doorPivot.add(hinge)
  }
  const knob = ball(0.042, '#e8c15a', { metalness: 0.6, roughness: 0.35 })
  knob.position.set(DOOR_W - 0.15, 1.02, 0.08)
  doorPivot.add(knob)
  const plate = cyl(0.06, 0.06, 0.012, '#c9a34a', 14)
  plate.rotation.x = Math.PI / 2
  plate.position.set(DOOR_W - 0.15, 1.02, 0.06)
  doorPivot.add(plate)
  g.add(doorPivot)

  // Porch: stone step, a canopy on two posts, a bench, pots, doormat, lantern.
  const porch = box(2.9, 0.16, 1.5, '#ffffff', 0.02)
  porch.material = new THREE.MeshStandardMaterial({ map: stoneTexture(), color: '#b8b0a0', roughness: 0.94 })
  porch.position.set(0, 0.08, 0.72)
  g.add(porch)
  const step = box(1.5, 0.09, 0.34, '#bdb5a5', 0.02)
  step.position.set(0, 0.045, 1.55)
  g.add(step)
  for (const side of [-1, 1]) {
    const post = box(0.09, 2.28, 0.09, '#efe2c8', 0.01)
    post.position.set(side * 1.32, 1.14, 1.28)
    g.add(post)
    const bracket = box(0.16, 0.1, 0.24, '#e5d4b4', 0.01)
    bracket.position.set(side * 1.32, 2.24, 1.2)
    g.add(bracket)
  }
  const canopy = box(3.05, 0.1, 1.15, '#8f4a34', 0.02)
  canopy.material = new THREE.MeshStandardMaterial({ map: shingleTexture(), color: '#ffffff', roughness: 0.92 })
  canopy.position.set(0, 2.5, 0.95)
  canopy.rotation.x = -0.09
  g.add(canopy)
  const canopyEdge = box(3.12, 0.13, 0.06, '#6f3a29', 0.01)
  canopyEdge.position.set(0, 2.45, 1.5)
  g.add(canopyEdge)
  const mat0 = box(0.9, 0.02, 0.5, '#8a6a4b', 0.02)
  mat0.position.set(0, 0.035, 0.85)
  g.add(mat0)
  const lantern = new THREE.Group()
  const lanternTop = cyl(0.02, 0.11, 0.1, '#3a3430', 8)
  lanternTop.position.y = 0.16
  lantern.add(lanternTop)
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.16, 10), new THREE.MeshStandardMaterial({ color: '#ffdca6', emissive: '#ffb45e', emissiveIntensity: 1.5, roughness: 0.4 }))
  lanternGlass.position.y = 0.02
  lantern.add(lanternGlass)
  const lanternBase = cyl(0.09, 0.06, 0.05, '#3a3430', 8)
  lanternBase.position.y = -0.08
  lantern.add(lanternBase)
  lantern.position.set(-0.86, 2.06, 1.02)
  g.add(lantern)
  const lanternLight = new THREE.PointLight('#ffb877', 1.5, 5.6, 1.7)
  lanternLight.position.set(-0.86, 2.02, 1.12)
  g.add(lanternLight)
  lamps.push(lanternLight)
  // bench by the door
  const bench = new THREE.Group()
  const seat = box(0.86, 0.06, 0.3, '#a98258', 0.02)
  seat.position.y = 0.42
  bench.add(seat)
  const back = box(0.86, 0.26, 0.05, '#a98258', 0.02)
  back.position.set(0, 0.62, -0.12)
  bench.add(back)
  for (const sx of [-0.34, 0.34]) {
    const leg = box(0.05, 0.42, 0.24, '#8a6a4b', 0.01)
    leg.position.set(sx, 0.21, 0)
    bench.add(leg)
  }
  bench.position.set(1.72, 0.16, 0.72)
  bench.rotation.y = -0.32
  g.add(bench)

  // Windows: recessed frame, mullions, curtains, a window box, warm room behind.
  const winX = [-1.72, 1.72]
  for (const x of winX) {
    const outer = box(1.06, 1.06, 0.12, villa ? '#f6f3ec' : '#efe2c8', 0.02)
    outer.position.set(x, 1.62, 0.06)
    g.add(outer)
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86), new THREE.MeshBasicMaterial({ map: windowInteriorTexture() }))
    glass.position.set(x, 1.62, 0.13)
    g.add(glass)
    // mullions, with a wider centre post like a cottage sash
    const barV = box(0.045, 0.88, 0.04, '#f4ead6', 0.004)
    barV.position.set(x, 1.62, 0.145)
    g.add(barV)
    const barH = box(0.88, 0.045, 0.04, '#f4ead6', 0.004)
    barH.position.set(x, 1.62, 0.145)
    g.add(barH)
    // curtains just inside the glass, tied back
    for (const side of [-1, 1]) {
      const cur = box(0.2, 0.92, 0.02, '#f6e7cf', 0.01)
      cur.material = mat('#f6e7cf', { roughness: 0.96 })
      cur.position.set(x + side * 0.38, 1.62, 0.12)
      cur.rotation.z = side * 0.04
      g.add(cur)
      const tie = box(0.21, 0.05, 0.025, '#d9b98e', 0.006)
      tie.position.set(x + side * 0.38, 1.36, 0.13)
      g.add(tie)
    }
    const valance = box(0.98, 0.12, 0.03, '#e9d3b4', 0.01)
    valance.position.set(x, 2.02, 0.12)
    g.add(valance)
    // sill, window box, flowers
    const sill = box(1.16, 0.07, 0.24, '#e9dcc4', 0.02)
    sill.position.set(x, 1.06, 0.16)
    g.add(sill)
    const wbox = box(0.98, 0.18, 0.22, '#9a6f49', 0.02)
    wbox.position.set(x, 0.92, 0.24)
    g.add(wbox)
    const petals = ['#f28ba8', '#f7c948', '#fdf6e6', '#c58bd9']
    for (let i = 0; i < 5; i++) {
      const f = ball(0.055, petals[i % 4]!, { roughness: 0.85 })
      f.position.set(x - 0.34 + i * 0.17, 1.04 + (i % 2) * 0.03, 0.26)
      g.add(f)
      const leaf = ball(0.045, '#5f8f52')
      leaf.scale.set(1, 0.5, 0.7)
      leaf.position.set(x - 0.34 + i * 0.17, 0.98, 0.24)
      g.add(leaf)
    }
    // warm light spilling onto the wall and the ground under the window
    const glow = new THREE.PointLight('#ffb877', 1.1, 3.6, 1.8)
    glow.position.set(x, 1.5, 0.5)
    g.add(glow)
    lamps.push(glow)
  }

  // House number on a small tile, and a bell plate.
  const number = box(0.2, 0.26, 0.025, '#f1e6d2', 0.02)
  number.position.set(-hw - 0.26, 1.62, 0.34)
  g.add(number)
  const bellPlate = box(0.14, 0.22, 0.03, '#3d4a55', 0.012)
  bellPlate.position.set(hw + 0.24, 1.2, 0.34)
  g.add(bellPlate)
  const bellBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 16), new THREE.MeshStandardMaterial({ color: '#ffd166', emissive: '#ffb347', emissiveIntensity: 1.1 }))
  bellBtn.rotation.x = Math.PI / 2
  bellBtn.position.set(hw + 0.24, 1.2, 0.36)
  g.add(bellBtn)

  // Mailbox by the gate.
  const post = box(0.09, 0.95, 0.09, '#6f4a33', 0.015)
  post.position.set(2.35, 0.48, 4.35)
  g.add(post)
  const mb = box(0.48, 0.28, 0.3, '#b8503f', 0.06)
  mb.position.set(2.35, 1.0, 4.35)
  g.add(mb)
  const mbTop = cyl(0.15, 0.15, 0.48, '#b8503f', 12)
  mbTop.rotation.z = Math.PI / 2
  mbTop.position.set(2.35, 1.14, 4.35)
  mbTop.scale.y = 0.5
  g.add(mbTop)
  const flag = box(0.035, 0.2, 0.035, '#f0c05a', 0.005)
  flag.position.set(2.6, 1.12, 4.35)
  g.add(flag)

  // Fence and gate.
  g.add(picketFence(-5.6, -1.75, 4.9))
  g.add(picketFence(1.75, 5.6, 4.9))
  for (const side of [-1, 1]) {
    const gatePost = box(0.13, 1.05, 0.13, '#cbb894', 0.02)
    gatePost.position.set(side * 1.62, 0.52, 4.9)
    g.add(gatePost)
    const lampCap = ball(0.07, '#ffe3b0', { emissive: '#ffbf70', emissiveIntensity: 1.2 })
    lampCap.position.set(side * 1.62, 1.12, 4.9)
    g.add(lampCap)
  }

  // Garden: flower beds along the path, bushes at the corners.
  const bed = new THREE.Group()
  for (const [x, z, c] of [
    [-2.2, 2.4, ['#f28ba8', '#fdf6e6']],
    [2.1, 2.9, ['#f7c948', '#c58bd9']],
    [-2.6, 3.9, ['#fdf6e6', '#f28ba8']],
    [2.7, 1.9, ['#c58bd9', '#f7c948']],
  ] as const) {
    const soil = cyl(0.5, 0.56, 0.1, '#5c4430', 12)
    soil.position.set(x, 0.06, z)
    bed.add(soil)
    bed.add(flowerClump(x, z, [...c], 1.35))
  }
  g.add(bed)
  for (const [x, z, s] of [[-3.3, 1.0, 0.62], [3.4, 0.7, 0.7], [-3.8, 3.6, 0.5], [3.5, 3.4, 0.55]] as const) {
    const b = leafBlob(s, '#4f7d4c', 0.85)
    b.position.set(x, s * 0.75, z)
    g.add(b)
    const b2 = leafBlob(s * 0.7, '#5e9157', 0.85)
    b2.position.set(x + s * 0.55, s * 0.55, z + 0.1)
    g.add(b2)
  }

  // Trees framing the house, and a darker row behind it.
  g.add(tree(-4.3, 1.9, 3.5, 1))
  g.add(tree(4.5, 1.2, 3.2, 2))
  g.add(tree(-3.9, -3.6, 4.2, 0))
  g.add(tree(4.1, -3.2, 3.9, 3))
  g.add(tree(-5.4, 4.6, 2.8, 2))
  g.add(tree(5.6, 4.4, 2.6, 1))

  // String lights from the porch to the big tree: small warm bulbs on a sagging wire.
  const bulbs = new THREE.Group()
  const from = new THREE.Vector3(-1.34, 2.3, 1.3)
  const to = new THREE.Vector3(-3.9, 2.45, 1.9)
  for (let i = 1; i < 12; i++) {
    const t = i / 12
    const x = from.x + (to.x - from.x) * t
    const y = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 0.35
    const z = from.z + (to.z - from.z) * t
    const b = ball(0.035, '#ffe1a8', { emissive: '#ffb45e', emissiveIntensity: 1.6 })
    b.position.set(x, y, z)
    bulbs.add(b)
  }
  g.add(bulbs)

  // Fireflies: a few slow lights near the bushes, only at night.
  const flies = new THREE.Group()
  const flyMat = new THREE.SpriteMaterial({ map: radialWarm(), color: '#ffe9a8', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(flyMat)
    s.scale.setScalar(0.05 + (i % 3) * 0.014)
    s.position.set(-4 + Math.random() * 8, 0.5 + Math.random() * 1.6, 1.5 + Math.random() * 3.6)
    s.userData.phase = Math.random() * 6.28
    flies.add(s)
  }
  g.add(flies)

  g.traverse((c) => {
    const m = c as THREE.Mesh
    if (m.isMesh) {
      if (m.geometry.type === 'PlaneGeometry') m.castShadow = false
      else {
        m.castShadow = true
        m.receiveShadow = true
      }
    }
  })

  return {
    group: g,
    doorPivot,
    bell: new THREE.Vector3(hw + 0.24, 1.2, 0.36),
    petSpot: new THREE.Vector3(0.78, 0.14, 1.05),
    doorway: new THREE.Vector3(0, 1.1, -0.4),
    mailbox: new THREE.Vector3(2.35, 1.0, 4.35),
    lamps,
  }
}

let warm: THREE.CanvasTexture | undefined
function radialWarm() {
  if (warm) return warm
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62)
  grad.addColorStop(0, 'rgba(255,206,140,.9)')
  grad.addColorStop(0.5, 'rgba(255,170,90,.28)')
  grad.addColorStop(1, 'rgba(255,150,70,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  warm = t
  return t
}
