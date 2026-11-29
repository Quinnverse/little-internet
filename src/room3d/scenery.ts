import * as THREE from 'three'
import type { PlaceDef } from '../world/places.ts'

/**
 * What makes an outdoor place look like somewhere: a grass texture instead of a flat colour, several kinds of plant in
 * drifts rather than one cone scattered evenly, rocks, and a few things that belong to each place (stone lanterns and
 * lilies in the garden, a deck and bunting on the lawn, a market stall and notice board in the plaza).
 *
 * Everything is drawn here from primitives and a canvas: no model, image or font files. Plants lean in the wind through a
 * small shader patch on the instanced meshes, so a whole meadow moves for one uniform.
 *
 * `scatterOk` keeps plants off the paths, the arches, the seats, the spawn point and the big fixtures, so dressing never
 * blocks a way or hides the player.
 */

export type Rng = () => number
export type Wind = { value: number }
export type TreeSink = (x: number, z: number, rad: number, mats: THREE.MeshStandardMaterial[]) => void

/** A tiling grass texture, kept close to white so the ground's own colour (a gradient toward the horizon) still shows through. */
export function grassTexture(night: boolean): THREE.CanvasTexture {
  const S = 512
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  let seed = night ? 91 : 17
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  g.fillStyle = night ? '#e4e8de' : '#f0f0ea'
  g.fillRect(0, 0, S, S)
  // Everything is drawn four times (shifted by one tile) so the edges meet and the tiling does not show.
  const wrap = (fn: (ox: number, oy: number) => void) => { for (const ox of [0, -S]) for (const oy of [0, -S]) fn(ox, oy) }
  // Large soft mottling: patches of lighter and darker grass, a little warm and a little cool.
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S, y = rnd() * S, r = 30 + rnd() * 70
    const warm = rnd() < 0.5
    const light = rnd() < 0.55
    const col = light ? (warm ? '255,255,225' : '225,255,235') : (warm ? '150,175,130' : '130,165,150')
    wrap((ox, oy) => {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r)
      gr.addColorStop(0, `rgba(${col},${light ? 0.45 : 0.42})`)
      gr.addColorStop(1, `rgba(${col},0)`)
      g.fillStyle = gr
      g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2)
    })
  }
  // Blades: short strokes leaning mostly the same way, in two tones.
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S, y = rnd() * S, len = 4 + rnd() * 9, lean = -0.5 + rnd() * 0.5
    g.strokeStyle = rnd() < 0.5 ? `rgba(90,125,85,${0.26 + rnd() * 0.22})` : `rgba(255,255,235,${0.22 + rnd() * 0.24})`
    g.lineWidth = 1 + rnd() * 0.8
    wrap((ox, oy) => { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + lean * len, y + oy - len); g.stroke() })
  }
  // A few clover leaves and tiny flowers.
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S, y = rnd() * S
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.75)' : night ? 'rgba(230,220,255,.6)' : 'rgba(255,230,160,.8)'
    wrap((ox, oy) => { g.beginPath(); g.arc(x + ox, y + oy, 1.4 + rnd() * 1.2, 0, 6.3); g.fill() })
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Makes an instanced material lean in the wind. Stems stay put at the bottom and the tips move. */
export function windify(mat: THREE.Material, wind: Wind, amp: number, height: number) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float wph = instanceMatrix[3].x * 0.45 + instanceMatrix[3].z * 0.7;
          float wk = clamp((position.y + ${(height / 2).toFixed(3)}) / ${height.toFixed(3)}, 0.0, 1.0);
          transformed.x += sin(uWind * 1.25 + wph) * ${amp.toFixed(3)} * wk;
          transformed.z += cos(uWind * 0.9 + wph * 1.3) * ${(amp * 0.6).toFixed(3)} * wk;
        #endif`,
      )
  }
}

type Ctx = {
  scene: THREE.Scene
  def: PlaceDef
  night: boolean
  r: Rng
  wind: Wind
  tree: TreeSink
}

const dist2seg = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
  const dx = bx - ax, dz = bz - az
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t))
}

