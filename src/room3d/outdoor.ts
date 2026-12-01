import * as THREE from 'three'
import type { House, WallId } from '../core/room.ts'
import type { Anim, Emote, Look, Peer } from '../core/presence.ts'
import { LANTERNS } from '../core/presence.ts'
import { beatPhase, MAX_LEVEL } from '../core/rhythm.ts'
import type { Period } from '../core/worldclock.ts'
import { portalAt, resolveMove, type PlaceDef, type Portal } from '../world/places.ts'
import { Avatar } from './avatar.ts'
import { dressPlace, grassTexture, windify, type Wind } from './scenery.ts'
import { buildExterior } from './exterior.ts'
import { buildCarousel, buildChristmasTree, type Prop } from './celebrate.ts'

/**
 * A place you walk around in: the yard, the plaza, the lantern garden, the exercise lawn.
 *
 * Everything is built from code (no downloads), from the same small kit of shapes and one palette, so the places read as
 * one world. The collision, the portals and the seats come from `world/places.ts`; this file only draws and moves.
 *
 * Input: tap or click the ground to walk there; WASD or arrow keys; an on-screen stick (`setStick`). Drag sideways to look
 * around, wheel or pinch to zoom. Walking into a glowing arch takes you to the next place.
 */

export type OutdoorOptions = {
  container: HTMLElement
  place: PlaceDef
  period: Period
  house: House
  wall: WallId
  look: Look
  /** Who the owner chose at the mirror. Other people only ever see `look`'s two colours. */
  person?: import('./people.ts').PersonId
  reduceMotion: boolean
  /** Where to appear. */
  at: { x: number; z: number; h: number }
  onPortal: (p: Portal) => void
  /** Called ~10 times a second with where I am and what I am doing, for sharing. */
  onSelf: (x: number, z: number, h: number, a: Anim) => void
  onLantern: (i: number, on: boolean) => void
  /** Something in the world you can sit down with: fishing, chess, the qin, tea. */
  onPastime?: (id: PastimeId) => void
  /** The flower bed by the path. Planting is private, so it opens a sheet rather than acting in the world. */
  onBed?: () => void
  /** What is within reach right now, so the screen can offer "sit" or "light". */
  onNear: (n: { seat: boolean; lantern: number | null; sitting: boolean }) => void
}

export type PastimeId = 'fishing' | 'chess' | 'qin' | 'tea'

type PeerView = { avatar: Avatar; tag: THREE.Sprite; bubble: THREE.Sprite | null; bubbleUntil: number; peer: Peer; shown: boolean }

const PALETTE = {
  grass: ['#7fae6a', '#5f8f55'],
  grassNight: ['#4f7a52', '#3c6244'],
  path: '#d9c3a0',
  pathNight: '#a89a88',
  trunk: '#7a5638',
  leaf: ['#5f9a5a', '#78b068', '#4f8650'],
  leafNight: ['#3d6e56', '#478062', '#356350'],
  wood: '#a77b52',
  stone: '#bfb8ad',
  water: '#6fb7c9',
  waterNight: '#1d3a52',
  lantern: '#ffb866',
}

const SKY: Record<Period, { top: string; mid: string; low: string; fog: string; sun: string; sunI: number; hemiI: number; night: boolean }> = {
  morning: { top: '#9fd0ee', mid: '#f3e6cf', low: '#ffd9ae', fog: '#f3e3c8', sun: '#ffe2b8', sunI: 2.3, hemiI: 1.0, night: false },
  afternoon: { top: '#7fc0ea', mid: '#d8ecf0', low: '#fdf1d6', fog: '#e6efe9', sun: '#fff1d6', sunI: 2.6, hemiI: 1.05, night: false },
  dusk: { top: '#4b4f8a', mid: '#c4789a', low: '#ffb27a', fog: '#b98aa0', sun: '#ffad78', sunI: 1.6, hemiI: 0.75, night: false },
  midnight: { top: '#0a1030', mid: '#262c5c', low: '#5a4472', fog: '#2a2e58', sun: '#c8d0f0', sunI: 1.6, hemiI: 1.15, night: true },
}

function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function glowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.3, 'rgba(255,255,255,.5)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

function textSprite(text: string, opts: { size?: number; bg?: string; fg?: string; k?: number } = {}): THREE.Sprite {
  const c = document.createElement('canvas')
  const g = c.getContext('2d')!
  const font = `600 ${opts.size ?? 34}px system-ui, -apple-system, 'PingFang SC', 'Noto Sans SC', sans-serif`
  g.font = font
  const w = Math.ceil(g.measureText(text).width) + 36
  c.width = w
  c.height = 56
  g.font = font
  g.fillStyle = opts.bg ?? 'rgba(20,16,36,0.62)'
  g.beginPath()
  g.roundRect(0, 4, w, 48, 24)
  g.fill()
  g.fillStyle = opts.fg ?? '#fff3dc'
  g.textBaseline = 'middle'
  g.fillText(text, 18, 29)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }))
  const k = opts.k ?? 0.6
  sp.scale.set((w / 110) * k, (56 / 110) * k, 1)
  sp.renderOrder = 20
  return sp
}

const EMOTE_GLYPH: Record<Emote, string> = { wave: 'Hi', heart: '♥', cheer: '✦' }

