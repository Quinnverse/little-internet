import * as THREE from 'three'
import {
  VILLA,
  findPath,
  floorOf,
  isReservedCell,
  type DecorKind,
  type FloorId,
  type House,
  type LightMode,
  type MemoryKind,
  type Walkable,
  type WallId,
} from '../core/room.ts'
import {
  buildAnsweringTable,
  buildFixture,
  buildChair,
  buildDecor,
  buildDesk,
  buildMemory,
  buildPetBed,
  buildRug,
  buildShelf,
  buildShell,
  type BuildCtx,
  type Shell,
} from './builders.ts'
import { buildExterior, type Exterior } from './exterior.ts'
import { kitDecor, kitExterior, kitExteriorGlows, kitFurniture, kitMemory, kitShell } from './kit.ts'
import { getAnimations, getModel, kitReady } from './models.ts'
import { mat } from './materials.ts'
import { Pet, type PetState } from './pet.ts'
import { Avatar } from './avatar.ts'
import { slotPosesFor, type SlotPose } from './slots.ts'

export type HomeData = {
  house: House
  wall: WallId
  floor: FloorId
  light: LightMode
  decor: { id: string; kind: DecorKind; x: number; z: number; rot: number }[]
  memory: { id: string; kind: MemoryKind; slot: string; title: string; thumbUrl?: string }[]
  welcome: boolean
  pet: { enabled: boolean; name: string; color: string }
}

export type ViewOptions = {
  /** Container that holds the canvas (position: relative). */
  container: HTMLElement
  /** Layer for DOM hotspots, normally the same as the container. */
  label: (id: string) => string
  /** Optional inline SVG for a hotspot's dot. */
  icon?: (id: string) => string
  onPick: (id: string) => void
  onCell?: (x: number, z: number) => void
  /** Fired when the owner taps bare floor and the avatar walks there (explore mode). */
  onWalk?: () => void
  /** Ids that get a visible hotspot button. Memory objects are added automatically. */
  hotspots: string[]
  reduceMotion: boolean
  onHover?: (id: string | null) => void
  /** The GPU context was lost and could not be restored in time; show the owner a real choice. */
  onContextLost?: () => void
  /** The GPU context came back and the scene was redrawn. */
  onContextRestored?: () => void
}

type Hot = { id: string; el: HTMLButtonElement; anchor: () => THREE.Vector3; wall?: number; half?: number }

const TARGET = new THREE.Vector3(3, 1.0, 3)
/** Closest the camera may get to its target: close enough to read a diary page or a mug's pattern. */
const MIN_RADIUS = 1.1
const TIP_SIDE: Record<string, string> = { diary: 'left', computer: 'top', shelf: 'top', voice: 'left' }
const ANCHORS: Record<string, [number, number, number]> = {
  // The four furniture entrances sit on furniture that is really there; these are only used when the model
  // anchors are missing (the drawn fallback room, or a screen that has not measured itself yet).
  wardrobe: [0.38, 1.25, 1.55],
  mailbox: [0.16, 1.28, 3.55],
  cabinet: [3.2, 0.95, 0.3],
  album: [1.0, 1.85, 0.05],
  diary: [0.62, 1.05, 0.5],
  computer: [1.4, 1.5, 0.45],
  voice: [0.4, 1.0, 2.4],
  shelf: [5.0, 2.85, 0.3],
  window: [3.2, 1.85, 0.1],
  door: [0.05, 1.25, 4.5],
}

export function isNightNow(mode: LightMode, hour = new Date().getHours()): boolean {
  if (mode === 'day') return false
  if (mode === 'night') return true
  return hour < 6 || hour >= 18
}