/** Is this a spot where something may stand without being in the way? */
function scatterOk(def: PlaceDef, x: number, z: number, pad = 0): boolean {
  if (Math.hypot(x, z) > def.radius + 1) return false
  if (Math.hypot(x - def.spawn.x, z - def.spawn.z) < 5 + pad) return false
  for (const p of def.portals) {
    if (p.to === 'home') continue
    if (Math.hypot(x - p.x, z - p.z) < 5.5 + pad) return false
    if (dist2seg(x, z, p.x, p.z, 0, 0) < 2.4 + pad) return false
  }
  for (const o of def.obstacles) if (Math.hypot(x - o.x, z - o.z) < o.r + 1.1 + pad) return false
  for (const s of def.seats) if (Math.hypot(x - s.x, z - s.z) < 1.8 + pad) return false
  const centre = def.id === 'garden' ? 7.6 : def.id === 'plaza' ? 4.2 : def.id === 'yard' ? 0 : 0
  if (centre && Math.hypot(x, z) < centre + pad) return false
  if (def.id === 'yard' && x > -6 && x < 6 && z > -5 && z < 1.5) return false
  return true
}

const lerpHex = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t)

// ---------------------------------------------------------------------------------------------------------- plants

function bushes(c: Ctx, n: number, inner: number, outer: number) {
  const { scene, def, night, r, wind } = c
  const blob = new THREE.IcosahedronGeometry(1, 1)
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true, emissive: night ? '#1d3f2e' : '#000000', emissiveIntensity: night ? 0.55 : 0 })
  windify(mat, wind, 0.05, 2)
  const spots: [number, number, number, THREE.Color][] = []
  const greens = night ? ['#4a7a52', '#5b8a58', '#3f6e4c', '#6a8a50'] : ['#5f9a5a', '#78b068', '#4f8650', '#86b86a']
  const blossom = night ? ['#c8a0d8', '#e8a8b8', '#f0d090'] : ['#f2a6bf', '#f7d56a', '#b99cf0']
  let tries = 0
  while (spots.length < n * 4 && tries++ < 900) {
    const a = r() * Math.PI * 2, d = inner + r() * (outer - inner)
    const x = Math.cos(a) * d, z = Math.sin(a) * d
    if (!scatterOk(def, x, z, 0.4)) continue
    const flowering = r() < 0.28
    const base = new THREE.Color(greens[Math.floor(r() * greens.length)]!)
    const size = 0.55 + r() * 0.75
    // A bush is three or four blobs of different size leaning together.
    for (let k = 0; k < 4; k++) {
      const col = flowering && k === 3 ? new THREE.Color(blossom[Math.floor(r() * blossom.length)]!) : base.clone().offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.08)
      spots.push([x + (r() - 0.5) * size * 1.1, z + (r() - 0.5) * size * 1.1, size * (k === 3 ? 0.5 : 0.7 + r() * 0.4), col])
    }
  }
  const mesh = new THREE.InstancedMesh(blob, mat, spots.length)
  const m = new THREE.Object3D()
  spots.forEach(([x, z, s, col], i) => {
    m.position.set(x, s * 0.62, z)
    m.scale.set(s, s * 0.8, s)
    m.rotation.set(r() * 3, r() * 6, 0)
    m.updateMatrix()
    mesh.setMatrixAt(i, m.matrix)
    mesh.setColorAt(i, col)
  })
  mesh.castShadow = false
  scene.add(mesh)
}

/** Drifts of flowers on stems, a few colours per drift, in clusters instead of an even sprinkle. */
function flowerDrifts(c: Ctx, drifts: number, perDrift: number, palette: string[], reach: number) {
  const { scene, def, night, r, wind } = c
  const head = new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true, emissive: night ? '#2a2a2a' : '#000000', emissiveIntensity: night ? 1 : 0 })
  const stem = new THREE.MeshStandardMaterial({ color: night ? '#5f8f6a' : '#6fa060', roughness: 1 })
  windify(head, wind, 0.1, 0.5)
  windify(stem, wind, 0.1, 0.5)
  const heads: [number, number, number, THREE.Color][] = []
  let tries = 0
  while (heads.length < drifts * perDrift && tries++ < 400) {
    const a = r() * Math.PI * 2, d = 4 + r() * (reach - 4)
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d
    if (!scatterOk(def, cx, cz, 1)) continue
    // At night the colours are lifted a little so that they read against dark grass without having to glow white.
    const lift = (hex: string) => new THREE.Color(hex).offsetHSL(0, night ? 0.1 : 0, night ? 0.04 : 0)
    const base = lift(palette[Math.floor(r() * palette.length)]!)
    const alt = lift(palette[Math.floor(r() * palette.length)]!)
    for (let k = 0; k < perDrift; k++) {
      const aa = r() * 6.28, rr = Math.sqrt(r()) * 1.5
      const x = cx + Math.cos(aa) * rr, z = cz + Math.sin(aa) * rr
      if (!scatterOk(def, x, z, 0.2)) continue
      heads.push([x, z, 0.8 + r() * 0.6, r() < 0.8 ? base : alt])
    }
  }
  const hm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 0), head, heads.length)
  const sm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.016, 0.5, 4), stem, heads.length)
  const m = new THREE.Object3D()
  heads.forEach(([x, z, s, col], i) => {
    const h = 0.28 * s + 0.1
    m.rotation.set(0, 0, 0)
    m.position.set(x, h, z)
    m.scale.setScalar(s)
    m.updateMatrix()
    hm.setMatrixAt(i, m.matrix)
    hm.setColorAt(i, col)
    m.position.set(x, h / 2, z)
    m.scale.set(1, h / 0.5, 1)
    m.updateMatrix()
    sm.setMatrixAt(i, m.matrix)
  })
  scene.add(hm, sm)
}