export class OutdoorView {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400)
  readonly self: Avatar
  private opts: OutdoorOptions
  private raf = 0
  private disposed = false
  private ro: ResizeObserver
  private last = performance.now()
  private t = 0
  private sky: { night: boolean }
  private lanternMeshes: { post: THREE.Group; glow: THREE.Sprite; pool: THREE.Mesh; bulb: THREE.Mesh; on: boolean; x: number; z: number }[] = []
  private ripples: THREE.ShaderMaterial[] = []
  /** The lawn's beat rings, innermost first, and what lights them. See `setBeat`. */
  private beatRings: THREE.MeshBasicMaterial[] = []
  private beatLevel = 0
  private beatBpm = 0
  private beatFlash = 0
  /** One number that every plant leans by. Advanced each frame. */
  private wind: Wind = { value: 0 }
  /** The words over each arch. They fade as you come close: by then you are already walking through it. */
  private archTags: { sp: THREE.Sprite; x: number; z: number }[] = []
  private fireflies: THREE.Points | null = null
  private peers = new Map<string, PeerView>()
  private pickables: THREE.Object3D[] = []
  private raycaster = new THREE.Raycaster()
  private ground: THREE.Mesh
  private keys = new Set<string>()
  private stick = { x: 0, y: 0 }
  private goal: { x: number; z: number } | null = null
  private az = Math.PI * 0.12
  private dist = 13
  private wantDist = 13
  private camTarget = new THREE.Vector3()
  /** Trees that fade out when they would block the view of the avatar. */
  private trees: { x: number; z: number; rad: number; mats: THREE.MeshStandardMaterial[]; op: number }[] = []
  /** Warm light that travels with the owner; brighter after dark so the doll never becomes a silhouette. */
  private selfLight!: THREE.PointLight
  private pointers = new Map<number, { x: number; y: number }>()
  private down: { x: number; y: number; t: number; az: number; pitch: number } | null = null
  /** How far above the avatar the camera sits, in radians. Low by default so the street, not the roof, is in view. */
  private pitch = 0.30
  private lastTap = 0
  private pinch = 0
  private sitting = false
  private wavingUntil = 0
  private lastSent = 0
  private lastNear = ''
  private portalCooldown = 0
  private sunLight: THREE.DirectionalLight
  private glow = glowTex()
  /** Seasonal props that move on their own: the plaza's tree and carousel. */
  private props: Prop[] = []
  private pastimes: { id: PastimeId; x: number; z: number }[] = []

  constructor(opts: OutdoorOptions) {
    this.opts = opts
    const sky = SKY[opts.place.night ? 'midnight' : opts.period]
    this.sky = { night: sky.night }
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = sky.night ? 1.2 : 1.0
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    const el = this.renderer.domElement
    el.className = 'outdoor-canvas'
    el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none'
    el.tabIndex = 0
    opts.container.appendChild(el)

    // Sky, fog, light.
    this.scene.background = new THREE.Color(sky.low)
    this.scene.fog = new THREE.Fog(sky.fog, 34, 104)
    this.scene.add(this.skyDome(sky))
    this.scene.add(new THREE.HemisphereLight(sky.night ? '#8a96c0' : '#ffffff', sky.night ? '#2e2a2a' : '#9a8a70', sky.hemiI))
    this.sunLight = new THREE.DirectionalLight(sky.sun, sky.sunI)
    this.sunLight.position.set(-14, 26, 12)
    this.scene.add(this.sunLight)

    this.ground = this.buildGround(opts.place, sky.night)
    this.scene.add(this.ground)
    this.addHills(opts.place, sky)
    this.build(opts.place, sky.night)

    // The player.
    this.self = new Avatar(opts.reduceMotion, opts.look)
    if (opts.person) this.self.setPerson(opts.person)
    this.self.speed = 3.3
    this.scene.add(this.self.group)
    // A soft light that travels with the owner: at night the character stays readable and the ground under them
    // gets a warm halo, the way a stage light follows an actor without being visible itself.
    this.selfLight = new THREE.PointLight('#ffcf9e', this.sky.night ? 1.15 : 0.22, 3.6, 1.8)
    this.selfLight.position.set(0, 1.0, 0)
    this.self.group.add(this.selfLight)
    const start = resolveMove(opts.place, opts.at.x, opts.at.z)
    this.self.place(start.x, start.z)
    this.self.face(opts.at.h)
    this.camTarget.set(start.x, 0.9, start.z)
    this.az = opts.at.h + Math.PI // look the way the avatar faces

    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(opts.container)
    this.resize()
    el.addEventListener('pointerdown', this.onDown)
    el.addEventListener('pointermove', this.onMove)
    el.addEventListener('pointerup', this.onUp)
    el.addEventListener('pointercancel', this.onUp)
    el.addEventListener('wheel', this.onWheel, { passive: false })
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.clearKeys)
    this.raf = requestAnimationFrame(this.frame)
  }

  // ------------------------------------------------------------------ public

  setStick(x: number, y: number) {
    this.stick.x = x
    this.stick.y = y
  }
  walkTo(x: number, z: number) {
    this.standUp()
    this.goal = { x, z }
  }
  wave() {
    this.wavingUntil = this.t + 1.6
    this.self.pose = 'wave'
  }
  /** Sit at the nearest seat in reach. Returns whether there was one. */
  sit(): boolean {
    const s = this.nearestSeat()
    if (!s) return false
    this.goal = null
    this.self.place(s.x, s.z)
    this.self.face(s.h)
    this.self.pose = 'sit'
    this.sitting = true
    return true
  }
  standUp() {
    if (!this.sitting) return
    this.sitting = false
    this.self.pose = 'stand'
  }
  get isSitting() {
    return this.sitting
  }
  /** Toggle the lantern in reach, if there is one. */
  toggleNearLantern(): number | null {
    const i = this.nearestLantern()
    if (i === null) return null
    this.opts.onLantern(i, !this.lanternMeshes[i]!.on)
    return i
  }
  lanternsLit(): boolean[] {
    return this.lanternMeshes.map((l) => l.on)
  }
  setLanterns(on: boolean[]) {
    this.lanternMeshes.forEach((l, i) => this.paintLantern(l, !!on[i]))
  }
  showEmote(id: string | 'self', k: Emote) {
    if (id === 'self') {
      if (k === 'wave') this.wave()
      this.bubble(this.self.group, k, null)
      return
    }
    const pv = this.peers.get(id)
    if (!pv) return
    if (k === 'wave') {
      pv.avatar.pose = 'wave'
      setTimeout(() => pv.avatar.pose === 'wave' && (pv.avatar.pose = pv.peer.a === 'sit' ? 'sit' : 'stand'), 1600)
    }
    this.bubble(pv.avatar.group, k, pv)
  }
  /** The other people here. Anyone not in the list is removed. */
  setPeers(list: Peer[]) {
    const keep = new Set(list.map((p) => p.id))
    for (const [id, pv] of this.peers) {
      if (keep.has(id)) continue
      this.scene.remove(pv.avatar.group)
      pv.avatar.dispose()
      this.scene.remove(pv.tag)
      ;(pv.tag.material as THREE.SpriteMaterial).map?.dispose()
      pv.tag.material.dispose()
      this.peers.delete(id)
    }
    for (const p of list) {
      const existing = this.peers.get(p.id)
      if (existing) {
        existing.peer = p
        continue
      }
      const avatar = new Avatar(this.opts.reduceMotion, p.look)
      avatar.speed = 4.2
      avatar.place(p.x, p.z)
      avatar.face(p.h)
      const tag = textSprite(p.name)
      tag.position.set(p.x, 2.0, p.z)
      this.scene.add(avatar.group, tag)
      this.peers.set(p.id, { avatar, tag, bubble: null, bubbleUntil: 0, peer: p, shown: true })
    }
  }
  /** Where people are now (called as updates arrive). */
  movePeer(id: string, x: number, z: number, h: number, a: Anim) {
    const pv = this.peers.get(id)
    if (!pv) return
    pv.peer = { ...pv.peer, x, z, h, a }
  }
  get peerCount() {
    return this.peers.size
  }
  /** The avatar's screen position, for tests and for anchoring UI. */
  selfScreen(): { x: number; y: number } {
    const v = this.self.group.position.clone().setY(1)
    v.project(this.camera)
    const r = this.renderer.domElement.getBoundingClientRect()
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }
  }
  groundToScreen(x: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, 0, z).project(this.camera)
    const r = this.renderer.domElement.getBoundingClientRect()
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }
  }
  get position() {
    return this.self.position
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    const el = this.renderer.domElement
    el.removeEventListener('pointerdown', this.onDown)
    el.removeEventListener('pointermove', this.onMove)
    el.removeEventListener('pointerup', this.onUp)
    el.removeEventListener('pointercancel', this.onUp)
    el.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.clearKeys)
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
        const mm = x as THREE.MeshStandardMaterial
        mm.map?.dispose?.()
        x.dispose()
      }
    })
    this.glow.dispose()
    this.renderer.dispose()
    el.remove()
  }

  // ------------------------------------------------------------------ building

  private skyDome(s: (typeof SKY)[Period]) {
    const g = new THREE.Group()
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color(s.top) }, mid: { value: new THREE.Color(s.mid) }, low: { value: new THREE.Color(s.low) } },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 d; uniform vec3 top; uniform vec3 mid; uniform vec3 low; void main(){ float y = clamp(d.y,-0.05,1.0); vec3 c = mix(low, mid, smoothstep(0.0,0.28,y)); c = mix(c, top, smoothstep(0.22,0.85,y)); gl_FragColor = vec4(c,1.0); }',
    })
    g.add(new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), mat))
    if (s.night) {
      const r = rng(7)
      const n = 420
      const pos = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) {
        const th = r() * Math.PI * 2, ph = Math.acos(0.05 + r() * 0.95)
        pos[i * 3] = 170 * Math.sin(ph) * Math.cos(th)
        pos[i * 3 + 1] = 170 * Math.cos(ph)
        pos[i * 3 + 2] = 170 * Math.sin(ph) * Math.sin(th)
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#fff6e0', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9 })))
      const moon = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff4d8', fog: false }))
      moon.position.set(-70, 88, -120)
      g.add(moon)
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: '#ffe9b8', transparent: true, opacity: 0.55, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
      halo.position.copy(moon.position)
      halo.scale.setScalar(60)
      g.add(halo)
    } else {
      const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: s.sun, transparent: true, opacity: 0.9, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
      sun.position.set(-70, 70, -130)
      sun.scale.setScalar(64)
      g.add(sun)
    }
    return g
  }

  /** A soft ring of hills past the clearing, tinted with the fog colour so the ground never ends at a hard line. */
  private addHills(def: PlaceDef, sky: (typeof SKY)[Period]) {
    const r = rng(def.id.length * 37 + 11)
    const top = new THREE.Color(sky.fog).lerp(new THREE.Color('#ffffff'), 0.08)
    const low = new THREE.Color(sky.fog).lerp(new THREE.Color('#000000'), 0.12)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + r() * 0.2
      const dist = def.radius + 22 + r() * 26
      const rad = 9 + r() * 12
      const h = 3.2 + r() * 4.5
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(rad, h, 10),
        new THREE.MeshStandardMaterial({ color: top.clone().lerp(low, 0.25), roughness: 1, fog: true }),
      )
      cone.position.set(Math.cos(a) * dist, h / 2 - 0.5, Math.sin(a) * dist)
      cone.rotation.y = r() * Math.PI
      this.scene.add(cone)
    }
  }

  private buildGround(def: PlaceDef, night: boolean) {
    const c = night ? PALETTE.grassNight : PALETTE.grass
    const geo = new THREE.CircleGeometry(def.radius + 60, 72)
    const colors: number[] = []
    const a = new THREE.Color(c[0]), b = new THREE.Color(c[1])
    const pos = geo.attributes.position!
    const r = rng(11)
    for (let i = 0; i < pos.count; i++) {
      const d = Math.hypot(pos.getX(i), pos.getY(i))
      const t = Math.min(1, d / (def.radius + 60))
      const col = a.clone().lerp(b, t * 0.9 + (r() - 0.5) * 0.08)
      colors.push(col.r, col.g, col.b)
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    // The texture is close to white, so the colour above (a gradient out to the horizon) still decides the hue; the texture adds the grain.
    const tex = grassTexture(night)
    tex.repeat.set((def.radius + 60) / 4, (def.radius + 60) / 4)
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 1 }))
    m.rotation.x = -Math.PI / 2
    m.position.y = -0.02
    return m
  }

  private tree(x: number, z: number, scale = 1, seed = 1, kind: 'round' | 'pine' | 'young' = 'round') {
    const g = new THREE.Group()
    const night = this.sky.night
    const r = rng(seed * 977 + Math.floor(x * 13 + z * 7))
    const leaves = night ? PALETTE.leafNight : PALETTE.leaf
    const leafMat = (i: number, shade = 0) =>
      new THREE.MeshStandardMaterial({
        color: leaves[(i + Math.floor(r() * 3)) % 3]!,
        roughness: 0.95,
        flatShading: true,
        emissive: night ? '#2c5a46' : '#000000',
        // A shade pass keeps a clump from reading as one flat green wall.
        emissiveIntensity: (night ? 0.55 : 0) + shade,
        transparent: true,
      })

    if (kind === 'pine') {
      // A conifer: a slim trunk and three stacked skirts, taller than the round trees so the belt has a skyline.
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * scale, 0.2 * scale, 2.5 * scale, 7), new THREE.MeshStandardMaterial({ color: PALETTE.trunk, roughness: 1, transparent: true }))
      trunk.position.y = 1.25 * scale
      g.add(trunk)
      for (let i = 0; i < 3; i++) {
        const w = (1.15 - i * 0.26) * scale
        const skirt = new THREE.Mesh(new THREE.ConeGeometry(w, 1.5 * scale, 8), leafMat(i + 1, 0.02))
        skirt.position.y = (1.7 + i * 0.78) * scale
        skirt.rotation.y = r() * Math.PI
        g.add(skirt)
      }
    } else if (kind === 'young') {
      // A young tree: shorter trunk, one or two small blobs, reads as undergrowth next to the big ones.
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * scale, 0.11 * scale, 0.9 * scale, 6), new THREE.MeshStandardMaterial({ color: PALETTE.trunk, roughness: 1, transparent: true }))
      trunk.position.y = 0.45 * scale
      g.add(trunk)
      for (let i = 0; i < 2; i++) {
        const blob = new THREE.Mesh(new THREE.IcosahedronGeometry((0.55 - i * 0.1) * scale, 1), leafMat(i, 0.01))
        blob.position.set((r() - 0.5) * 0.25 * scale, (1.05 + i * 0.42) * scale, (r() - 0.5) * 0.25 * scale)
        g.add(blob)
      }
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.26 * scale, 1.6 * scale, 8), new THREE.MeshStandardMaterial({ color: PALETTE.trunk, roughness: 1, transparent: true }))
      trunk.position.y = 0.8 * scale
      g.add(trunk)
      for (let i = 0; i < 3; i++) {
        const blob = new THREE.Mesh(new THREE.IcosahedronGeometry((1.1 - i * 0.18) * scale, 1), leafMat(i))
        blob.position.set((r() - 0.5) * 0.4 * scale, (1.9 + i * 0.75) * scale, (r() - 0.5) * 0.4 * scale)
        g.add(blob)
      }
    }
    g.position.set(x, 0, z)
    g.rotation.y = r() * Math.PI * 2
    this.scene.add(g)
    const mats: THREE.MeshStandardMaterial[] = []
    g.traverse((o) => o instanceof THREE.Mesh && mats.push(o.material as THREE.MeshStandardMaterial))
    this.trees.push({ x, z, rad: 1.3 * scale, mats, op: 1 })
  }

  private bench(x: number, z: number, h: number) {
    const g = new THREE.Group()
    const wood = new THREE.MeshStandardMaterial({ color: PALETTE.wood, roughness: 0.9 })
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.6), wood)
    seat.position.y = 0.5
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 0.08), wood)
    back.position.set(0, 0.85, -0.26)
    g.add(seat, back)
    for (const sx of [-0.7, 0.7]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: '#4a3a2e', roughness: 1 }))
      leg.position.set(sx, 0.25, 0)
      g.add(leg)
    }
    g.position.set(x, 0, z)
    g.rotation.y = h
    this.scene.add(g)
  }

  /** A thing in the yard you can use: built once, pickable, and remembered by where it stands. */
  private pastime(id: PastimeId, x: number, z: number, build: (g: THREE.Group) => void) {
    const g = new THREE.Group()
    build(g)
    g.position.set(x, 0, z)
    g.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.userData.pastime = id
      this.pickables.push(m)
    })
    this.scene.add(g)
    this.pastimes.push({ id, x, z })
    return g
  }

  private fishingSpot(x: number, z: number) {
    this.water(x, z, 1.9)
    this.pastime('fishing', x, z, (g) => {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.5), new THREE.MeshStandardMaterial({ color: '#a9825c', roughness: .95 }))
      plank.position.set(0, 0.3, 2.0)
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.12), new THREE.MeshStandardMaterial({ color: '#6b4a32', roughness: 1 }))
      leg.position.set(0.55, 0.1, 2.0)
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 2.6, 6), new THREE.MeshStandardMaterial({ color: '#7d5a3a', roughness: .8 }))
      rod.position.set(0.5, 1.0, 1.85)
      rod.rotation.z = .38
      rod.rotation.x = -.18
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.5, 4), new THREE.MeshStandardMaterial({ color: '#e8e2d2', roughness: .6, transparent: true, opacity: .6 }))
      line.position.set(1.0, 0.75, 1.6)
      const float = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: '#d9553f', roughness: .6 }))
      float.position.set(1.0, 0.06, 1.55)
      g.add(plank, leg, rod, line, float)
    })
  }

  private chessSpot(x: number, z: number) {
    this.pastime('chess', x, z, (g) => {
      const stone = new THREE.MeshStandardMaterial({ color: '#cfc7b8', roughness: 1, flatShading: true })
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.12, 12), stone)
      table.position.y = 0.72
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.7, 10), stone)
      stem.position.y = 0.35
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.03, 0.86), new THREE.MeshStandardMaterial({ color: '#e6d3ae', roughness: .8 }))
      board.position.y = 0.79
      g.add(table, stem, board)
      // The grid, drawn as thin dark rules so it reads as a board from across the yard.
      const ink = new THREE.MeshStandardMaterial({ color: '#4a3826', roughness: .9 })
      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 8; j++) {
          if ((i + j) % 2) continue
          const sq = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.004, 0.104), ink)
          sq.position.set(-0.375 + i * 0.1074, 0.806, -0.375 + j * 0.1074)
          g.add(sq)
        }
      }
      for (const [dx, dz] of [[0.32, 0.18], [-0.26, -0.22]] as const) {
        const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.11, 10), new THREE.MeshStandardMaterial({ color: '#3c3128', roughness: .8 }))
        piece.position.set(dx, 0.87, dz)
        g.add(piece)
      }
      for (const side of [-1, 1]) {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.42, 10), new THREE.MeshStandardMaterial({ color: '#b08a5f', roughness: 1 }))
        stool.position.set(side * 0.95, 0.21, 0.35)
        g.add(stool)
      }
    })
  }

  private qinSpot(x: number, z: number) {
    this.pastime('qin', x, z, (g) => {
      const wood = new THREE.MeshStandardMaterial({ color: '#8a6242', roughness: .85 })
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.7), wood)
      table.position.y = 0.62
      for (const sx of [-0.78, 0.78]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.52), wood)
        leg.position.set(sx, 0.3, 0)
        g.add(leg)
      }
      const qin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.09, 0.3), new THREE.MeshStandardMaterial({ color: '#3b2a20', roughness: .55 }))
      qin.position.set(0, 0.71, 0)
      g.add(table, qin)
      for (let i = 0; i < 7; i++) {
        const str = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.004, 0.006), new THREE.MeshStandardMaterial({ color: '#e8dcc0', roughness: .4 }))
        str.position.set(0, 0.762, -0.11 + i * 0.036)
        g.add(str)
      }
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.14, 14), new THREE.MeshStandardMaterial({ color: '#a7523f', roughness: 1 }))
      cushion.position.set(0, 0.07, 0.86)
      g.add(cushion)
    })
  }

  private teaSpot(x: number, z: number) {
    this.pastime('tea', x, z, (g) => {
      const iron = new THREE.MeshStandardMaterial({ color: '#3d3a36', roughness: .75 })
      const stove = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.5, 12), iron)
      stove.position.y = 0.25
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), new THREE.MeshStandardMaterial({ color: '#ff9a4a', emissive: '#ff7a2a', emissiveIntensity: 1.1, roughness: .6 }))
      mouth.position.set(0, 0.22, 0.315)
      const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), new THREE.MeshStandardMaterial({ color: '#5a534b', roughness: .5, metalness: .25 }))
      kettle.position.y = 0.64
      kettle.scale.y = .82
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.3, 8), iron)
      spout.position.set(0.26, 0.68, 0)
      spout.rotation.z = -1.05
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.5), new THREE.MeshStandardMaterial({ color: '#b08a5f', roughness: .95 }))
      tray.position.set(0, 0.03, 0.8)
      g.add(stove, mouth, kettle, spout, tray)
      for (const [dx, dz] of [[-0.16, 0.72], [0.08, 0.9], [0.22, 0.72]] as const) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.09, 10), new THREE.MeshStandardMaterial({ color: '#f1e6cf', roughness: .7 }))
        cup.position.set(dx, 0.1, dz)
        g.add(cup)
      }
    })
  }

  /** A bed of turned soil with a low fence: three rows waiting, whether or not anything is planted. */
  private flowerBed(x: number, z: number) {
    const g = new THREE.Group()
    const soil = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 1.4), new THREE.MeshStandardMaterial({ color: '#4a3427', roughness: 1, flatShading: true }))
    soil.position.y = 0.09
    g.add(soil)
    const plank = new THREE.MeshStandardMaterial({ color: '#a9825c', roughness: .95 })
    for (const [w, d, px, pz] of [[2.8, 0.1, 0, .75], [2.8, 0.1, 0, -.75], [0.1, 1.5, 1.4, 0], [0.1, 1.5, -1.4, 0]] as const) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, d), plank)
      rail.position.set(px, 0.2, pz)
      g.add(rail)
    }
    // Little markers where seeds went, so the bed never looks like an empty rectangle.
    for (let i = 0; i < 3; i++) {
      const stick = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 0.04), plank)
      stick.position.set(-0.7 + i * 0.7, 0.32, 0.35)
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.02), new THREE.MeshStandardMaterial({ color: '#f2e6cc', roughness: .9 }))
      tag.position.set(-0.7 + i * 0.7, 0.5, 0.35)
      g.add(stick, tag)
    }
    g.position.set(x, 0, z)
    g.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.userData.bed = true
      this.pickables.push(m)
    })
    this.scene.add(g)
  }

  private cushion(x: number, z: number) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.16, 20), new THREE.MeshStandardMaterial({ color: '#b5654a', roughness: 1 }))
    c.position.set(x, 0.08, z)
    this.scene.add(c)
  }

  private lanternPost(x: number, z: number, index: number | null, tall = 2.6) {
    const night = this.sky.night
    const post = new THREE.Group()
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, tall, 8), new THREE.MeshStandardMaterial({ color: '#3a2e2a', roughness: 0.9 }))
    pole.position.y = tall / 2
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffe2b0', emissive: PALETTE.lantern, emissiveIntensity: 0.15, roughness: 0.6 }))
    bulb.scale.y = 1.25
    bulb.position.y = tall + 0.1
    post.add(pole, bulb)
    post.position.set(x, 0, z)
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: '#ffc98c', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))
    glow.position.set(x, tall + 0.1, z)
    glow.scale.setScalar(1.5)
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), new THREE.MeshBasicMaterial({ map: this.glow, color: PALETTE.lantern, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))
    pool.rotation.x = -Math.PI / 2
    pool.position.set(x, 0.03, z)
    this.scene.add(post, glow, pool)
    const entry = { post, glow, pool, bulb, on: false, x, z }
    // Fixed posts (the plaza's) are simply lit at night; the garden's eight are the shared ones.
    if (index === null) this.paintLantern(entry, night)
    else {
      this.lanternMeshes[index] = entry
      bulb.userData.lantern = index
      pole.userData.lantern = index
      this.pickables.push(bulb, pole)
      this.paintLantern(entry, false)
    }
  }

  private paintLantern(l: { glow: THREE.Sprite; pool: THREE.Mesh; bulb: THREE.Mesh; on: boolean }, on: boolean) {
    l.on = on
    ;(l.bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 1.0 : 0.1
    ;(l.glow.material as THREE.SpriteMaterial).opacity = on ? 0.55 : 0
    ;(l.pool.material as THREE.MeshBasicMaterial).opacity = on ? 0.4 : 0
  }


  /** A wooden hall: stone floor, six posts, a dark roof, a warm niche at the back. */
  private templeHall(x: number, z: number) {
    const stone = new THREE.MeshStandardMaterial({ color: '#c7c0b2', roughness: 1, flatShading: true })
    const wood = new THREE.MeshStandardMaterial({ color: '#6d4a33', roughness: 0.95 })
    const dark = new THREE.MeshStandardMaterial({ color: '#3a2a22', roughness: 1 })
    const g = new THREE.Group()
    const floor = new THREE.Mesh(new THREE.BoxGeometry(13, 0.28, 8), stone)
    floor.position.y = 0.14
    g.add(floor)
    const step = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 0.9), stone)
    step.position.set(0, 0.07, 4.35)
    g.add(step)
    for (const px of [-4.6, -1.6, 1.6, 4.6]) {
      for (const pz of [-3.1, 3.1]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.1, 10), wood)
        c.position.set(px, 1.8, pz)
        c.castShadow = true
        g.add(c)
      }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.36, 9.8), dark)
    roof.position.y = 3.52
    roof.castShadow = true
    g.add(roof)
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(15, 0.2, 1.2), dark)
    ridge.position.y = 3.78
    g.add(ridge)
    const back = new THREE.Mesh(new THREE.BoxGeometry(9.4, 2.7, 0.2), wood)
    back.position.set(0, 1.6, -3.1)
    g.add(back)
    // The niche: a small warm lamp so the hall reads as lived in, not abandoned.
    const niche = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 0.16), new THREE.MeshStandardMaterial({ color: '#241a15', roughness: 1 }))
    niche.position.set(0, 1.75, -2.96)
    g.add(niche)
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffcf8a' }))
    flame.position.set(0, 1.7, -2.86)
    g.add(flame)
    const glow = new THREE.PointLight('#ffb877', 3.2, 7, 2)
    glow.position.set(0, 1.9, -2.7)
    glow.visible = this.sky.night
    g.add(glow)
    g.position.set(x, 0, z)
    this.scene.add(g)
  }

  /** The wooden fish: a rounded body on a stand, with its mallet resting across it. Knock and it answers. */
  private woodenFish(x: number, z: number) {
    const g = new THREE.Group()
    const standMat = new THREE.MeshStandardMaterial({ color: '#8a5e3c', roughness: 0.95 })
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#c98a45', roughness: 0.55 })
    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 0.9), standMat)
    stand.position.y = 0.31
    g.add(stand)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), bodyMat)
    body.scale.set(1.2, 0.86, 0.96)
    body.position.y = 1.02
    body.castShadow = true
    g.add(body)
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.06), new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: 1 }))
    slit.position.set(0, 0.95, -0.47)
    g.add(slit)
    const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.62, 8), new THREE.MeshStandardMaterial({ color: '#e8d9be', roughness: 0.8 }))
    mallet.rotation.z = Math.PI / 2.4
    mallet.position.set(0.62, 1.22, 0.1)
    g.add(mallet)
    g.position.set(x, 0, z)
    this.scene.add(g)
  }
  private water(x: number, z: number, r: number) {
    const night = this.sky.night
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { t: { value: 0 }, deep: { value: new THREE.Color(night ? PALETTE.waterNight : '#3f8fa8') }, shallow: { value: new THREE.Color(night ? '#2c5a78' : PALETTE.water) }, shimmer: { value: new THREE.Color(night ? '#cfd8ff' : '#ffffff') } },
      vertexShader: 'varying vec2 u; void main(){ u = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 u; uniform float t; uniform vec3 deep; uniform vec3 shallow; uniform vec3 shimmer;
        void main(){ float d = length(u); if(d>1.0) discard;
          float rip = sin(d*34.0 - t*1.6)*0.5+0.5; float rip2 = sin(d*21.0 + t*1.1 + u.x*3.0)*0.5+0.5;
          vec3 c = mix(deep, shallow, smoothstep(0.1,1.0,d)); c += shimmer*0.07*rip*rip2; c += shimmer*smoothstep(0.93,1.0,d)*0.25;
          gl_FragColor = vec4(c, 0.93); }`,
    })
    this.ripples.push(mat)
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), mat)
    m.rotation.x = -Math.PI / 2
    m.position.set(x, 0.04, z)
    this.scene.add(m)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r + 0.12, 0.2, 8, 48), new THREE.MeshStandardMaterial({ color: PALETTE.stone, roughness: 1 }))
    rim.rotation.x = Math.PI / 2
    rim.position.set(x, 0.1, z)
    this.scene.add(rim)
  }

  private paths(def: PlaceDef) {
    const night = this.sky.night
    const col = night ? PALETTE.pathNight : PALETTE.path
    const pebbleMat = new THREE.MeshStandardMaterial({ color: night ? '#8d8177' : '#c6b493', roughness: 1, flatShading: true })
    for (const p of def.portals) {
      if (p.to === 'home') continue
      const len = Math.hypot(p.x, p.z)
      if (len < 1) continue
      const n = Math.floor(len / 1.05)
      // Sideways offset and a perpendicular sway, so the way curves like a worn path rather than a ruler line.
      const side = Math.sign(Math.sin(p.x * 3.7 + p.z * 1.9)) || 1
      const nx = p.x / len, nz = p.z / len
      for (let i = 1; i < n; i++) {
        const t = i / n
        const sway = Math.sin(t * Math.PI) * 1.5 * side
        const x = p.x * t - nz * sway
        const z = p.z * t + nx * sway
        const s = rng(i * 7919 + Math.floor(len))
        const rad = 0.38 + s() * 0.2
        const stone = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.04, 0.045 + s() * 0.03, 9), new THREE.MeshStandardMaterial({ color: s() < 0.3 ? (night ? '#94887c' : '#e3cfae') : col, roughness: 1, flatShading: true }))
        stone.position.set(x + (s() - 0.5) * 0.16, 0, z + (s() - 0.5) * 0.16)
        stone.rotation.y = s() * Math.PI
        stone.scale.set(1 + s() * 0.18, 1, 0.85 + s() * 0.3)
        this.scene.add(stone)
        // A couple of loose pebbles at the edge of every third stone: the path looks walked on.
        if (i % 3 === 0) {
          for (let k = 0; k < 3; k++) {
            const pr = 0.05 + s() * 0.06
            const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(pr, 0), pebbleMat)
            pebble.position.set(x + (s() - 0.5) * 0.9, pr * 0.5, z + (s() - 0.5) * 0.9)
            pebble.rotation.set(s() * 3, s() * 3, s() * 3)
            this.scene.add(pebble)
          }
        }
      }
    }
  }

  private archway(p: Portal, zh = false) {
    const g = new THREE.Group()
    const light = new THREE.MeshStandardMaterial({ color: '#f1d9a8', emissive: '#ffbf72', emissiveIntensity: this.sky.night ? 1.4 : 0.5, roughness: 0.6 })
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.2, 0.13), light)
      post.position.set(sx * 1.02, 1.1, 0)
      g.add(post)
    }
    const top = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.065, 8, 24, Math.PI), light)
    top.position.y = 2.2
    g.add(top)
    const shimmer = new THREE.Mesh(new THREE.CircleGeometry(0.92, 24, 0, Math.PI), new THREE.MeshBasicMaterial({ map: this.glow, color: '#ffd9a0', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }))
    shimmer.position.y = 2.2
    g.add(shimmer)
    const tag = textSprite(zh ? p.label.zh : p.label.en, { size: 34, k: 0.3 })
    tag.position.y = 3.42
    g.add(tag)
    this.archTags.push({ sp: tag, x: p.x, z: p.z })
    // Face the middle of the place, so you walk through it toward the edge.
    g.position.set(p.x, 0, p.z)
    g.rotation.y = Math.atan2(-p.x, -p.z) + Math.PI
    this.scene.add(g)
  }

  private build(def: PlaceDef, night: boolean) {
    const r = rng(def.id.length * 131 + 5)
    this.paths(def)
    const zh = document.documentElement.lang.startsWith('zh')

    // Trees and bushes live at the small obstacles, plus a ring beyond the edge so the clearing is enclosed.
    for (const o of def.obstacles) if (o.r <= 1) this.tree(o.x, o.z, 0.9 + r() * 0.5, 1)
    // The belt around the clearing is planted in clumps of two or three of different ages, so the tree line has
    // a skyline and depth instead of a row of identical lollipops at one height.
    const ring = Math.floor((def.radius * 2.2) / 2.4)
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2 + r() * 0.1
      const d = def.radius + 1.6 + r() * 5
      if (def.portals.some((p) => Math.hypot(p.x - Math.cos(a) * d, p.z - Math.sin(a) * d) < 4.2)) continue
      const pick = r()
      const kind = pick < 0.26 ? 'pine' : pick < 0.52 ? 'young' : 'round'
      const scale = kind === 'pine' ? 1.25 + r() * 0.55 : kind === 'young' ? 0.75 + r() * 0.35 : 1.05 + r() * 0.75
      this.tree(Math.cos(a) * d, Math.sin(a) * d, scale, 2, kind)
      // One or two companions, pulled in toward the place and offset along the arc.
      const extra = 1 + (r() < 0.55 ? 1 : 0)
      for (let k = 0; k < extra; k++) {
        const aa = a + (r() - 0.5) * 0.24
        const dd = d + (r() - 0.5) * 3.4
        const x = Math.cos(aa) * dd, z = Math.sin(aa) * dd
        if (def.portals.some((p) => Math.hypot(p.x - x, p.z - z) < 4.0)) continue
        this.tree(x, z, (kind === 'pine' ? 1.0 : 0.75) + r() * 0.55, 3 + k, r() < 0.3 ? 'young' : kind)
      }
    }

    for (const p of def.portals) {
      if (p.to === 'home') continue
      this.archway(p, zh)
      // A lamp on each side, so the way out is lit and you can see where it is from across the place.
      const len = Math.hypot(p.x, p.z) || 1
      const tx = -p.z / len, tz = p.x / len
      for (const sgn of [-1, 1]) this.lanternPost(p.x + tx * 2.4 * sgn - (p.x / len) * 0.6, p.z + tz * 2.4 * sgn - (p.z / len) * 0.6, null, 2.3)
    }
    // Tufts of grass: lots of little cones, so the ground has a grain instead of being a flat colour.
    const dummy = new THREE.Object3D()
    const tuftMat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, emissive: night ? '#1f4a30' : '#000000', emissiveIntensity: night ? 0.9 : 0 })
    windify(tuftMat, this.wind, 0.09, 0.38)
    const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.1, 0.38, 4), tuftMat, 230)
    const tc = night ? ['#7fb88a', '#6aa578', '#93c89c'] : ['#8fbf7a', '#6fa05e', '#a3cf84']
    for (let i = 0; i < 230; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (def.radius + 6)
      dummy.position.set(Math.cos(a) * d, 0.17, Math.sin(a) * d)
      dummy.rotation.set((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3)
      dummy.scale.set(0.8 + r() * 0.8, 0.7 + r() * 1.1, 0.8 + r() * 0.8)
      dummy.updateMatrix()
      tufts.setMatrixAt(i, dummy.matrix)
      tufts.setColorAt(i, new THREE.Color(tc[Math.floor(r() * tc.length)]!))
    }
    this.scene.add(tufts)
    // Bushes, flower drifts, rocks, a belt of mixed trees, and what belongs to this particular place.
    dressPlace(this.scene, def, night, r, this.wind, (x, z, rad, mats) => this.trees.push({ x, z, rad, mats, op: 1 }))

    if (def.id === 'yard') {
      const ex = buildExterior(this.opts.house, this.opts.wall)
      ex.group.traverse((o) => {
        const l = o as THREE.PointLight
        if (l.isPointLight) l.visible = night
      })
      // The exterior brings its own round lawn. Ours is wider; keep its house, drop its ground disc.
      ex.group.children.slice(0, 2).forEach((c) => c.removeFromParent())
      this.scene.add(ex.group)
      for (const sx of [-6.6, 6.6]) this.lanternPost(sx, 4.4, null, 2.2)
      // Four things to do in your own yard, each with a place to sit or stand.
      this.fishingSpot(-6.9, 6.3)
      this.chessSpot(6.6, 5.6)
      this.qinSpot(6.3, -2.6)
      this.teaSpot(-5.4, 8.9)
      this.flowerBed(-9.6, 1.4)
    } else if (def.id === 'plaza') {
      this.water(0, 0, 2.1)
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 1.8, 10), new THREE.MeshStandardMaterial({ color: PALETTE.stone, roughness: 1 }))
      col.position.y = 0.9
      this.scene.add(col)
      // The season's two things: a tree that stays lit, and a carousel that turns on its own.
      const tree = buildChristmasTree(night)
      tree.group.position.set(-7.8, 0, -6.6)
      this.scene.add(tree.group)
      this.props.push(tree)
      const carousel = buildCarousel(night)
      carousel.group.position.set(7.9, 0, -6.6)
      this.scene.add(carousel.group)
      this.props.push(carousel)
      for (const s of def.seats) this.bench(s.x, s.z, s.h + Math.PI)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8
        this.lanternPost(Math.cos(a) * 7.4, Math.sin(a) * 7.4, null, 2.6)
      }
    } else if (def.id === 'garden') {
      this.water(0, 0, 5.1)
      for (let i = 0; i < LANTERNS; i++) {
        const a = (i / LANTERNS) * Math.PI * 2 + Math.PI / LANTERNS
        this.lanternPost(Math.cos(a) * 8.9, Math.sin(a) * 8.9, i, 2.5)
      }
      for (const s of def.seats) this.cushion(s.x, s.z)
      // Reeds at the water's edge.
      for (let i = 0; i < 26; i++) {
        const a = r() * Math.PI * 2
        const reed = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1.1 + r() * 0.6, 5), new THREE.MeshStandardMaterial({ color: '#6c8c58', roughness: 1 }))
        reed.position.set(Math.cos(a) * 5.55, 0.55, Math.sin(a) * 5.55)
        this.scene.add(reed)
      }
    } else if (def.id === 'temple') {
      // A hall you can see into, a wooden fish in front of it, cushions where you would sit.
      this.templeHall(0, -7)
      this.woodenFish(0, -3.4)
      for (const s of def.seats) this.cushion(s.x, s.z)
      for (const [x, z] of [[-7.5, 2.5], [7.5, 2.5], [-7.5, 9], [7.5, 9]] as const) this.lanternPost(x, z, null, 2.3)
    } else if (def.id === 'lawn') {
      const mk = (rad: number, col: string, op: number) => {
        const m = new THREE.Mesh(new THREE.RingGeometry(rad - 0.12, rad, 64), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }))
        m.rotation.x = -Math.PI / 2
        m.position.y = 0.025
        this.scene.add(m)
      }
      // Eight rings that the beat lights one by one (see core/rhythm.ts). Dark until someone plays.
      for (let i = 0; i < MAX_LEVEL; i++) {
        const rad = 1.6 + i * 1.25
        const col = new THREE.Color().setHSL(0.13 - i * 0.022, 1, 0.58)
        const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
        const ring = new THREE.Mesh(new THREE.RingGeometry(rad - 0.24, rad + 0.24, 72), mat)
        ring.rotation.x = -Math.PI / 2
        ring.position.y = 0.04
        this.scene.add(ring)
        this.beatRings.push(mat)
      }
      // The old white guide rings, quieter now that the beat rings are the thing to look at.
      mk(3, '#fff6dc', 0.35)
      mk(6.5, '#fff6dc', 0.25)
      mk(10, '#fff6dc', 0.18)
      for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]] as const) {
        const d = new THREE.Mesh(new THREE.CircleGeometry(0.8, 20), new THREE.MeshBasicMaterial({ color: '#f2c66d', transparent: true, opacity: 0.7, depthWrite: false }))
        d.rotation.x = -Math.PI / 2
        d.position.set(x, 0.03, z)
        this.scene.add(d)
      }
    }
    if (night && !this.opts.reduceMotion) this.addFireflies(def)
  }

  private addFireflies(def: PlaceDef) {
    const n = 70
    const pos = new Float32Array(n * 3), seed = new Float32Array(n)
    const r = rng(99)
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = r() * (def.radius - 1)
      pos[i * 3] = Math.cos(a) * d
      pos[i * 3 + 1] = 0.4 + r() * 2.2
      pos[i * 3 + 2] = Math.sin(a) * d
      seed[i] = r() * 10
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, map: { value: this.glow } },
      vertexShader: `attribute float aSeed; varying float a; uniform float t;
        void main(){ vec3 p = position; p.x += sin(t*0.4+aSeed)*1.2; p.y += sin(t*0.8+aSeed*2.0)*0.4; p.z += cos(t*0.3+aSeed)*1.0;
          vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = 90.0/(-mv.z); a = 0.3+0.7*(0.5+0.5*sin(t*1.7+aSeed*3.0)); }`,
      fragmentShader: 'varying float a; uniform sampler2D map; void main(){ vec4 c = texture2D(map, gl_PointCoord); gl_FragColor = vec4(0.95,0.9,0.5, c.a*a); }',
    })
    this.fireflies = new THREE.Points(geo, mat)
    this.fireflies.frustumCulled = false
    this.scene.add(this.fireflies)
  }

  // ------------------------------------------------------------------ input

  private clearKeys = () => this.keys.clear()
  private onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return
    const k = e.key.toLowerCase()
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      this.keys.add(k)
      this.goal = null
      this.standUp()
      e.preventDefault()
    } else if (k === 'r') {
      this.resetCamera()
    } else if (k === 'e') {
      if (this.sitting) this.standUp()
      else if (!this.sit()) this.toggleNearLantern()
    } else if (k === 'q') this.wave()
  }
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase())

  private onWheel = (e: WheelEvent) => {
    e.preventDefault()
    this.wantDist = Math.min(24, Math.max(8, this.wantDist * (1 + Math.sign(e.deltaY) * 0.08)))
  }
  private onDown = (e: PointerEvent) => {
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId)
    } catch {
      /* synthetic pointer without a capture slot */
    }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.pointers.size === 1) this.down = { x: e.clientX, y: e.clientY, t: performance.now(), az: this.az, pitch: this.pitch }
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      this.pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      this.down = null
    }
  }
  private onMove = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId)
    if (!p) return
    p.x = e.clientX
    p.y = e.clientY
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      if (this.pinch) this.wantDist = Math.min(24, Math.max(8, this.wantDist * (this.pinch / d)))
      this.pinch = d
    } else if (this.down) {
      const dx = e.clientX - this.down.x
      if (Math.abs(dx) > 8) this.az = this.down.az - dx * 0.006
    }
  }
  private onUp = (e: PointerEvent) => {
    const had = this.pointers.delete(e.pointerId)
    if (!had) return
    const d = this.down
    this.down = null
    if (this.pointers.size === 0) this.pinch = 0
    if (!d) return
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y)
    if (moved < 8 && performance.now() - d.t < 600) {
      // A second tap in the same place puts the camera back behind the shoulders.
      const now = performance.now()
      if (now - this.lastTap < 300) this.resetCamera()
      this.lastTap = now
      this.tap(e.clientX, e.clientY)
    }
  }

  /** Back behind the avatar, at the height a person would film a friend from. */
  resetCamera() {
    this.pitch = 0.30
    this.wantDist = 11
    this.az = this.self.facing + Math.PI
  }

  private tap(cx: number, cy: number) {
    const r = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
    const hit = this.raycaster.intersectObjects(this.pickables, false)[0]
    if (hit?.object.userData.bed) {
      this.opts.onBed?.()
      return
    }
    const pastime = hit?.object.userData.pastime as PastimeId | undefined
    if (pastime) {
      const p = this.pastimes.find((x) => x.id === pastime)
      if (p) {
        if (Math.hypot(this.self.position.x - p.x, this.self.position.z - p.z) < 3.2) this.opts.onPastime?.(pastime)
        else this.walkTo(p.x + (this.self.position.x > p.x ? 1.3 : -1.3), p.z + 1.1)
      }
      return
    }
    const idx = hit?.object.userData.lantern as number | undefined
    if (idx !== undefined) {
      const l = this.lanternMeshes[idx]!
      // Close enough: light it. Otherwise walk over to it first.
      if (Math.hypot(this.self.position.x - l.x, this.self.position.z - l.z) < 2.6) this.opts.onLantern(idx, !l.on)
      else this.walkTo(l.x + (this.self.position.x > l.x ? 1.2 : -1.2), l.z)
      return
    }
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const p = new THREE.Vector3()
    if (this.raycaster.ray.intersectPlane(plane, p)) this.walkTo(p.x, p.z)
  }

  // ------------------------------------------------------------------ frame

  private nearestSeat() {
    let best: { x: number; z: number; h: number } | null = null
    let bd = 1.7
    for (const s of this.opts.place.seats) {
      const d = Math.hypot(this.self.position.x - s.x, this.self.position.z - s.z)
      if (d < bd) {
        bd = d
        best = s
      }
    }
    return best
  }
  private nearestLantern(): number | null {
    let best: number | null = null
    let bd = 2.6
    this.lanternMeshes.forEach((l, i) => {
      const d = Math.hypot(this.self.position.x - l.x, this.self.position.z - l.z)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    return best
  }

  private bubble(parent: THREE.Object3D, k: Emote, pv: PeerView | null) {
    const sp = textSprite(EMOTE_GLYPH[k], { size: 40, bg: 'rgba(255,250,240,0.9)', fg: '#a8543a' })
    sp.position.set(0, 2.55, 0)
    parent.add(sp)
    setTimeout(() => {
      parent.remove(sp)
      ;(sp.material as THREE.SpriteMaterial).map?.dispose()
      sp.material.dispose()
    }, 2400)
    void pv
  }

  private resize() {
    const w = this.opts.container.clientWidth, h = this.opts.container.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    // On a tall phone the view is narrow: back the camera off a little so the avatar and its surroundings both fit.
    this.camera.fov = w / h < 0.8 ? 50 : 42
    this.camera.updateProjectionMatrix()
  }

  /**
   * Lights the lawn's rings: `level` rings glow and swell on every beat of `bpm`. Pass bpm 0 to stop the swell (rings that
   * are lit stay softly lit). The beat is read from the wall clock, so everyone on the lawn swells together.
   */
  setBeat(level: number, bpm: number) {
    this.beatLevel = Math.max(0, Math.min(MAX_LEVEL, Math.round(level)))
    this.beatBpm = bpm
  }
  /** Somebody else landed a beat: every lit ring flares for a moment. Strength 0..1. */
  flashBeat(strength: number) {
    this.beatFlash = Math.max(this.beatFlash, 0.35 + 0.65 * Math.max(0, Math.min(1, strength)))
  }
  private updateArchTags() {
    const p = this.self.position
    for (const a of this.archTags) {
      const d = Math.hypot(p.x - a.x, p.z - a.z)
      ;(a.sp.material as THREE.SpriteMaterial).opacity = Math.max(0, Math.min(1, (d - 3.2) / 3))
    }
  }
  private updateBeat(dt: number) {
    this.updateArchTags()
    if (!this.beatRings.length) return
    const swell = this.beatBpm > 0 ? Math.exp(-beatPhase(Date.now(), this.beatBpm) * 5) : 0
    this.beatFlash = Math.max(0, this.beatFlash - dt * 1.8)
    for (let i = 0; i < this.beatRings.length; i++) {
      const target = i < this.beatLevel ? 0.55 + 0.45 * swell + 0.35 * this.beatFlash : 0
      const m = this.beatRings[i]!
      m.opacity += (target - m.opacity) * Math.min(1, dt * 8)
    }
  }

  private frame = (now: number) => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.t += dt
    this.step(dt)
    this.wind.value += dt
    for (const p of this.props) p.tick(this.t, dt)
    this.updateBeat(dt)
    this.renderer.render(this.scene, this.camera)
  }

  /** A tree between the camera and the avatar, or right beside the camera, turns see-through so it never fills the screen. */
  private fadeBlockingTrees(dt: number) {
    const c = this.camera.position, t = this.camTarget
    const vx = t.x - c.x, vz = t.z - c.z
    const len2 = vx * vx + vz * vz || 1
    for (const tr of this.trees) {
      const u = Math.max(0, Math.min(1, ((tr.x - c.x) * vx + (tr.z - c.z) * vz) / len2))
      const onLine = Math.hypot(c.x + vx * u - tr.x, c.z + vz * u - tr.z) < tr.rad + 0.8
      const nearCam = Math.hypot(tr.x - c.x, tr.z - c.z) < tr.rad + 3.2
      const want = onLine || nearCam ? 0.18 : 1
      if (Math.abs(tr.op - want) < 0.005) continue
      tr.op += (want - tr.op) * Math.min(1, dt * 7)
      for (const m of tr.mats) m.opacity = tr.op
    }
  }

  private step(dt: number) {
    const o = this.opts
    // --- input to motion
    let ix = this.stick.x, iy = this.stick.y // iy: up on the stick is forward
    if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1
    if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1
    if (this.keys.has('w') || this.keys.has('arrowup')) iy += 1
    if (this.keys.has('s') || this.keys.has('arrowdown')) iy -= 1
    const mag = Math.hypot(ix, iy)
    if (mag > 0.08 && this.sitting) this.standUp()
    const sx = Math.sin(this.az), cz = Math.cos(this.az)
    const p = this.self.position
    let nx = p.x, nz = p.z
    if (mag > 0.08) {
      const k = Math.min(1, mag)
      // Forward is away from the camera; right is to its right.
      const fx = -sx, fz = -cz, rx = cz, rz = -sx
      nx += ((fx * iy + rx * ix) / mag) * k * this.self.speed * dt
      nz += ((fz * iy + rz * ix) / mag) * k * this.self.speed * dt
      this.goal = null
    } else if (this.goal && !this.sitting) {
      const dx = this.goal.x - p.x, dz = this.goal.z - p.z
      const d = Math.hypot(dx, dz)
      if (d < 0.12) this.goal = null
      else {
        const s = Math.min(d, this.self.speed * dt)
        nx += (dx / d) * s
        nz += (dz / d) * s
      }
    }
    if (!this.sitting) {
      const r = resolveMove(o.place, nx, nz)
      // Blocked all the way (walking into a wall): stop walking toward it instead of pushing forever.
      if (this.goal && Math.hypot(r.x - nx, r.z - nz) > 0.15 && Math.hypot(r.x - p.x, r.z - p.z) < 0.002) this.goal = null
      this.self.goTo(r.x, r.z)
    }
    if (this.wavingUntil && this.t > this.wavingUntil) {
      this.wavingUntil = 0
      if (this.self.pose === 'wave') this.self.pose = this.sitting ? 'sit' : 'stand'
    }
    this.self.update(dt, this.t)

    // --- portals: walk into one and you go
    this.portalCooldown = Math.max(0, this.portalCooldown - dt)
    const portal = portalAt(o.place, p.x, p.z)
    if (portal && this.portalCooldown === 0 && (mag > 0.08 || this.goal || this.self.moving)) {
      this.portalCooldown = 2
      o.onPortal(portal)
    }

    // --- what is within reach
    const near = { seat: !!this.nearestSeat(), lantern: this.nearestLantern(), sitting: this.sitting }
    const key = `${near.seat}|${near.lantern}|${near.sitting}`
    if (key !== this.lastNear) {
      this.lastNear = key
      o.onNear(near)
    }

    // --- tell the others, ten times a second
    if (this.t - this.lastSent > 0.1) {
      this.lastSent = this.t
      const a: Anim = this.sitting ? 'sit' : this.self.pose === 'wave' ? 'wave' : this.self.moving ? 'walk' : 'idle'
      o.onSelf(p.x, p.z, this.self.facing, a)
    }

    // --- the other people: glide to where they are
    for (const pv of this.peers.values()) {
      const pe = pv.peer
      const g = pv.avatar.position
      if (Math.hypot(pe.x - g.x, pe.z - g.z) > 8) pv.avatar.place(pe.x, pe.z)
      pv.avatar.goTo(pe.x, pe.z)
      if (!pv.avatar.moving) pv.avatar.face(pe.h)
      if (pe.a === 'sit' && pv.avatar.pose !== 'wave') pv.avatar.pose = 'sit'
      else if (pv.avatar.pose === 'sit' && pe.a !== 'sit') pv.avatar.pose = 'stand'
      pv.avatar.update(dt, this.t)
      pv.tag.position.set(g.x, 1.95 + (pe.a === 'sit' ? -0.2 : 0), g.z)
    }

    // --- water, fireflies
    for (const m of this.ripples) m.uniforms.t!.value = this.t
    if (this.fireflies) (this.fireflies.material as THREE.ShaderMaterial).uniforms.t!.value = this.t
    for (const l of this.lanternMeshes) if (l.on) (l.glow.material as THREE.SpriteMaterial).opacity = 0.85 + Math.sin(this.t * 3 + l.x) * 0.1

    // --- camera: follow, with a little lag so it feels like a camera and not a rail
    this.dist += (this.wantDist - this.dist) * Math.min(1, dt * 6)
    this.camTarget.lerp(new THREE.Vector3(p.x, 1.4, p.z), Math.min(1, dt * 5))
    const pitch = this.pitch
    const h = Math.cos(pitch) * this.dist, v = Math.sin(pitch) * this.dist
    this.camera.position.set(this.camTarget.x + Math.sin(this.az) * h, this.camTarget.y + v, this.camTarget.z + Math.cos(this.az) * h)
    this.camera.lookAt(this.camTarget)
    this.fadeBlockingTrees(dt)
  }
}