export class RoomView {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.04, 80)
  readonly pet: Pet
  /** The owner's on-screen character. Walks where you tap; Boo follows. */
  readonly avatar: Avatar
  private followPet = true
  private opts: ViewOptions
  private root = new THREE.Group()
  private dynamic = new THREE.Group()
  private shell!: Shell
  private ctx: BuildCtx = { lamps: [], glows: [] }
  private sun = new THREE.DirectionalLight('#fff1d6', 2.4)
  private hemi = new THREE.HemisphereLight('#dff0ff', '#c9b79c', 0.9)
  private ambient = new THREE.AmbientLight('#ffffff', 0.2)
  private data: HomeData | null = null
  private night = false
  private nightMix = 0
  private led: THREE.MeshStandardMaterial | null = null
  private hots: Hot[] = []
  private hotLayer: HTMLElement
  private last = performance.now()
  private elapsed = 0
  private raf = 0
  private disposed = false
  private dirty = true
  private visible = true
  private ro: ResizeObserver
  private io: IntersectionObserver
  private raycaster = new THREE.Raycaster()
  /** Soft light that rides with the camera and fades in when you zoom close, so details stay readable. */
  private fill = new THREE.PointLight('#fff1dc', 0, 9, 1.4)
  private pickRoots: THREE.Object3D[] = []
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private decorMode = false
  private grid = new THREE.Group()
  private selected: string | null = null
  private ring: THREE.Mesh
  private objects = new Map<string, THREE.Object3D>()
  private doorOpen = 0
  private doorTarget = 0
  private lastHover: string | null = null
  private ext: Exterior | null = null
  private kitUsed = false
  /** Hotspot positions read from the models' hs_* empties. */
  private anchorsKit = new Map<string, THREE.Vector3>()
  private staticLamps = 0
  private staticGlows = 0
  readonly softwareRenderer: boolean
  private lastShadowUpdate = -Infinity
  /** When the "what am I standing next to" pass last ran. */
  private lastNearCheck = -Infinity
  private mode: 'home' | 'exterior' = 'home'
  private extDoor = 0
  private extDoorTarget = 0
  private hotIds: string[]
  private extraAnchors = new Map<string, THREE.Vector3>()
  /** The hotspot the guide is pointing at, if any. */
  private goalId: string | null = null
  /** The house currently drawn: its floor grid and the slot positions that go with it. */
  private plan = floorOf('cabin')
  private slotPoses: Record<string, SlotPose> = slotPosesFor('cabin')
  /** Camera target/pan bounds follow the house, so a wider villa can be looked at and walked in. */
  private panMin = new THREE.Vector3(-0.5, 0.05, -0.5)
  private panMax = new THREE.Vector3(6.5, 2.4, 6.5)
  private homeTarget = new THREE.Vector3(3, 1.0, 3)

  // Camera rig
  private az = Math.PI / 4
  private pol = 1.0
  private radius = 12
  private tgt = TARGET.clone()
  private want = { az: Math.PI / 4, pol: 1.0, radius: 12, tgt: TARGET.clone() }
  private vAz = 0
  private baseRadius = 12
  private basePol = 1.0
  /** True once the owner has zoomed by hand; after that the framing follows the window, not the house. */
  private userZoomed = false
  /** 'life' = lower, closer, human-eye feel; 'layout' = higher isometric for arranging. */
  private cameraMode: 'life' | 'layout' = 'life'
  private get modePol() { return this.cameraMode === 'life' ? 1.12 : 0.92 }
  private get modeRadiusFactor() { return this.cameraMode === 'life' ? 0.86 : 1 }
  private pointers = new Map<number, { x: number; y: number }>()
  private pinch = 0
  private downAt = { x: 0, y: 0, t: 0 }
  private moved = 0
  private panning = false
  private lastTap = { t: 0, x: 0, y: 0 }
  private mid = { x: 0, y: 0 }
  /** Owner asked to see the room with the walls cut away (dollhouse view). */
  private wallsCut = false

  constructor(opts: ViewOptions) {
    this.opts = opts
    this.hotIds = opts.hotspots
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false })
    const gl = this.renderer.getContext()
    const debugRenderer = gl.getExtension('WEBGL_debug_renderer_info')
    const rendererName = debugRenderer ? String(gl.getParameter(debugRenderer.UNMASKED_RENDERER_WEBGL)) : ''
    const software = /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(rendererName)
    this.softwareRenderer = software
    this.renderer.setPixelRatio(software ? 0.75 : Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.shadowMap.enabled = !software
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    const el = this.renderer.domElement
    el.className = 'room-canvas'
    el.style.touchAction = 'none'
    el.setAttribute('aria-hidden', 'true')
    opts.container.prepend(el)
    this.hotLayer = opts.container

    this.scene.add(this.root, this.dynamic, this.hemi, this.ambient, this.sun, this.sun.target, this.fill)
    this.sun.position.set(8, 9, -8)
    this.sun.target.position.set(3, 0, 3)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    const sc = this.sun.shadow.camera
    sc.left = -9
    sc.right = 9
    sc.top = 9
    sc.bottom = -9
    sc.near = 1
    sc.far = 40
    this.sun.shadow.bias = -0.0005
    this.sun.shadow.normalBias = 0.03
    this.sun.shadow.radius = 4

    this.pet = new Pet('white', opts.reduceMotion)
    if (kitReady()) this.pet.useModel(getModel('pet_ghost')!, getAnimations('pet_ghost'))
    this.scene.add(this.pet.group)
    this.avatar = new Avatar(opts.reduceMotion)
    this.scene.add(this.avatar.group)
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.42, 36),
      new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.95, depthWrite: false }),
    )
    this.ring.rotation.x = -Math.PI / 2
    this.ring.visible = false
    this.scene.add(this.ring, this.grid)
    this.grid.visible = false

    // Phones drop WebGL contexts when the tab is backgrounded or memory is tight. preventDefault on `lost`
    // tells the browser we want it back; on `restored` three.js rebuilds GPU resources and we redraw.
    el.addEventListener('webglcontextlost', this.onLost)
    el.addEventListener('webglcontextrestored', this.onRestored)
    el.addEventListener('contextmenu', (ev) => ev.preventDefault())
    el.addEventListener('pointerdown', this.onDown)
    el.addEventListener('pointermove', this.onMove)
    el.addEventListener('pointerup', this.onUp)
    el.addEventListener('pointercancel', this.onUp)
    el.addEventListener('wheel', this.onWheel, { passive: false })
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(opts.container)
    this.io = new IntersectionObserver((e) => {
      this.visible = e[0]?.isIntersecting ?? true
      if (this.visible) this.dirty = true
    })
    this.io.observe(opts.container)
    document.addEventListener('visibilitychange', this.onVis)
    this.resize()
    this.loop()
  }

  // ---------------------------------------------------------------- data

  /**
   * Adopt the house being drawn: its floor grid, its slot positions, the camera's frame and the bounds it
   * may pan to. Everything that used to assume a 6×6 cabin comes through here.
   */
  private adoptPlan(house: House) {
    this.plan = floorOf(house)
    this.slotPoses = slotPosesFor(house)
    const { w, d } = this.plan
    this.panMin.set(-0.5, 0.05, -0.5)
    this.panMax.set(w + 0.5, 2.4, d + 0.5)
    this.homeTarget.set(w / 2, 1.0, d / 2)
    this.want.tgt.copy(this.homeTarget)
    this.resize()
  }

  setData(data: HomeData) {
    const prev = this.data
    this.data = data
    this.adoptPlan(data.house)
    this.pet.setColor(data.pet.color)
    this.pet.group.visible = data.pet.enabled
    const skinChanged =
      !prev || prev.house !== data.house || prev.wall !== data.wall || prev.floor !== data.floor || prev.welcome !== data.welcome || this.kitUsed !== kitReady()
    if (skinChanged) this.buildStatic(data)
    this.buildDynamic(data)
    if (!prev) {
      // Arrive near the front door with Boo close by.
      this.avatar.place(2.5, 4.2)
      this.pet.placeAt('rug')
    }
    this.setNight(isNightNow(data.light), true)
    this.buildHotspots()
    this.dirty = true
  }

  private buildStatic(data: HomeData) {
    disposeTree(this.root)
    this.root.clear()
    this.ctx.lamps.length = 0
    this.ctx.glows.length = 0
    this.pickRoots = []
    this.anchorsKit.clear()
    this.kitUsed = kitReady()
    if (this.kitUsed) {
      // Blender models (assets/blender). The code-drawn version below is the fallback.
      this.shell = kitShell(data.house, data.wall, data.floor, this.ctx)
      this.root.add(this.shell.group)
      const f = kitFurniture(this.ctx, data.welcome, data.house)
      this.led = f.led
      this.root.add(f.group)
      this.pickRoots.push(...f.picks, this.shell.doorPivot)
      const glass = this.shell.walls[0]!.group.getObjectByName('window_glass')
      if (glass) this.pickRoots.push(glass)
      this.root.updateMatrixWorld(true)
      const HS: Record<string, string> = { diary: 'hs_diary', computer: 'hs_computer', voice: 'hs_voice', shelf: 'hs_shelf', window: 'hs_window', door: 'hs_door', export: 'hs_export' }
      for (const [id, n] of Object.entries(HS)) {
        const o = this.root.getObjectByName(n)
        if (o) this.anchorsKit.set(id, o.getWorldPosition(new THREE.Vector3()))
      }
      // Furniture that is its own door: the dot sits at the middle of the actual piece, whatever its model is.
      for (const o of this.pickRoots) {
        const id = o.userData.pick
        if (typeof id !== 'string' || this.anchorsKit.has(id)) continue
        const box = new THREE.Box3().setFromObject(o)
        if (!box.isEmpty()) this.anchorsKit.set(id, box.getCenter(new THREE.Vector3()))
      }
      this.doorTarget = this.doorOpen
      this.staticLamps = this.ctx.lamps.length
      this.staticGlows = this.ctx.glows.length
      this.addHouseCharacter(data)
      return
    }
    this.shell = buildShell(data.house, data.wall, data.floor, this.ctx)
    this.root.add(this.shell.group)
    const desk = buildDesk(this.ctx)
    const chair = buildChair()
    const shelf = buildShelf()
    // The drawn fallback has no Blender models, so the four furniture doors are drawn here as well.
    const wardrobe = buildFixture('wardrobe')
    wardrobe.position.set(0.38, 0, 1.55)
    wardrobe.rotation.y = Math.PI / 2
    wardrobe.userData.pick = 'wardrobe'
    const mailbox = buildFixture('mailbox')
    mailbox.position.set(0.16, 1.28, 3.55)
    mailbox.rotation.y = Math.PI / 2
    mailbox.userData.pick = 'mailbox'
    const chest = buildFixture('dresser')
    chest.position.set(3.2, 0, 0.3)
    chest.userData.pick = 'cabinet'
    const album = buildFixture('album')
    album.position.set(1.0, 0.0, 0.55)
    album.userData.pick = 'album'
    const table = buildAnsweringTable(this.ctx, data.welcome)
    const bed = buildPetBed()
    const rug = buildRug(data.wall)
    this.led = table.led
    this.root.add(desk, chair, shelf, table.group, bed, rug, wardrobe, mailbox, chest, album)
    this.pickRoots.push(desk, shelf, table.group, bed, wardrobe, mailbox, chest, album)
    // Door pivot and window hit area live inside the wall groups.
    this.pickRoots.push(this.shell.doorPivot)
    this.shell.walls[0]!.group.traverse((o) => {
      if (o.userData.pick === 'window') this.pickRoots.push(o)
    })
    this.doorTarget = this.doorOpen
    this.staticLamps = this.ctx.lamps.length
    this.staticGlows = this.ctx.glows.length
    this.addHouseCharacter(data)
  }

  /**
   * The villa is not a recoloured cabin: it is two rooms. A half-height partition stands on the line x = 5
   * with a single doorway on row 4, so the reading nook is a room you walk into rather than a corner you
   * drift into — the walk grid refuses every other crossing. The partition's cap carries the two keepsake
   * spots that only exist in this home (see HOUSE_SPECS in core/room.ts).
   */
  private addHouseCharacter(data: HomeData) {
    if (data.house !== 'villa') return
    const g = new THREE.Group()
    const wallMat = mat('#f4efe4', { roughness: 0.9 })
    const capMat = mat('#d9c7a8', { roughness: 0.75 })
    const PART_X = VILLA.partitionX
    const H = 0.82
    const door0 = VILLA.doorRow
    const door1 = VILLA.doorRow + 1
    // Two runs of wall with the doorway between them.
    for (const [z0, z1] of [
      [0, door0],
      [door1, this.plan.d],
    ] as const) {
      const len = z1 - z0
      if (len <= 0.02) continue
      const part = new THREE.Mesh(new THREE.BoxGeometry(0.16, H, len), wallMat)
      part.position.set(PART_X, H / 2, (z0 + z1) / 2)
      part.castShadow = true
      part.receiveShadow = true
      // The cap doubles as the nook's display ledge (slots ledge-1 / ledge-2).
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, len), capMat)
      cap.position.set(PART_X, H + 0.03, (z0 + z1) / 2)
      cap.castShadow = true
      cap.receiveShadow = true
      g.add(part, cap)
    }
    // Two posts frame the doorway, so the way through reads as a way through.
    for (const z of [door0, door1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 0.2), wallMat)
      post.position.set(PART_X, 0.8, z)
      post.castShadow = true
      post.receiveShadow = true
      g.add(post)
    }
    // A rug tone marks the nook floor, so the second room is visible at a glance.
    const nook = new THREE.Mesh(
      new THREE.PlaneGeometry(this.plan.w - PART_X - 0.2, this.plan.d - 0.4),
      new THREE.MeshStandardMaterial({ color: '#e8dcc4', roughness: 1 }),
    )
    nook.rotation.x = -Math.PI / 2
    nook.position.set((PART_X + this.plan.w) / 2, 0.012, this.plan.d / 2)
    nook.receiveShadow = true
    g.add(nook)
    g.userData.houseCharacter = true
    this.root.add(g)
  }

  private buildDynamic(data: HomeData) {
    // Remove old dynamic content; lamps and glows registered by static parts stay.
    this.ctx.lamps.length = this.staticLamps
    this.ctx.glows.length = this.staticGlows
    this.pickRoots = this.pickRoots.filter((o) => !o.userData.dyn)
    disposeTree(this.dynamic)
    this.dynamic.clear()
    this.objects.clear()
    for (const d of data.decor) {
      const g = new THREE.Group()
      g.add(this.kitUsed ? kitDecor(d.kind, this.ctx) : buildDecor(d.kind, this.ctx))
      g.position.set(d.x + 0.5, 0, d.z + 0.5)
      g.rotation.y = (d.rot * Math.PI) / 2
      g.userData.pick = `decor:${d.id}`
      g.userData.dyn = true
      this.dynamic.add(g)
      this.pickRoots.push(g)
      this.objects.set(`decor:${d.id}`, g)
    }
    for (const m of data.memory) {
      const pose = this.slotPoses[m.slot]
      if (!pose) continue
      const look = { title: m.title }
      const g = new THREE.Group()
      g.add(this.kitUsed ? kitMemory(m.kind, look, this.ctx) : buildMemory(m.kind, look, this.ctx))
      g.position.set(pose.x, pose.y, pose.z)
      g.rotation.y = pose.rotY
      g.userData.pick = `memory:${m.id}`
      g.userData.dyn = true
      this.dynamic.add(g)
      this.pickRoots.push(g)
      this.objects.set(`memory:${m.id}`, g)
      if (m.thumbUrl) this.loadThumb(g, m.thumbUrl)
    }
    this.rebuildGrid()
    this.updateSelection()
  }

  private loadThumb(g: THREE.Object3D, url: string) {
    new THREE.TextureLoader().load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace
        const img = tex.image as { width: number; height: number }
        g.traverse((o) => {
          const m = o as THREE.Mesh
          if (!m.userData.face || !m.isMesh) return
          m.geometry.computeBoundingBox()
          const size = m.geometry.boundingBox!.getSize(new THREE.Vector3()).multiply(m.scale)
          const want = size.x / Math.max(size.y, 1e-6)
          const have = img.width / img.height
          if (have > want) {
            tex.repeat.set(want / have, 1)
            tex.offset.set((1 - want / have) / 2, 0)
          } else {
            tex.repeat.set(1, have / want)
            tex.offset.set(0, (1 - have / want) / 2)
          }
          ;(m.material as THREE.MeshStandardMaterial).map = tex
          ;(m.material as THREE.MeshStandardMaterial).needsUpdate = true
        })
        this.dirty = true
      },
      undefined,
      () => undefined,
    )
  }

  // ---------------------------------------------------------------- hotspots

  private buildHotspots() {
    for (const h of this.hots) h.el.remove()
    this.hots = []
    const mk = (id: string, anchor: () => THREE.Vector3, small = false, wall?: number) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = `hotspot${small ? ' hotspot-small' : ''}`
      el.dataset.id = id
      if (TIP_SIDE[id]) el.dataset.tip = TIP_SIDE[id]!
      el.setAttribute('aria-label', this.opts.label(id))
      el.innerHTML = `<span class="hot-dot">${this.opts.icon?.(id) ?? ''}</span><span class="hot-tip"></span>`
      ;(el.querySelector('.hot-tip') as HTMLElement).textContent = this.opts.label(id)
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        this.opts.onPick(id)
      })
      el.addEventListener('pointerenter', () => this.hover(id))
      el.addEventListener('pointerleave', () => this.hover(null))
      el.addEventListener('focus', () => this.hover(id))
      el.addEventListener('blur', () => this.hover(null))
      // Let drags through to the canvas.
      this.hotLayer.appendChild(el)
      this.hots.push({ id, el, anchor, wall })
      el.classList.toggle('is-goal', !!this.goalId && id === this.goalId)
    }
    for (const id of this.hotIds) {
      const extra = this.extraAnchors.get(id)
      if (extra) mk(id, () => extra.clone())
      else if (id === 'pet') {
        mk(id, () => new THREE.Vector3(this.pet.position.x, (this.mode === 'exterior' ? 0.14 : 0) + 1.05, this.pet.position.z))
      } else {
        const k = this.anchorsKit.get(id)
        const a = ANCHORS[id]
        const at = k ?? (a ? new THREE.Vector3(...a) : null)
        if (at) mk(id, () => at.clone(), false, id === 'window' ? 0 : id === 'door' ? 1 : undefined)
      }
    }
    if (this.mode === 'home') for (const m of this.data?.memory ?? []) {
      const pose = this.slotPoses[m.slot]
      if (!pose) continue
      mk(`memory:${m.id}`, () => new THREE.Vector3(pose.x, pose.y + 0.28, pose.z), true, pose.wall ? 1 : undefined)
    }
  }

  /** Rebuilds the hotspot buttons (after a language change). */
  refreshHotspots() {
    this.buildHotspots()
    this.applyGoal()
    this.dirty = true
  }

  /**
   * Point at the thing the guide is talking about. The dot pulses and shows its name, so the next step is
   * something you can see rather than something you have to remember.
   */
  setGoal(id: string | null) {
    if (this.goalId === id) return
    this.goalId = id
    this.applyGoal()
    this.dirty = true
  }

  private applyGoal() {
    for (const h of this.hots) h.el.classList.toggle('is-goal', !!this.goalId && h.id === this.goalId)
  }

  private hover(id: string | null) {
    if (this.lastHover === id) return
    this.lastHover = id
    for (const h of this.hots) h.el.classList.toggle('is-hover', h.id === id)
    this.setGlow(id)
    this.opts.onHover?.(id)
    this.dirty = true
  }

  private findRoot(id: string): THREE.Object3D | undefined {
    return id === 'pet' ? this.pet.group : this.pickRoots.find((r) => r.userData.pick === id)
  }

  private setGlow(id: string | null) {
    const paint = (root: THREE.Object3D, on: boolean) =>
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
        if (!m || !('emissive' in m)) return
        if (!m.userData.baseEmissive) m.userData.baseEmissive = { c: m.emissive.clone(), i: m.emissiveIntensity }
        const b = m.userData.baseEmissive as { c: THREE.Color; i: number }
        if (on) {
          m.emissive.set('#ffd9a0')
          m.emissiveIntensity = Math.max(b.i, 0.28)
        } else {
          m.emissive.copy(b.c)
          m.emissiveIntensity = b.i
        }
      })
    if (this.glowing) {
      const old = this.findRoot(this.glowing)
      if (old) paint(old, false)
      this.glowing = null
    }
    if (!id || id === 'door' || id === 'window') return
    const root = this.findRoot(id)
    if (root) {
      paint(root, true)
      this.glowing = id
    }
  }
  private glowing: string | null = null

  private updateHotspots() {
    if (!this.hots.length) return
    const w = this.renderer.domElement.clientWidth
    const h = this.renderer.domElement.clientHeight
    // Dots already on screen this frame, so a new one can be pushed clear of them.
    const placed: { x: number; y: number; half: number }[] = []
    for (const hot of this.hots) {
      const p = hot.anchor().project(this.camera)
      const rawX = ((p.x + 1) / 2) * w
      const rawY = ((1 - p.y) / 2) * h
      // The dot's own half size: measured once, so the clamp matches whatever touch target the CSS gives it.
      if (!hot.half) hot.half = hot.el.offsetWidth / 2 || 22
      const halfDot = hot.half
      // A dot whose object has left the picture goes with it. Half a dot of slack, so something just off the edge
      // still says "here I am"; anything further is nudged back inside and never sliced by the frame.
      let show = p.z < 1 && rawX > -halfDot && rawX < w + halfDot && rawY > -halfDot && rawY < h + halfDot
      if (hot.wall !== undefined) show = show && (this.shell.walls[hot.wall]?.alpha ?? 1) > 0.6
      if (this.decorMode && !hot.id.startsWith('memory:')) show = false
      hot.el.style.display = show ? '' : 'none'
      if (!show) continue
      const px = Math.min(w - halfDot - 1, Math.max(halfDot + 1, rawX))
      let py = Math.min(h - halfDot - 1, Math.max(halfDot + 1, rawY))
      // Two dots on top of each other means one of them cannot be tapped — and the one underneath would open the
      // wrong room. Push the later dot clear, keeping both inside the picture and both on their own object's side.
      for (let pass = 0; pass < 3; pass++) {
        const over = placed.find((q) => Math.abs(q.x - px) < q.half + halfDot && Math.abs(q.y - py) < q.half + halfDot)
        if (!over) break
        const step = over.half + halfDot + 2
        py = Math.min(h - halfDot - 1, Math.max(halfDot + 1, over.y + (py >= over.y ? step : -step)))
      }
      placed.push({ x: px, y: py, half: halfDot })
      hot.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`
      // Keep the name tag inside the screen: shift it away from the edge it would cross.
      const half = Math.min(80, hot.el.dataset.tip ? 0 : 70)
      const shift = half ? (px < half + 6 ? half + 6 - px : px > w - half - 6 ? w - half - 6 - px : 0) : 0
      hot.el.style.setProperty('--tip-shift', `${Math.round(shift)}px`)
      if (hot.el.dataset.tip === 'left') hot.el.toggleAttribute('data-flip', px < 150)
    }
  }

  // ---------------------------------------------------------------- modes and selection

  setDecorMode(on: boolean) {
    this.decorMode = on
    this.grid.visible = on
    if (!on) this.select(null)
    this.updateHotspots()
    this.dirty = true
  }

  select(id: string | null) {
    this.selected = id
    this.updateSelection()
    this.dirty = true
  }

  private updateSelection() {
    const o = this.selected ? this.objects.get(this.selected) : undefined
    this.ring.visible = !!o
    if (o) this.ring.position.set(o.position.x, 0.03 + (o.position.y > 0.2 ? o.position.y - 0.02 : 0), o.position.z)
  }

  private rebuildGrid() {
    disposeTree(this.grid)
    this.grid.clear()
    const taken = new Set((this.data?.decor ?? []).map((d) => `${d.x},${d.z}`))
    const house = this.data?.house ?? 'cabin'
    for (let z = 0; z < this.plan.d; z++) {
      for (let x = 0; x < this.plan.w; x++) {
        if (isReservedCell(x, z, house)) continue
        const free = !taken.has(`${x},${z}`)
        const t = new THREE.Mesh(
          new THREE.PlaneGeometry(0.9, 0.9),
          new THREE.MeshBasicMaterial({ color: free ? '#ffffff' : '#ffd166', transparent: true, opacity: free ? 0.2 : 0.12, depthWrite: false }),
        )
        t.rotation.x = -Math.PI / 2
        t.position.set(x + 0.5, 0.035, z + 0.5)
        this.grid.add(t)
      }
    }
  }

  // ---------------------------------------------------------------- visitor entrance

  /** Shows the front of the house instead of the room, with the pet waiting by the door. */
  showExterior(house: House, wall: WallId) {
    this.ext?.group.removeFromParent()
    this.ext = this.kitUsed ? kitExterior(house, wall) : buildExterior(house, wall)
    if (this.kitUsed) kitExteriorGlows(this.ext, this.ctx)
    this.scene.add(this.ext.group)
    for (const l of this.ext.lamps) {
      l.userData.base = l.intensity
      this.ctx.lamps.push(l)
    }
    this.root.visible = false
    this.dynamic.visible = false
    // The owner stands on the path in front of their own door, looking at it.
    this.avatar.group.visible = true
    this.avatar.place(0.55, 2.1, Math.PI)
    this.mode = 'exterior'
    this.sun.position.set(-5, 10, 10)
    this.sun.target.position.set(0, 0, 0)
    this.pet.frozen = true
    this.pet.placeXZ(this.ext.petSpot.x, this.ext.petSpot.z, 0.14)
    this.extraAnchors.set('bell', this.ext.bell.clone())
    if (this.ext.mailbox) this.extraAnchors.set('mailbox', this.ext.mailbox.clone())
    this.hotIds = ['bell', 'pet']
    this.buildHotspots()
    this.extDoor = this.extDoorTarget = 0
    this.jump(0.35, 1.3, Math.max(15, this.baseRadius * 1.15), new THREE.Vector3(0, 1.3, -0.5))
  }

  openFrontDoor() {
    this.extDoorTarget = 1
    this.dirty = true
  }

  get doorway(): THREE.Vector3 {
    return this.ext?.doorway.clone() ?? new THREE.Vector3()
  }

  /** Swaps the exterior for the room (call while the screen is faded out). */
  enterHome(hotspots: string[]) {
    if (this.ext) {
      for (const l of this.ext.lamps) this.ctx.lamps.splice(this.ctx.lamps.indexOf(l), 1)
      disposeTree(this.ext.group)
      this.ext.group.removeFromParent()
      this.ext = null
    }
    this.mode = 'home'
    this.root.visible = true
    this.dynamic.visible = true
    this.avatar.group.visible = true
    this.avatar.place(2.5, 4.2)
    this.sun.position.set(8, 9, -8)
    this.sun.target.position.set(3, 0, 3)
    this.pet.frozen = false
    this.pet.placeAt('door')
    this.pet.set('greet')
    this.extraAnchors.clear()
    this.hotIds = hotspots
    this.buildHotspots()
    this.jump(Math.PI / 4, this.basePol, this.baseRadius * 0.55, new THREE.Vector3(1.2, 1.2, 4))
    this.resetView()
    this.dirty = true
  }

  // ---------------------------------------------------------------- pet and door

  petState(s: PetState) {
    this.pet.set(s)
    this.dirty = true
  }

  setDoorOpen(open: boolean) {
    this.doorTarget = open ? 1 : 0
    this.dirty = true
  }

  // ---------------------------------------------------------------- camera

  rotateBy(rad: number) {
    this.want.az += rad
    this.dirty = true
  }

  /** Zooms; when zooming in with a screen point (wheel, pinch centre) the view also drifts toward what is under it. */
  zoomBy(f: number, at?: { x: number; y: number }) {
    const before = this.want.radius
    this.userZoomed = true
    this.want.radius = clamp(before * f, MIN_RADIUS, this.baseRadius * 1.25)
    if (at && f < 1 && this.want.radius < before) {
      const r = this.renderer.domElement.getBoundingClientRect()
      this.raycaster.setFromCamera(new THREE.Vector2(((at.x - r.left) / r.width) * 2 - 1, -((at.y - r.top) / r.height) * 2 + 1), this.camera)
      const hit = this.raycaster.intersectObjects([this.root, this.dynamic, this.pet.group], true).find((h) => h.object.visible && h.distance > 0.3)
      const p = hit?.point ?? this.raycaster.ray.intersectPlane(this.floorPlane, new THREE.Vector3()) ?? null
      if (p) {
        const k = Math.min(0.6, (1 - this.want.radius / before) * 1.6)
        this.want.tgt.lerp(p, k).clamp(this.panMin, this.panMax)
      }
    }
    this.dirty = true
  }

  /** Moves the look-at point across the screen plane by a pixel delta (two-finger drag, right/shift drag). */
  private panBy(dxPx: number, dyPx: number) {
    const h = Math.max(1, this.renderer.domElement.clientHeight)
    const unit = (2 * this.radius * Math.tan((this.camera.fov * Math.PI) / 360)) / h
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0)
    right.y = 0
    right.normalize()
    const forward = new THREE.Vector3(-right.z, 0, right.x)
    const d = right.multiplyScalar(-dxPx * unit).add(forward.multiplyScalar(-dyPx * unit))
    this.want.tgt.add(d).clamp(this.panMin, this.panMax)
    this.tgt.copy(this.want.tgt)
    this.dirty = true
  }

  /** Flies close to the point under the pointer (double tap / double click): look at details up close. */
  private focusPoint(e: PointerEvent): boolean {
    this.raycaster.setFromCamera(this.ndc(e), this.camera)
    // A wall that has faded out to show the room is not something the visitor is pointing at.
    const faded = new Set<THREE.Object3D>()
    for (const w of this.shell?.walls ?? []) if (w.alpha < 0.95) w.group.traverse((o) => faded.add(o))
    const hits = this.raycaster
      .intersectObjects([this.root, this.dynamic, this.pet.group], true)
      .filter((h) => h.object.visible && h.distance > 0.3 && !faded.has(h.object))
    const h = hits[0]
    if (!h) return false
    const dist = this.camera.position.distanceTo(h.point)
    this.want.tgt.copy(h.point).clamp(this.panMin, this.panMax)
    this.userZoomed = true
    this.want.radius = clamp(dist * 0.42, 1.5, this.baseRadius)
    this.want.pol = clamp(this.pol, 0.7, 1.2)
    this.dirty = true
    return true
  }

  resetView() {
    this.want.az = nearestAz(this.az, Math.PI / 4)
    this.want.pol = this.clampModePol(this.modePol)
    this.want.radius = this.baseRadius * this.modeRadiusFactor
    this.want.tgt.copy(this.homeTarget)
    this.dirty = true
  }

  /**
   * One tap closer: fly to what the pointer last touched (or to the middle of the room)
   * at a height where a book spine, a cup or a photo can actually be read.
   */
  lookCloser() {
    const id = this.lastHover
    const anchored = id
      ? this.anchorsKit.get(id)?.clone() ?? (ANCHORS[id] ? new THREE.Vector3(...ANCHORS[id]!) : null)
      : null
    if (anchored) this.want.tgt.copy(anchored).clamp(this.panMin, this.panMax)
    this.want.radius = clamp(this.baseRadius * 0.4, 4.2, 6)
    this.want.pol = clamp(1.14, 0.7, 1.2)
    this.dirty = true
  }

  /**
   * "Cut the walls away": a dollhouse view for arranging furniture and photographing the room.
   * Automatic fading still applies when it is off, so the front wall never blocks the view.
   */
  setWallsCut(on: boolean) {
    this.wallsCut = on
    this.dirty = true
  }

  get wallsCutNow() {
    return this.wallsCut
  }

  private clampModePol(p: number) {
    return clamp(p, 0.7, 1.2)
  }

  /** Switch between the human-eye 'life' view and the higher 'layout' view. */
  setCameraMode(mode: 'life' | 'layout') {
    if (this.cameraMode === mode) return
    this.cameraMode = mode
    this.resetView()
  }

  get cameraModeNow() { return this.cameraMode }

  /** Moves the camera close to an object (the sheet that opens covers the lower part). */
  /** Adds a hotspot that has an anchor (used for the mailbox once the guestbook is known to exist). */
  addHotspot(id: string) {
    if (this.hotIds.includes(id) || !this.extraAnchors.has(id)) return
    this.hotIds = [...this.hotIds, id]
    this.buildHotspots()
    this.dirty = true
  }

  focus(id: string) {
    const a = ANCHORS[id]
    let p: THREE.Vector3 | null = this.anchorsKit.get(id)?.clone() ?? (a ? new THREE.Vector3(...a) : null)
    const o = this.objects.get(id)
    if (o) p = o.position.clone()
    if (id === 'pet') p = new THREE.Vector3(this.pet.position.x, 0.6, this.pet.position.z)
    if (!p) return
    // Look slightly below the object so it sits in the upper part of the screen.
    this.want.tgt.copy(p).add(new THREE.Vector3(0, -0.35, 0))
    this.want.radius = Math.max(4.4, this.baseRadius * 0.5)
    this.want.pol = Math.max(this.basePol, 1.05)
    this.dirty = true
  }

  /**
   * Close-up on one thing in the room (a chair, a plant, a keepsake): tapping furniture used to do
   * nothing at all in the life view. The camera eases in, so the move is readable rather than a cut.
   */
  focusObject(id: string) {
    const o = this.objects.get(id)
    if (!o) return
    this.want.tgt.copy(o.position).add(new THREE.Vector3(0, 0.5, 0)).clamp(this.panMin, this.panMax)
    // Close enough to read the object, far enough to still see where it stands.
    this.want.radius = clamp(this.baseRadius * 0.35, 3.8, 5.4)
    this.want.pol = clamp(1.16, 0.7, 1.2)
    this.dirty = true
  }

  /** Sets the camera instantly (used by the visitor intro). */
  jump(az: number, pol: number, radius: number, tgt: THREE.Vector3) {    this.az = this.want.az = az
    this.pol = this.want.pol = pol
    this.radius = this.want.radius = radius
    this.tgt.copy(tgt)
    this.want.tgt.copy(tgt)
    this.dirty = true
  }

  flyTo(az: number, pol: number, radius: number, tgt: THREE.Vector3) {
    this.want.az = az
    this.want.pol = pol
    this.want.radius = radius
    this.want.tgt.copy(tgt)
    this.dirty = true
  }

  get defaultRadius() {
    return this.baseRadius
  }

  // ---------------------------------------------------------------- input

  private onDown = (e: PointerEvent) => {
    this.renderer.domElement.setPointerCapture?.(e.pointerId)
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.pointers.size === 1) {
      this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() }
      this.moved = 0
      this.panning = e.pointerType === 'mouse' && (e.button === 2 || e.shiftKey)
    }
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }]
      this.pinch = Math.hypot(a.x - b.x, a.y - b.y)
      this.mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    }
    this.vAz = 0
  }

  private onMove = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId)
    if (!prev) {
      this.hoverCanvas(e)
      return
    }
    const dx = e.clientX - prev.x
    const dy = e.clientY - prev.y
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.moved += Math.abs(dx) + Math.abs(dy)
    if (this.pointers.size === 1 && this.panning) {
      this.panBy(dx, dy)
    } else if (this.pointers.size === 1) {
      const k = 0.0075
      this.want.az -= dx * k
      this.az -= dx * k
      this.want.pol = clamp(this.want.pol - dy * k, 0.45, 1.35)
      this.pol = this.want.pol
      this.vAz = (-dx * k) / 0.016
      this.dirty = true
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (this.pinch > 0) this.zoomBy(this.pinch / d, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
      this.radius = this.want.radius
      this.pinch = d
      // Two fingers moving together pan the view; moving apart/together zooms (both at once is fine).
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      this.panBy(mx - this.mid.x, my - this.mid.y)
      this.mid = { x: mx, y: my }
    }
  }

  private onUp = (e: PointerEvent) => {
    const had = this.pointers.has(e.pointerId)
    this.pointers.delete(e.pointerId)
    if (!had) return
    if (this.pointers.size === 0 && this.moved < 8 && performance.now() - this.downAt.t < 450) {
      const now = performance.now()
      const dbl = now - this.lastTap.t < 360 && Math.hypot(e.clientX - this.lastTap.x, e.clientY - this.lastTap.y) < 28
      this.lastTap = { t: now, x: e.clientX, y: e.clientY }
      // Double tap on something that is not itself a button (a chair, a plant, a mug) flies in to look at it.
      if (dbl && !this.hitId(e) && this.focusPoint(e)) this.lastTap.t = 0
      else this.tap(e)
    } else if (this.pointers.size === 0) {
      this.want.az += Math.max(-0.5, Math.min(0.5, this.vAz * 0.12))
    }
    if (this.pointers.size < 2) this.pinch = 0
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault()
    this.zoomBy(Math.exp(e.deltaY * 0.0012), { x: e.clientX, y: e.clientY })
  }

  private lostTimer = 0
  private onLost = (e: Event) => {
    e.preventDefault()
    window.clearTimeout(this.lostTimer)
    this.lostTimer = window.setTimeout(() => {
      if (!this.disposed && this.renderer.getContext().isContextLost()) this.opts.onContextLost?.()
    }, 4000)
  }
  private onRestored = () => {
    window.clearTimeout(this.lostTimer)
    this.dirty = true
    this.opts.onContextRestored?.()
  }

  private onVis = () => {
    if (!document.hidden) {
      this.dirty = true
      // Came back to a dead context that never restored: tell the owner instead of showing a frozen canvas.
      if (this.renderer.getContext().isContextLost()) this.onLost(new Event('webglcontextlost'))
    }
  }

  private ndc(e: PointerEvent): THREE.Vector2 {
    const r = this.renderer.domElement.getBoundingClientRect()
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }

  private hitId(e: PointerEvent): string | null {
    this.raycaster.setFromCamera(this.ndc(e), this.camera)
    const roots = this.mode === 'exterior' ? [this.pet.group] : [...this.pickRoots.filter((r) => this.pickable(r)), this.pet.group, this.avatar.group]
    const hits = this.raycaster.intersectObjects(roots, true)
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object
      while (o) {
        if (o.userData.pick) return o.userData.pick as string
        o = o.parent
      }
    }
    return null
  }

  private pickable(o: THREE.Object3D): boolean {
    if (o.userData.pick === 'door' || o.userData.pick === 'window') {
      const w = this.shell.walls[o.userData.pick === 'window' ? 0 : 1]
      return !!w && w.alpha > 0.6
    }
    return true
  }

  private hoverCanvas(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return
    const id = this.hitId(e)
    this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab'
    this.hover(id)
  }

  private tap(e: PointerEvent) {
    const id = this.hitId(e)
    if (id === 'avatar') {
      // Tapping your own character greets Boo — a small, harmless bit of company.
      this.pet.nudge()
      this.pet.respond('happy')
      this.dirty = true
      return
    }
    if (id) {
      this.opts.onPick(id)
      return
    }
    // A tap on bare floor is a walk command in explore mode, a placement in decorate mode.
    this.raycaster.setFromCamera(this.ndc(e), this.camera)
    const p = new THREE.Vector3()
    if (!this.raycaster.ray.intersectPlane(this.floorPlane, p)) return
    const x = Math.floor(p.x)
    const z = Math.floor(p.z)
    if (x < 0 || z < 0 || x >= this.plan.w || z >= this.plan.d) return
    if (this.decorMode && this.opts.onCell) {
      this.opts.onCell(x, z)
    } else if (this.mode === 'home' && !this.decorMode) {
      this.walkTo(x, z)
    }
  }

  /**
   * Walk the avatar to a floor cell. The room works out the route: the character goes around the furniture
   * and, in the villa, through the one doorway in the partition instead of through the wall.
   */
  walkTo(x: number, z: number) {
    if (this.mode === 'exterior') return
    const house = this.data?.house ?? 'cabin'
    const decor = this.data?.decor ?? []
    const world: Walkable = { house, decor }
    const goal = this.nearestFreeCell(world, x, z)
    const path = findPath(world, this.avatar.cell, goal)
    if (!path || path.length < 2) {
      // No route (walled in): walk as far as the nearest reachable cell instead of standing still.
      const near = this.nearestReachable(world, goal)
      if (!near) return
      this.avatar.goTo(near[0] + 0.5, near[1] + 0.5)
    } else {
      this.avatar.goPath(path.map(([cx, cz]) => [cx + 0.5, cz + 0.5] as [number, number]))
    }
    this.followPet = true
    this.dirty = true
    this.opts.onWalk?.()
  }

  /** The closest cell to (x, z) that is not built-in furniture and holds nothing. */
  private nearestFreeCell(world: Walkable, x: number, z: number): [number, number] {
    const free = (cx: number, cz: number) => {
      if (cx < 0 || cz < 0 || cx >= this.plan.w || cz >= this.plan.d) return false
      if (isReservedCell(cx, cz, world.house)) return false
      return !world.decor.some((d) => d.x === cx && d.z === cz)
    }
    if (free(x, z)) return [x, z]
    for (let r = 1; r < 12; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
          if (free(x + dx, z + dz)) return [x + dx, z + dz]
        }
      }
    }
    return [x, z]
  }

  /** The closest cell the character can actually stand on, reachable from where it is now. */
  private nearestReachable(world: Walkable, goal: [number, number]): [number, number] | null {
    const path = findPath(world, this.avatar.cell, goal)
    if (path && path.length) return path[path.length - 1]!
    return null
  }

  /** The route the character would take to a cell, without walking it. Used by automated checks. */
  routeTo(x: number, z: number): [number, number][] | null {
    const house = this.data?.house ?? 'cabin'
    const world: Walkable = { house, decor: this.data?.decor ?? [] }
    return findPath(world, this.avatar.cell, this.nearestFreeCell(world, x, z))
  }

  /** Whether the owner's character is currently walking (for UI hints). */
  get ownerWalking() {
    return this.avatar.moving
  }

  /** Change the owner's outfit tone ('warm' or 'cool'). Purely local, no data leaves the device. */
  setAvatarVariant(v: 'warm' | 'cool') {
    this.avatar.setVariant(v)
    this.dirty = true
  }

  // ---------------------------------------------------------------- lighting

  setNight(night: boolean, instant = false) {
    this.night = night
    if (instant) this.nightMix = night ? 1 : 0
    this.opts.container.classList.toggle('is-night', night)
    this.opts.container.classList.toggle('is-day', !night)
    this.dirty = true
  }

  private applyLight() {
    const n = this.nightMix
    const lerp = (a: number, b: number) => a + (b - a) * n
    this.sun.intensity = lerp(2.6, 0.55)
    this.sun.color.set(n > 0.5 ? '#9db4ff' : '#fff0d2')
    this.hemi.intensity = lerp(0.95, 0.38)
    this.hemi.color.set(n > 0.5 ? '#35467a' : '#e2f1ff')
    this.hemi.groundColor.set(n > 0.5 ? '#2a2236' : '#c9b79c')
    this.ambient.intensity = lerp(0.12, 0.08)
    this.renderer.toneMappingExposure = lerp(1.0, 1.15)
    for (const l of this.ctx.lamps) {
      const base = (l.userData.base as number) ?? 1
      const flick = l.userData.flicker ? 1 + Math.sin(performance.now() / 120) * 0.05 : 1
      l.intensity = base * (0.04 + 0.96 * n) * flick
    }
    for (const g of this.ctx.glows) g.mat.emissiveIntensity = lerp(g.day, g.night)
    this.renderer.domElement.style.setProperty('--night', String(n))
  }

  // ---------------------------------------------------------------- loop

  private resize() {
    const c = this.opts.container
    const w = Math.max(1, c.clientWidth)
    const h = Math.max(1, c.clientHeight)
    this.renderer.setSize(w, h, false)
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.camera.aspect = w / h
    // Portrait screens stand farther back (and look more from above) to fit the whole room.
    const asp = w / h
    const old = this.baseRadius
    // Half-extent of the floor being framed: the villa is wider, so it stands further back.
    const extent = Math.max(this.plan.w, this.plan.d) * (this.plan.w > 6 ? 0.95 : 0.77)
    const fit = extent / (Math.tan((this.camera.fov * Math.PI) / 360) * asp)
    // Portrait: fit the room itself rather than its outer walls, or a phone shows it tiny in the middle.
    // The floor of the framing scales with the house: a wider home must not be cut off at the sides.
    const house = this.plan.w / 6
    this.baseRadius = Math.max(12.5 * house, asp < 0.8 ? fit * 0.86 : fit)
    // The framing follows the house and the window — unless the owner has zoomed by hand, which wins.
    if (!this.userZoomed) {
      this.want.radius = this.baseRadius * this.modeRadiusFactor
      this.radius = this.want.radius
    }
    const oldPol = this.basePol
    const portrait = asp < 0.8
    this.basePol = portrait ? 0.86 : 1.0
    // Life mode sits a little lower than layout mode, but stays higher on portrait so the room still fits.
    const wanted = portrait ? this.basePol + 0.06 : this.modePol
    if (Math.abs(this.want.radius - old) < 0.01) this.want.radius = this.baseRadius * this.modeRadiusFactor
    if (Math.abs(this.radius - old) < 0.01) this.radius = this.baseRadius * this.modeRadiusFactor
    if (Math.abs(this.want.pol - oldPol) < 0.01) this.want.pol = this.clampModePol(wanted)
    if (Math.abs(this.pol - oldPol) < 0.01) this.pol = this.clampModePol(wanted)
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    if (document.hidden || !this.visible) return
    const now = performance.now()
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.elapsed += dt
    const t = this.elapsed
    const animated = !this.opts.reduceMotion

    // Camera easing.
    const k = 1 - Math.exp(-dt * 7)
    const before = [this.az, this.pol, this.radius, this.tgt.x, this.tgt.y, this.tgt.z]
    this.az += (this.want.az - this.az) * k
    this.pol += (this.want.pol - this.pol) * k
    this.radius += (this.want.radius - this.radius) * k
    this.tgt.lerp(this.want.tgt, k)
    const camChanged = before.some((v, i) => Math.abs(v - [this.az, this.pol, this.radius, this.tgt.x, this.tgt.y, this.tgt.z][i]!) > 1e-5)
    const sp = Math.sin(this.pol)
    this.camera.position.set(this.tgt.x + this.radius * sp * Math.sin(this.az), this.tgt.y + this.radius * Math.cos(this.pol), this.tgt.z + this.radius * sp * Math.cos(this.az))
    this.camera.lookAt(this.tgt)

    // Walls between the camera and the room fade out.
    let fading = false
    for (const w of this.shell?.walls ?? []) {
      const dot = this.camera.position.clone().sub(w.point).dot(w.inward)
      const target = this.wallsCut ? 0 : dot > 0.2 ? 1 : 0
      const next = w.alpha + (target - w.alpha) * Math.min(1, dt * 10)
      if (Math.abs(next - w.alpha) > 0.002) {
        fading = true
        w.alpha = Math.abs(next - target) < 0.01 ? target : next
        for (const m of w.mats) {
          m.opacity = w.alpha
          m.depthWrite = w.alpha > 0.95
          m.visible = w.alpha > 0.01
        }
      }
    }

    // Night easing.
    const goal = this.night ? 1 : 0
    let lightChanged = false
    if (Math.abs(this.nightMix - goal) > 0.001) {
      this.nightMix += (goal - this.nightMix) * Math.min(1, dt * 3)
      lightChanged = true
    }
    if (lightChanged || this.dirty) this.applyLight()

    // Door.
    if (Math.abs(this.doorOpen - this.doorTarget) > 0.001) {
      this.doorOpen += (this.doorTarget - this.doorOpen) * Math.min(1, dt * 4)
      this.shell?.doorPivot.rotation.set(0, -this.doorOpen * 1.7, 0)
      this.dirty = true
    }

    if (this.ext && Math.abs(this.extDoor - this.extDoorTarget) > 0.001) {
      this.extDoor += (this.extDoorTarget - this.extDoor) * Math.min(1, dt * 3.5)
      this.ext.doorPivot.rotation.y = this.extDoor * 1.6
      this.dirty = true
    }

    if (animated) {
      this.avatar.update(dt, t)
      this.pet.update(dt, t)
      // Boo follows the owner a beat behind, keeping a little personal space.
      if (this.followPet && this.mode === 'home' && !this.pet.frozen) {
        const a = this.avatar.position
        const d = this.pet.position.distanceTo(a)
        if (d > 1.15) {
          const k = 1.15 / d
          this.pet.followTo(a.x * k + this.pet.position.x * (1 - k), a.z * k + this.pet.position.z * (1 - k))
        }
      }
      if (this.led && this.data?.welcome) this.led.emissiveIntensity = 0.7 + (Math.sin(t * 3) + 1) * 0.5
      if (this.ring.visible) this.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.05)
      for (const l of this.ctx.lamps) l.userData.flicker = l.distance < 2
    } else if (this.dirty) {
      this.avatar.update(0.016, t)
      this.pet.update(0.016, t)
    }

    {
      const near = clamp((4.6 - this.radius) / 3.2, 0, 1)
      this.fill.intensity = near * near * (this.nightMix > 0.5 ? 9 : 13)
      this.fill.position.copy(this.camera.position)
    }
    if (animated || this.dirty || camChanged || fading || lightChanged) {
      // The sun and furniture stay put. Reuse the depth map between pet animation samples.
      if (this.dirty || fading || lightChanged || (animated && now - this.lastShadowUpdate >= 125)) {
        this.renderer.shadowMap.needsUpdate = true
        this.lastShadowUpdate = now
      }
      this.renderer.render(this.scene, this.camera)
      this.updateHotspots()
      if (now - this.lastNearCheck > 200) {
        this.lastNearCheck = now
        this.markNearby()
      }
      this.dirty = false
    }
  }

  /**
   * §3: the room is lived in, not laid out. Whatever the owner is standing next to names itself,
   * so walking is enough to discover what a thing is; the tap still opens it.
   */
  private markNearby() {
    if (this.mode !== 'home' || !this.avatar.group.visible) {
      for (const h of this.hots) h.el.classList.remove('is-near')
      return
    }
    const a = this.avatar.position
    for (const h of this.hots) {
      let near = false
      try {
        const p = h.anchor()
        near = Math.hypot(p.x - a.x, p.z - a.z) < 1.25 && Math.abs(p.y - 1) < 1.6
      } catch {
        near = false
      }
      h.el.classList.toggle('is-near', near)
    }
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    this.io.disconnect()
    document.removeEventListener('visibilitychange', this.onVis)
    for (const h of this.hots) h.el.remove()
    window.clearTimeout(this.lostTimer)
    const el = this.renderer.domElement
    el.removeEventListener('webglcontextlost', this.onLost)
    el.removeEventListener('webglcontextrestored', this.onRestored)
    disposeTree(this.scene)
    this.renderer.dispose()
    // Release the GPU context now instead of waiting for garbage collection (contexts are a scarce resource).
    this.renderer.forceContextLoss()
    el.remove()
  }

  /** For tests: the current camera azimuth in radians. */
  get azimuth() {
    return this.az
  }

  /** For tests and support: where the camera is and how the room is being shown. */
  get cameraInfo() {
    return {
      az: this.az,
      pol: this.pol,
      radius: this.radius,
      mode: this.cameraMode,
      wallsCut: this.wallsCut,
      walls: (this.shell?.walls ?? []).map((w) => Math.round(w.alpha * 100) / 100),
      // Where the character is standing, and how big the floor is — so a test can check the walk.
      owner: { x: Math.round(this.avatar.position.x * 100) / 100, z: Math.round(this.avatar.position.z * 100) / 100, cell: this.avatar.cell },
      plan: { w: this.plan.w, d: this.plan.d },
      house: this.data?.house ?? 'cabin',
    }
  }
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

/** The equivalent of `target` (mod 2π) that is closest to `current`, so reset turns the short way. */
function nearestAz(current: number, target: number) {
  const tau = Math.PI * 2
  return target + Math.round((current - target) / tau) * tau
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o.userData.kit) return // shared with the model cache
    const m = o as THREE.Mesh
    if (m.geometry) m.geometry.dispose()
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []
    for (const x of mats) {
      for (const v of Object.values(x)) if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose()
      x.dispose()
    }
  })
}

let probed: boolean | undefined

/**
 * Whether this browser can create a WebGL context. The answer is cached and the probe context is released:
 * every `getContext` call makes a real GPU context, browsers keep only about 16, and when they run out they
 * silently kill the OLDEST one, which is the room. (Found by reproduction: scripts/stability.mjs.)
 */
export function webglAvailable(): boolean {
  if (probed !== undefined) return probed
  try {
    const c = document.createElement('canvas')
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | WebGL2RenderingContext | null
    probed = !!gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    probed = false
  }
  return probed
}