function rocks(c: Ctx, n: number, inner: number, outer: number) {
  const { scene, def, night, r } = c
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true })
  const mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mat, n)
  const m = new THREE.Object3D()
  let i = 0, tries = 0
  while (i < n && tries++ < 300) {
    const a = r() * Math.PI * 2, d = inner + r() * (outer - inner)
    const x = Math.cos(a) * d, z = Math.sin(a) * d
    if (!scatterOk(def, x, z, 0.5)) continue
    const s = 0.25 + r() * 0.55
    m.position.set(x, s * 0.35, z)
    m.scale.set(s * (1 + r() * 0.6), s * 0.7, s * (1 + r() * 0.5))
    m.rotation.set(r(), r() * 6, r())
    m.updateMatrix()
    mesh.setMatrixAt(i, m.matrix)
    // Grey stone, some with moss.
    mesh.setColorAt(i, lerpHex(night ? '#9a9286' : '#9a9a92', night ? '#6f8a62' : '#6f8a5c', r() < 0.4 ? 0.55 : 0))
    i++
  }
  mesh.count = i
  scene.add(mesh)
}

function pine(c: Ctx, x: number, z: number, s: number) {
  const g = new THREE.Group()
  const mats: THREE.MeshStandardMaterial[] = []
  const mk = (col: string, em = 0) => { const m = new THREE.MeshStandardMaterial({ color: col, roughness: 1, flatShading: true, transparent: true, emissive: c.night ? '#1d4a36' : '#000', emissiveIntensity: em }); mats.push(m); return m }
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.22 * s, 1.2 * s, 7), mk('#6b4a32'))
  trunk.position.y = 0.6 * s
  g.add(trunk)
  const leaf = c.night ? ['#2f6a52', '#38785c', '#2a5e48'] : ['#3f7c55', '#4d8c60', '#37704c']
  for (let i = 0; i < 4; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry((1.25 - i * 0.26) * s, 1.25 * s, 8), mk(leaf[i % 3]!, c.night ? 0.5 : 0))
    cone.position.y = (1.35 + i * 0.78) * s
    g.add(cone)
  }
  g.position.set(x, 0, z)
  c.scene.add(g)
  c.tree(x, z, 1.4 * s, mats)
}

function birch(c: Ctx, x: number, z: number, s: number) {
  const g = new THREE.Group()
  const mats: THREE.MeshStandardMaterial[] = []
  const mk = (col: string, em = 0) => { const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, flatShading: true, transparent: true, emissive: c.night ? '#2c5a46' : '#000', emissiveIntensity: em }); mats.push(m); return m }
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.15 * s, 2.6 * s, 7), mk('#ece6da'))
  trunk.position.y = 1.3 * s
  g.add(trunk)
  // Dark marks on the bark.
  for (let i = 0; i < 6; i++) {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s, 0.06 * s, 0.02 * s), mk('#4a443c'))
    mark.position.set(0, (0.5 + i * 0.38) * s, 0.12 * s)
    mark.rotation.y = i * 1.7
    mark.position.x = Math.sin(mark.rotation.y) * 0.12 * s
    mark.position.z = Math.cos(mark.rotation.y) * 0.12 * s
    g.add(mark)
  }
  const leaf = c.night ? ['#5a8f62', '#6a9f6c'] : ['#a8cc6a', '#8fbf62', '#c4d870']
  for (let i = 0; i < 4; i++) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry((0.8 - i * 0.08) * s, 1), mk(leaf[i % leaf.length]!, c.night ? 0.5 : 0))
    blob.position.set(Math.sin(i * 2.1) * 0.5 * s, (2.5 + (i % 2) * 0.55) * s, Math.cos(i * 2.1) * 0.5 * s)
    g.add(blob)
  }
  g.position.set(x, 0, z)
  c.scene.add(g)
  c.tree(x, z, 1.1 * s, mats)
}

function treeBelt(c: Ctx, n: number, inner: number, outer: number) {
  const { def, r } = c
  let placed = 0, tries = 0
  while (placed < n && tries++ < 400) {
    const a = r() * Math.PI * 2, d = inner + r() * (outer - inner)
    const x = Math.cos(a) * d, z = Math.sin(a) * d
    if (!scatterOk(def, x, z, 2)) continue
    const s = 0.9 + r() * 0.7
    if (r() < 0.5) pine(c, x, z, s)
    else birch(c, x, z, s)
    placed++
  }
}

// ----------------------------------------------------------------------------------------------- place landmarks

function glowTex(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 64
  const g = cv.getContext('2d')!
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.35, 'rgba(255,255,255,.45)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(cv)
}

/** A stone lantern: base, post, a lit box with a roof. It glows at night. Decoration only: the garden's eight real lanterns are separate. */
function stoneLantern(c: Ctx, x: number, z: number, s = 1) {
  const g = new THREE.Group()
  const stone = new THREE.MeshStandardMaterial({ color: c.night ? '#8a8e9c' : '#b0aea4', roughness: 1, flatShading: true })
  const fire = new THREE.MeshStandardMaterial({ color: '#ffe2a8', emissive: '#ffb860', emissiveIntensity: c.night ? 1.6 : 0.25, roughness: 0.7 })
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.38 * s, 0.22 * s, 8), stone)
  base.position.y = 0.11 * s
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.14 * s, 0.7 * s, 8), stone)
  post.position.y = 0.55 * s
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.38 * s, 0.34 * s, 0.38 * s), fire)
  lamp.position.y = 1.07 * s
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.45 * s, 0.28 * s, 4), stone)
  roof.position.y = 1.38 * s
  roof.rotation.y = Math.PI / 4
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07 * s, 8, 6), stone)
  cap.position.y = 1.56 * s
  g.add(base, post, lamp, roof, cap)
  if (c.night) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#ffb860', transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }))
    halo.position.y = 1.07 * s
    halo.scale.setScalar(1.8 * s)
    g.add(halo)
  }
  g.position.set(x, 0, z)
  c.scene.add(g)
}

function lilyPads(c: Ctx, r: number) {
  const { scene, night, r: rnd } = c
  const pad = new THREE.MeshStandardMaterial({ color: night ? '#4f8f6a' : '#5f9a5a', roughness: 0.9, side: THREE.DoubleSide })
  for (let i = 0; i < 16; i++) {
    const a = rnd() * 6.28, d = 1 + Math.sqrt(rnd()) * (r - 1.6)
    const s = 0.3 + rnd() * 0.3
    // A round leaf with a notch cut out of it.
    const m = new THREE.Mesh(new THREE.CircleGeometry(s, 14, rnd() * 6, 5.5), pad)
    m.rotation.x = -Math.PI / 2
    m.position.set(Math.cos(a) * d, 0.07, Math.sin(a) * d)
    scene.add(m)
    if (i % 4 === 0) {
      // A lotus: a ring of pointed petals, glowing a little at night.
      const flower = new THREE.Group()
      const petal = new THREE.MeshStandardMaterial({ color: '#f6c6da', emissive: night ? '#d890b0' : '#000', emissiveIntensity: night ? 0.7 : 0, roughness: 0.7, flatShading: true })
      for (let k = 0; k < 7; k++) {
        const p = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 5), petal)
        p.position.set(Math.cos((k / 7) * 6.28) * 0.09, 0.14, Math.sin((k / 7) * 6.28) * 0.09)
        p.rotation.set(Math.sin((k / 7) * 6.28) * 0.5, 0, -Math.cos((k / 7) * 6.28) * 0.5)
        flower.add(p)
      }
      flower.position.set(Math.cos(a) * d, 0.07, Math.sin(a) * d)
      scene.add(flower)
    }
  }
}

/** A string of small flags between two posts, hanging in a curve. */
function bunting(c: Ctx, ax: number, az: number, bx: number, bz: number, n: number) {
  const { scene, night } = c
  const wood = new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 1 })
  for (const [x, z] of [[ax, az], [bx, bz]] as const) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.2, 6), wood)
    pole.position.set(x, 1.6, z)
    scene.add(pole)
  }
  const cols = night ? ['#e08a8a', '#e6c46a', '#7fb8d8', '#9ad09a', '#c49ae0'] : ['#e86a6a', '#f2c24a', '#5fb0d8', '#76c476', '#b878e0']
  const flag = new THREE.ConeGeometry(0.22, 0.44, 3)
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true, side: THREE.DoubleSide, emissive: night ? '#ffffff' : '#000', emissiveIntensity: night ? 0.22 : 0 })
  const im = new THREE.InstancedMesh(flag, mat, n)
  const m = new THREE.Object3D()
  const pts: THREE.Vector3[] = []
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t
    const y = 3.1 - Math.sin(t * Math.PI) * 0.75
    m.position.set(x, y - 0.22, z)
    m.rotation.set(Math.PI, Math.atan2(bx - ax, bz - az) + Math.PI / 2, 0)
    m.updateMatrix()
    im.setMatrixAt(i, m.matrix)
    im.setColorAt(i, new THREE.Color(cols[i % cols.length]!))
    pts.push(new THREE.Vector3(x, y, z))
  }
  scene.add(im)
  const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, 3.1, az), ...pts, new THREE.Vector3(bx, 3.1, bz)]), new THREE.LineBasicMaterial({ color: '#d8c8a8' }))
  scene.add(rope)
}

/** A round wooden deck with a step, a place to stand and stretch. */
function deck(c: Ctx, x: number, z: number, r: number) {
  const { scene, night } = c
  const wood = new THREE.MeshStandardMaterial({ color: night ? '#8a6a4c' : '#b58a5a', roughness: 0.9 })
  const dark = new THREE.MeshStandardMaterial({ color: night ? '#5e4632' : '#8a6440', roughness: 1 })
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.12, 0.22, 28), wood)
  top.position.set(x, 0.11, z)
  scene.add(top)
  // Planks: thin dark lines across the top.
  for (let i = -3; i <= 3; i++) {
    const w = Math.sqrt(Math.max(0, r * r - (i * r * 0.28) ** 2)) * 2
    const line = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, 0.025), dark)
    line.position.set(x, 0.225, z + i * r * 0.28)
    scene.add(line)
  }
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.6), wood)
  step.position.set(x, 0.06, z + r + 0.25)
  scene.add(step)
}

function marketStall(c: Ctx, x: number, z: number, face: number) {
  const { scene, night } = c
  const g = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: '#9b7048', roughness: 0.9 })
  for (const [px, pz] of [[-1.3, -0.8], [1.3, -0.8], [-1.3, 0.8], [1.3, 0.8]] as const) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.4, 6), wood)
    post.position.set(px, 1.2, pz)
    g.add(post)
  }
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.9), wood)
  counter.position.set(0, 0.95, 0.5)
  g.add(counter)
  const front = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.08), wood)
  front.position.set(0, 0.5, 0.9)
  g.add(front)
  // A striped awning.
  const stripes = 7
  for (let i = 0; i < stripes; i++) {
    const m = new THREE.MeshStandardMaterial({ color: i % 2 ? '#f6efe0' : night ? '#d86a6a' : '#e0574f', roughness: 0.95, side: THREE.DoubleSide, emissive: night ? '#ffffff' : '#000', emissiveIntensity: night ? 0.12 : 0 })
    const s = new THREE.Mesh(new THREE.BoxGeometry(2.8 / stripes, 0.06, 2.2), m)
    s.position.set(-1.4 + (i + 0.5) * (2.8 / stripes), 2.5, 0.1)
    s.rotation.x = -0.22
    g.add(s)
  }
  // Crates and baskets: plain boxes and drums, no goods and no signs (nothing is sold here).
  for (const [cx, cz, s] of [[-0.8, 0.5, 0.34], [0.2, 0.5, 0.28], [0.85, 0.5, 0.32]] as const) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s), new THREE.MeshStandardMaterial({ color: '#c49a62', roughness: 1 }))
    crate.position.set(cx, 1.01 + s * 0.4, cz)
    g.add(crate)
  }
  for (const [cx, col] of [[-1.7, '#d98a6c'], [1.8, '#8ab48a']] as const) {
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.45, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 1 }))
    tub.position.set(cx, 0.22, 0.9)
    g.add(tub)
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshStandardMaterial({ color: night ? '#4f8f60' : '#6aa860', roughness: 1, flatShading: true }))
    leaf.position.set(cx, 0.6, 0.9)
    g.add(leaf)
  }
  g.position.set(x, 0, z)
  g.rotation.y = face
  scene.add(g)
}

/** A board on two posts. Blank paper only: nothing is posted yet and nothing is pretended to be. */
function noticeBoard(c: Ctx, x: number, z: number, face: number) {
  const { scene } = c
  const g = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 0.95 })
  for (const px of [-0.9, 0.9]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), wood)
    p.position.set(px, 1.1, 0)
    g.add(p)
  }
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.3, 0.08), new THREE.MeshStandardMaterial({ color: '#c9a878', roughness: 1 }))
  board.position.set(0, 1.55, 0.05)
  g.add(board)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.5), wood)
  roof.position.set(0, 2.3, 0.1)
  roof.rotation.x = -0.15
  g.add(roof)
  for (const [px, py, rot] of [[-0.6, 1.8, 0.08], [0.1, 1.75, -0.05], [0.65, 1.45, 0.1], [-0.4, 1.28, -0.07]] as const) {
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.34), new THREE.MeshStandardMaterial({ color: '#f6f1e4', roughness: 1, side: THREE.DoubleSide }))
    paper.position.set(px, py, 0.1)
    paper.rotation.z = rot
    g.add(paper)
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), new THREE.MeshStandardMaterial({ color: '#d85a4a' }))
    pin.position.set(px, py + 0.12, 0.12)
    g.add(pin)
  }
  g.position.set(x, 0, z)
  g.rotation.y = face
  scene.add(g)
}

// ------------------------------------------------------------------------------------------------------ the dressing

/** Dresses a place. Call once from `build`, after the paths and portals exist. */
export function dressPlace(scene: THREE.Scene, def: PlaceDef, night: boolean, r: Rng, wind: Wind, tree: TreeSink) {
  const c: Ctx = { scene, def, night, r, wind, tree }
  const R = def.radius
  const daisy = night ? ['#f4d99a', '#f0b8a0', '#f6e8c8', '#d8c8ee'] : ['#ffffff', '#f7d56a', '#f2a6bf', '#b99cf0', '#ff9a6a']
  switch (def.id) {
    case 'garden':
      bushes(c, 20, 9.5, R - 1)
      flowerDrifts(c, 9, 16, night ? ['#c8b0f0', '#f0c8d8', '#f4d99a'] : ['#b99cf0', '#e8d4f0', '#f2a6bf'], R - 2)
      rocks(c, 16, 6.5, R - 1)
      treeBelt(c, 12, R - 6, R - 1.5)
      lilyPads(c, 5.1)
      for (const [a, d] of [[0.5, 6.9], [2.1, 6.9], [3.6, 6.9], [5.2, 6.9], [1.3, 11.5], [4.4, 11.5]] as const) {
        const x = Math.cos(a) * d, z = Math.sin(a) * d
        if (scatterOk(def, x, z, 0.3)) stoneLantern(c, x, z, 1)
      }
      break
    case 'lawn':
      bushes(c, 16, R - 6, R - 1)
      flowerDrifts(c, 11, 18, daisy, R - 2)
      rocks(c, 8, 12, R - 1)
      treeBelt(c, 14, R - 5, R - 1.5)
      deck(c, 0, -14.2, 2.7)
      bunting(c, -9, -10.5, 9, -10.5, 16)
      bunting(c, -9, 10.5, 9, 10.5, 16)
      break
    case 'plaza':
      bushes(c, 22, 12, R - 1)
      flowerDrifts(c, 12, 14, daisy, R - 2)
      rocks(c, 8, 12, R - 1)
      treeBelt(c, 14, R - 6, R - 1.5)
      marketStall(c, -10.5, -9.5, Math.PI / 4)
      marketStall(c, 11, -9, -Math.PI / 4 - 0.3)
      noticeBoard(c, 9.5, 9.5, -Math.PI / 4 - 0.4)
      break
    case 'yard':
      bushes(c, 14, 6, R - 1)
      flowerDrifts(c, 8, 14, daisy, R - 1)
      rocks(c, 6, 5, R - 1)
      treeBelt(c, 6, R - 4, R - 1)
      break
    default:
      break
  }
}
