import { effectivePeriod, periodOfHour, worldTime, type PeriodSetting } from '../core/worldclock.ts'
import {windowLandscape} from './landscape.ts'
import {LetterLights} from './letterLights.ts'
import {boardTexture,type PinView} from './pinboard.ts'
import * as THREE from 'three'

/**
 * 32 degrees is a dollhouse lens: parallel edges, no vanishing point, and it reads as a diagram.
 * The reference footage is shot at roughly 45, slightly above eye level, which is what gives the
 * room a foreground and a back wall instead of a floor plan.
 */
const HOME_FOV = 44
import { primeSound, sfx, startAmbient } from '../editor/ui/sfx.ts'
import { createPipeline, type Pipeline } from './pipeline.ts'
import {
  cellsOf,
  FLOOR_SIZE,
  footprintCentre,
  isReservedCell,
  type DecorKind,
  type FloorId,
  type House,
  type LightMode,
  type MemoryKind,
  type WallId,
} from '../core/room.ts'
import {
  buildAnsweringTable,
  buildChair,
  buildClutter,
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
import { addContactShadows, applyKindTint, calmPalette, decorDetail, kitDecor, kitExteriorGlows, kitFurniture, kitMemory, kitShell } from './kit.ts'
import { getAnimations, getModel, kitReady } from './models.ts'
import { glowTexture } from './materials.ts'
import { Avatar } from './avatar.ts'
import { HOTSPOT_SPOTS, holds, Interaction, spotForDecor, spotKeys, type Spot } from './interaction.ts'
import { CameraController, nearestAz, type CamMode, type Occluder, type Shot } from './camera.ts'
import { viewFor } from './assets.ts'
import { ROOM_PERSON_HEIGHT, type PersonId } from './people.ts'
import { box } from './materials.ts'
import { Pet, type PetState } from './pet.ts'
import { SLOT_POSES } from './slots.ts'
import { buildGrowthPlant } from '../growth/plant3d.ts' // growth

export type HomeData = {
  period?: string; lampsOn?:boolean; lightTrigger?:string
  outfit?:'warm'|'cool'|'hidden';person?:PersonId;pins?:PinView[];sign?:string
  siteTitle?:string;latestPost?:{title:string;date:string}
  /** A lived-in home (the demos). Gets the small clutter of a real life on the floor. */
  showcase?: boolean
  house: House
  wall: WallId
  floor: FloorId
  light: LightMode
  decor: { id: string; kind: DecorKind; x: number; z: number; rot: number }[]
  memory: { id: string; kind: MemoryKind; slot: string; title: string; thumbUrl?: string }[]
  welcome: boolean
  pet: { enabled: boolean; name: string; color: string }
  /** growth: stage 0..4 and species of the owner's plant; the first 'plant' decor is drawn at that stage. Undefined = the usual plant. */
  plantStage?: number
  plantSpecies?: string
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
  /** Ids that get a visible hotspot button. Memory objects are added automatically. */
  hotspots: string[]
  ownerAvatar?: boolean
  reduceMotion: boolean
  onHover?: (id: string | null) => void
  /** The owner was asked to go somewhere and there is no way there. `why` says what is in the way; the screen decides how to say it. */
  onBlocked?: (id: string, why: 'blocked' | 'nowhere') => void
  /** The GPU context was lost and could not be restored in time; show the owner a real choice. */
  onContextLost?: () => void
  /** The GPU context came back and the scene was redrawn. */
  onContextRestored?: () => void
}

type Hot = { id: string; el: HTMLButtonElement; anchor: () => THREE.Vector3; wall?: number }

const TARGET = new THREE.Vector3(3, 1.0, 3)


/** The room's own pieces big enough to stand in the way of the camera. */
const BIG_FURNITURE = ['desk', 'bookshelf', 'dresser', 'side_table', 'office_chair']
/** How far a piece in the way fades. */
const FADE_TO = 0.06
const TIP_SIDE: Record<string, string> = { diary: 'left', computer: 'top', shelf: 'top', voice: 'left' }
const ANCHORS: Record<string, [number, number, number]> = {
  records:[3,1,.36],wall:[1,1.9,.05],calendar:[.1,2.3,.5],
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
  return periodOfHour(hour) === 'midnight'
}

export class RoomView {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(HOME_FOV, 1, 0.04, 80)
  /** A second camera that never breathes: hotspots are projected through it, so a marker holds still while the room sways. */
  private hotCam = new THREE.PerspectiveCamera(HOME_FOV, 1, 0.04, 80)
  /** Where the shot would stand without the idle breath, copied each frame. */
  private framePos = new THREE.Vector3()
  private avatar?: Avatar
  readonly pet: Pet
  private opts: ViewOptions
  private root = new THREE.Group()
  // DEV-only handle so a probe can name the mesh that is the wrong colour instead of guessing.
  expose() { if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') { const w = window as unknown as Record<string, unknown>; w.__room = this.root; w.__cam = this.camera; w.THREE = THREE; w.__view = this } }
  private dynamic = new THREE.Group()
  private shell!: Shell
  private ctx: BuildCtx = { lamps: [], glows: [], winds: [], drawers: [] }
  private sun = new THREE.DirectionalLight('#ffd9a8', 3.2)
  private hemi = new THREE.HemisphereLight('#cfe2f2', '#6b5a45', 0.42)
  /** Fake floor bounce: a second hemisphere whose "sky" is the colour of the floorboards, so everything
   *  facing down or across picks up a warm fill the way it would off a lit plank floor. Real GI would do
   *  this; one extra light is 0.02ms and removes the plastic-doll look on the undersides. */
  private bounce = new THREE.HemisphereLight('#c98f56', '#efe3c8', 0.09)
  private ambient = new THREE.AmbientLight('#ffe9cf', 0.1)
  /** Cool light from the far corner: gives every piece of furniture a readable edge instead of a flat silhouette. */
  private rim = new THREE.DirectionalLight('#b9d4ee', 0.55)
  /** Slow dust in the air. Cheap, but it is most of what makes a still room feel inhabited. */
  private dust?: THREE.Points
  private pipeline?: Pipeline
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
  /** Where the last floor tap landed, so a second tap in the same cell means "take me there", not "walk there". */
  private lastFloor = { at: 0, x: -9, z: -9 }
  private ro: ResizeObserver
  private io: IntersectionObserver
  private raycaster = new THREE.Raycaster()
  /** Soft light that rides with the camera and fades in when you zoom close, so details stay readable. */
  private fill = new THREE.PointLight('#fff1dc', 0, 9, 1.4)
  private pickRoots: THREE.Object3D[] = []
  /** Objects mid "I was touched" squash. A 3% scale for a fifth of a second is the cheapest way to make
   *  every piece of furniture feel like it has weight instead of being a frozen collider. */
  private pulses: { o: THREE.Object3D; t: number; s: THREE.Vector3 }[] = []
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private decorMode = false
  private decorBack: { az: number; pol: number; radius: number; tgt: THREE.Vector3; mode: CamMode } | null = null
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
  private mode: 'home' | 'exterior' = 'home'
  private extDoor = 0
  private extDoorTarget = 0
  private hotIds: string[]
  private extraAnchors = new Map<string, THREE.Vector3>()

  // Camera rig
  // The controller (camera.ts) owns the pose and the rules; these read through it so older code keeps working.
  private cam = new CameraController({ az: Math.PI / 4, pol: 1.0, radius: 7.2, tgt: TARGET.clone() })
  private get az() { return this.cam.cur.az }
  private set az(v: number) { this.cam.cur.az = v }
  private get pol() { return this.cam.cur.pol }
  private set pol(v: number) { this.cam.cur.pol = v }
  private get radius() { return this.cam.cur.radius }
  private set radius(v: number) { this.cam.cur.radius = v }
  private get tgt() { return this.cam.cur.tgt }
  private get want() { return this.cam.want }
  private vAz = 0
  private baseRadius = 7.2
  /** Where the overview looks; a phone lifts it, so the room sits in the hand rather than at the top of the screen. */
  private baseTgt = TARGET.clone()
  private basePol = 1.19
  /** Boo's line, said in the room itself: a paper bubble anchored over the ghost, not another panel. */
  private sayEl: HTMLDivElement | null = null
  private sayText: HTMLSpanElement | null = null
  private sayTail: HTMLSpanElement | null = null
  private sayUntil = 0
  private pointers = new Map<number, { x: number; y: number }>()
  private pinch = 0
  private downAt = { x: 0, y: 0, t: 0 }
  private moved = 0
  private panning = false
  private lastTap = { t: 0, x: 0, y: 0 }
  /** Render buffer scale, walked down when the frame budget is missed. */
  private pixelCap = 1
  private slowFrames = 0
  private mid = { x: 0, y: 0 }

  constructor(opts: ViewOptions) {
    this.opts = opts
    this.hotIds = opts.hotspots
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false })
    const gl = this.renderer.getContext()
    const debugRenderer = gl.getExtension('WEBGL_debug_renderer_info')
    const rendererName = debugRenderer ? String(gl.getParameter(debugRenderer.UNMASKED_RENDERER_WEBGL)) : ''
    const software = /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(rendererName)
    this.softwareRenderer = software
    // A 2x buffer plus bloom, bokeh and a grade pass is a 2880x1800 multi-pass frame: 41 fps at 1x
    // dropped to 13 at 2x on an M4. Nothing here is aliasing-prone enough to be worth that, so the
    // buffer caps at 1.5x and the loop walks it down further if the machine cannot keep up.
    this.pixelCap = software ? 0.75 : Math.min(window.devicePixelRatio || 1, 1.5)
    this.renderer.setPixelRatio(this.pixelCap)
    this.renderer.shadowMap.enabled = !software
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.type = THREE.VSMShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08
    this.pipeline = software
      ? undefined
      : createPipeline(this.renderer, this.scene, this.camera, {
          w: opts.container.clientWidth || 1,
          h: opts.container.clientHeight || 1,
          dpr: this.renderer.getPixelRatio(),
        })
    const el = this.renderer.domElement
    el.className = 'room-canvas'
    el.style.touchAction = 'none'
    el.setAttribute('aria-hidden', 'true')
    opts.container.prepend(el)
    this.hotLayer = opts.container
    // The caption over Boo is styled inline on purpose. A class-based bubble sat in the layer tree without ever
    // being painted over the WebGL canvas; the same box written straight onto the element's style does paint, and a
    // line of dialogue is not worth a browser bug hunt every time the CSS is touched.
    this.sayEl = document.createElement('div')
    this.sayEl.className = 'boo-say'
    this.sayEl.setAttribute('role', 'status')
    this.sayEl.setAttribute('aria-live', 'polite')
    this.sayEl.style.cssText = [
      'position:fixed', 'left:0', 'top:0', 'z-index:85', 'max-width:min(230px,62vw)',
      'padding:9px 13px 10px', 'border-radius:14px', 'background:#fffaf0', 'border:1px solid #d9c39c',
      'color:#453727', 'font-size:12.6px', 'line-height:1.5', 'letter-spacing:.1px', 'text-align:left',
      'box-shadow:0 10px 22px rgba(48,30,14,.26), inset 0 1px 0 #fff', 'pointer-events:none',
      'opacity:0', 'transition:opacity .18s ease', 'white-space:pre-wrap',
    ].join(';')
    const tail = document.createElement('span')
    tail.style.cssText = [
      'position:absolute', 'left:50%', 'bottom:-6px', 'width:11px', 'height:11px', 'background:#fffaf0',
      'border-right:1px solid #d9c39c', 'border-bottom:1px solid #d9c39c', 'border-radius:0 0 3px 0',
      'transform:translateX(-50%) rotate(45deg)', 'transition:left .18s ease',
    ].join(';')
    const txt = document.createElement('span')
    txt.className = 'boo-say-txt'
    this.sayText = txt
    this.sayEl.append(txt, tail)
    this.sayTail = tail
    document.body.appendChild(this.sayEl)

    this.scene.add(this.root, this.dynamic, this.hemi, this.bounce, this.ambient, this.sun, this.sun.target, this.fill, this.rim, this.rim.target)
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
    // VSM is soft but it bands badly on small curved things (the doll's pinafore read as wood grain): a
    // larger normal bias and a slightly tighter depth bias keeps the shading smooth at one metre.
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.028
    this.sun.shadow.radius = 2.2
    this.sun.shadow.blurSamples = 14
    // The cool rim sits opposite the window, so the light has a direction across the room.
    this.rim.position.set(-5.5, 4.2, 10)
    this.rim.target.position.set(3, 1.2, 3)
    this.rim.castShadow = false
    this.makeDust()

    this.pet = new Pet('white', opts.reduceMotion)
    if (kitReady()) this.pet.useModel(getModel('pet_ghost')!, getAnimations('pet_ghost'))
    this.scene.add(this.pet.group)
    if(opts.ownerAvatar){this.avatar=new Avatar(opts.reduceMotion,'warm',ROOM_PERSON_HEIGHT);this.avatar.place(2.95,2.15);this.avatar.face(Math.PI*0.18);this.scene.add(this.avatar.group);this.makeSeating()}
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
    // Browsers only allow audio after a real gesture; latch onto the first one.
        el.addEventListener('pointerdown', () => {
      primeSound()
      startAmbient()
    }, { once: true })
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

  setData(data: HomeData) {
    const prev = this.data
    this.data = data
    this.pet.setColor(data.pet.color)
    this.pet.group.visible = data.pet.enabled
    const skinChanged =
      !prev || prev.house !== data.house || prev.wall !== data.wall || prev.floor !== data.floor || prev.welcome !== data.welcome || this.kitUsed !== kitReady()
    if (skinChanged) this.buildStatic(data)
    this.liveScreen?.setContent(data.siteTitle ?? '', data.latestPost?.title ?? '', data.latestPost?.date ?? '')
    if(this.avatar){this.avatar.group.visible=this.mode==='home'&&data.outfit!=='hidden';this.avatar.setVariant(data.outfit==='cool'?'cool':'warm');if(data.person)this.avatar.setPerson(data.person)}
    if(skinChanged || prev?.sign!==data.sign){
      if(this.stringLights){
        const old=this.stringLights.group
        this.pickRoots=this.pickRoots.filter(obj=>obj!==old)
        old.removeFromParent()
        if(!skinChanged)disposeTree(old)
        this.stringLights=undefined
      }
      // The right wall stays empty unless the owner actually wrote something to hang there. A default
      // "HOME" in bulbs read as an unlabelled ornament that came with the room, not as the owner's.
      const sign=(data.sign??'').trim()
      if(sign){
        this.stringLights=new LetterLights(sign)
        const group=this.stringLights.group
        group.rotation.y=-Math.PI/2
        group.position.set((data.house==='villa'?8.52:6)-.06,2.22,2.85)
        this.root.add(group)
        this.pickRoots.push(group)
        if(!data.lightTrigger||data.lightTrigger==='enter')this.replayLights()
      }
    }
    if(prev?.lampsOn===false && data.lampsOn!==false && data.lightTrigger==='lamps')this.replayLights()
    this.stringLights?.lights(data.lampsOn!==false)
    if (prev && prev.lampsOn !== data.lampsOn) {
      sfx(data.lampsOn === false ? 'lampOff' : 'lamp')
      this.lampKick = 1
    }
    if(skinChanged || prev?.pins!==data.pins)this.refreshBoard(data)
    this.buildDynamic(data)
    // Someone sitting on a piece of furniture that was moved, turned or removed gets up where they are.
    if (this.seating?.busy && this.seating.dropIf(spotKeys(data.decor))) {
      this.route = []
      this.avatar?.goTo(this.avatar.position.x, this.avatar.position.z)
      this.unstick(this.seating.approachPoint)
    }
    this.lampsOn=data.lampsOn??true
    const wt=worldTime(effectivePeriod(data.period,data.light),new Date())
    this.roomHour(effectivePeriod(data.period,data.light),!prev)
    const pane=this.root.getObjectByName('view-through-window') as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>|undefined
    const period=wt.period
    if(pane&&pane.userData.period!==period){
      pane.userData.period=period
      const oldTex = pane.material.map
      const tex=new THREE.CanvasTexture(windowLandscape(512,512,period));tex.colorSpace=THREE.SRGBColorSpace
      pane.material.map=tex;pane.material.needsUpdate=true
      oldTex?.dispose()
    }
    this.buildHotspots()
    this.dirty = true
  }

  private stringLights?:LetterLights
  replayLights(){this.stringLights?.play(performance.now());this.dirty=true}

  private boardEpoch=0
  private board?:THREE.Mesh<THREE.PlaneGeometry,THREE.MeshStandardMaterial>
  private async refreshBoard(data:HomeData){
    const epoch=++this.boardEpoch
    if(this.board){this.board.removeFromParent();this.board.geometry.dispose();this.board.material.map?.dispose();this.board.material.dispose();this.board=undefined}
    if(!data.pins?.length)return
    const texture=await boardTexture(data.pins??[])
    if(epoch!==this.boardEpoch||this.disposed){texture.dispose();return}
    this.board=new THREE.Mesh(new THREE.PlaneGeometry(1.6,.9),new THREE.MeshStandardMaterial({map:texture,roughness:.95}))
    this.board.position.set(1,1.93,.14);this.board.userData.pick='wall'
    this.root.add(this.board);this.dirty=true
  }

  /** The room's own furniture (kit mode), for the camera to keep clear of. */
  private furniture: THREE.Group | null = null
  private occluderCache: { id: string; obj: THREE.Object3D; box: THREE.Box3 }[] | null = null
  /** How see-through each thing in the way of the camera is, 1 = solid. */
  private fades = new Map<THREE.Object3D, number>()
  private route:{x:number;z:number}[]=[]
  /** Straight to the spot: a step across the room instead of a walk across it. Double-tap the floor. */
  private teleportTo(x:number,z:number){
    this.route = []
    this.avatar?.place(x + 0.5, z + 0.5)
    this.ring.position.set(x + 0.5, 0.02, z + 0.5)
    this.ring.visible = true
    this.dirty = true
    window.setTimeout(() => { this.ring.visible = false; this.dirty = true }, 560)
  }

  private walkTo(x:number,z:number):boolean{
    if(!this.avatar)return false
    const pos=this.avatar.position
    const start={x:Math.floor(pos.x),z:Math.floor(pos.z)}
    const paths=[[start]],visited=new Set([start.x+','+start.z])
    for(const path of paths){
      const last=path[path.length-1]!
      if(last.x===x&&last.z===z){this.route=path.slice(1);this.avatar.goTo(start.x+.5,start.z+.5);return true}
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]] as const){
        const nx=last.x+dx,nz=last.z+dz,key=nx+','+nz
        if(nx<0||nz<0||nx>=FLOOR_SIZE||nz>=FLOOR_SIZE||visited.has(key)||isReservedCell(nx,nz)||this.covered(nx,nz))continue
        visited.add(key);paths.push([...path,{x:nx,z:nz}])
      }
    }
    return false
  }

  /** Sitting at home: tap an armchair or stool and the owner walks over, turns round and sits. See seating.ts. */
  private seating?:Interaction
  private makeSeating(){
    const a=this.avatar;if(!a)return
    this.seating=new Interaction({
      moving:()=>a.moving,routing:()=>this.route.length>0,
      goTo:(x,z)=>a.goTo(x,z),place:(x,z)=>a.place(x,z),turnToward:(h,dt)=>a.turnToward(h,dt),
      setPose:p=>{a.pose=p},poseDone:()=>a.poseDone(),setLift:y=>a.setLift(y),clipLength:n=>a.clipLength(n),walkToCell:(x,z)=>this.walkTo(x,z),
    },this.opts.reduceMotion)
  }
  /** Whether a placed piece covers this cell (a bed covers two, a couch two). */
  private covered(x: number, z: number): boolean {
    return !!this.data?.decor.some((d) => cellsOf(d).some((c) => c.x === x && c.z === z))
  }
  /** A cell a person can stand in: inside the room, not reserved by the built-in furniture, nothing placed on it. */
  private standable=(x:number,z:number)=>x>=0&&z>=0&&x<FLOOR_SIZE&&z<FLOOR_SIZE&&!isReservedCell(x,z)&&!this.covered(x,z)
  /** The nearest cell a person can stand in, for when what they sat on is gone. */
  private nearestStandable(x:number,z:number){
    let best:{x:number;z:number}|null=null,bd=1e9
    for(let cz=0;cz<FLOOR_SIZE;cz++)for(let cx=0;cx<FLOOR_SIZE;cx++){
      if(!this.standable(cx,cz))continue
      const d=(cx-x)**2+(cz-z)**2
      if(d<bd){bd=d;best={x:cx,z:cz}}
    }
    return best
  }
  /** Where I am standing, in world cell coordinates. Used by the framing checks. */
  selfCell() {
    const p = this.avatar?.group.position
    return p ? { x: +p.x.toFixed(2), z: +p.z.toFixed(2) } : null
  }

  /** Every floor cell, where it lands on screen, and whether a person may stand there. */
  cellMap() {
    const out: { x: number; z: number; free: boolean; sx: number; sy: number }[] = []
    for (let z = 0; z < FLOOR_SIZE; z++)
      for (let x = 0; x < FLOOR_SIZE; x++) {
        const p = new THREE.Vector3(x, 0.9, z).project(this.camera)
        out.push({ x, z, free: this.standable(x, z), sx: Math.round(((p.x + 1) / 2) * window.innerWidth), sy: Math.round(((1 - p.y) / 2) * window.innerHeight) })
      }
    return out
  }

  /** Test helper: where a piece of furniture is on screen (CSS pixels in the page), or null. */
  decorScreen(kind: DecorKind) {
    const d = this.data?.decor.find((x) => x.kind === kind)
    if (!d) return null
    const o = this.objects.get(`decor:${d.id}`)
    const c = o ? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) : new THREE.Vector3(d.x + 0.5, 0.3, d.z + 0.5)
    const v = c.project(this.camera)
    const r = this.renderer.domElement.getBoundingClientRect()
    return { id: d.id, x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }
  }
  /** Test helper: what the camera is doing. */
  camState() {
    const fading = [...this.fades].filter(([, v]) => v < 0.99).map(([o, v]) => ({ name: o.userData.pick ?? o.name, alpha: +v.toFixed(2) }))
    return { mode: this.cam.mode, az: +this.cam.cur.az.toFixed(2), pol: +this.cam.cur.pol.toFixed(2), radius: +this.cam.cur.radius.toFixed(2), base: +this.baseRadius.toFixed(2), tgt: [this.cam.cur.tgt.x, this.cam.cur.tgt.y, this.cam.cur.tgt.z].map((n) => +n.toFixed(2)), shifting: this.cam.shifting, fading, hidesAvatar: this.cam.hidesAvatar, hasReturn: this.cam.hasReturn }
  }
  avatarState() {
    const a = this.avatar
    return a ? { x: a.position.x, z: a.position.z, heading: a.facing, pose: a.pose, moving: a.moving } : null
  }
  /** What the owner is doing with the furniture, for tests and for the screen. */
  get seatState(){return {phase:this.seating?.phase??'idle',item:this.seating?.spot?.key??null}}
  /**
   * Send the owner to use something. They walk there, take up its position, and `then` runs once they are in it. If there is
   * no way there the thing shakes a little (so the tap was seen) and the screen is told why. Returns whether they are going.
   */
  private useSpot(spot: Spot, id: string, obj: THREE.Object3D | null, then?: () => void, quiet = false): boolean {
    const s = this.seating
    if (!s || !this.avatar?.group.visible || this.mode !== 'home' || this.decorMode) return false
    const r = s.go(spot, this.standable, then)
    if (r.ok) {
      this.dirty = true
      return true
    }
    if (!quiet) this.refuse(id, obj, r.why)
    return false
  }

  /** The room's answer to a tap it cannot honour: a short shake, a soft knock, and the reason to whoever listens. */
  private refuse(id: string, obj: THREE.Object3D | null, why: 'blocked' | 'nowhere') {
    sfx('tock')
    const o = obj ?? this.findRoot(id) ?? null
    if (o) this.shake(o)
    this.opts.onBlocked?.(id, why)
    this.dirty = true
  }

  private shakes: { o: THREE.Object3D; t: number; x: number }[] = []
  private shake(o: THREE.Object3D) {
    // The piece itself, not the part that was hit.
    let root: THREE.Object3D = o
    while (root.parent && root.parent !== this.dynamic && root.parent !== this.root && !root.userData.pick) root = root.parent
    if (!this.shakes.some((s) => s.o === root)) this.shakes.push({ o: root, t: 0, x: root.position.x })
  }

  /**
   * Something was picked. A few of the room's own pieces are used from where they stand (the desk chair, the shelf, the record
   * player, the answering machine): the owner walks there, does the thing, and then it opens. If they cannot get there, or
   * no one is in view, it opens anyway: these are screens and shelves of things to read, not seats, so a lamp in the way
   * never locks the player out of their own diary.
   */
  private choose(id: string) {
    const sequence = ++this.pickSequence
    let patience = 0
    const open = () => {
      window.clearTimeout(patience)
      if (!this.disposed && sequence === this.pickSequence) {
        ++this.pickSequence
        this.pendingPick = null
        this.opts.onPick(id)
      }
    }
    const spot = HOTSPOT_SPOTS[id]
    const seating = this.seating
    if (!spot || !seating || !this.avatar?.group.visible || this.mode !== 'home' || this.decorMode ||
        this.opts.reduceMotion || this.pendingPick === id || (seating.active && seating.spot?.key === spot.key)) {
      open()
      return
    }
    this.pendingPick = id
    // A walk is scenery, not a gate. If the room never reports an arrival — a route that stalls, a frame that never
    // lands — the screen still opens on its own, a beat later. Nobody taps a diary twice to read their own diary.
    patience = window.setTimeout(() => {
      if (!this.disposed && this.pendingPick === id && sequence === this.pickSequence) open()
    }, 1500)
    const approach = () => {
      if (sequence !== this.pickSequence) return
      if (!this.useSpot(spot, id, this.findRoot(id) ?? null, open, true)) open()
    }
    if (seating.busy && seating.spot?.key !== spot.key) seating.release(approach)
    else approach()
  }
  private pickSequence = 0
  private pendingPick: string | null = null
  /** Tap on the floor or anything that moves the owner: stand up first, then go. */
  private afterStanding(then:()=>void){
    ++this.pickSequence
    this.pendingPick = null
    this.route=[]
    if(this.seating?.busy)this.seating.release(then);else then()
  }
  private extendVilla(house:House) {
    if(house!=='villa')return
    this.shell.group.scale.x=1.42
    for(const wall of this.shell.walls)wall.point.x*=1.42
    // A raised reading alcove spans the added bay, with steps facing the main room.
    const platform=box(1.85,.26,3.2,'#c5976a',.04)
    platform.position.set(7.35,.13,2.05)
    const step=box(.35,.13,2.1,'#d2ad82',.025)
    step.position.set(6.26,.065,2.05)
    const seat=box(1.24,.32,.74,'#aab398',.09)
    seat.position.set(7.4,.42,1.24)
    this.root.add(platform,step,seat)
  }

  private buildStatic(data: HomeData) {
    this.occluderCache = null
    this.fades.clear()
    this.furniture = null
    disposeTree(this.root)
    this.expose()
    this.root.clear()
    this.ctx.lamps.length = 0
    this.ctx.glows.length = 0
    this.pickRoots = []
    this.anchorsKit.clear()
    this.kitUsed = kitReady()
    if (this.kitUsed) {
      // Blender models (assets/blender). The code-drawn version below is the fallback.
      this.shell = kitShell(data.house, data.wall, data.floor, this.ctx)
      this.extendVilla(data.house)
    this.root.add(this.shell.group)
      const f = kitFurniture(this.ctx, data.welcome)
      this.liveScreen = (this.ctx as unknown as { liveScreen?: import('./builders.ts').LiveScreen }).liveScreen ?? null
      this.led = f.led
      this.root.add(f.group)
      this.furniture = f.group
      calmPalette(f.group)
      addContactShadows(f.group)
      this.lampNodes = ['floor_lamp', 'desk_lamp']
        .map((n) => f.group.getObjectByName(n))
        .filter((o): o is THREE.Object3D => !!o)
      for (const l of this.lampNodes) l.userData.rest = { y: l.position.y, z: l.rotation.z }
      this.pickRoots.push(...f.picks, this.shell.doorPivot)
      const glass = this.shell.walls[0]!.group.getObjectByName('window_glass')
      if (glass) this.pickRoots.push(glass)
      this.root.updateMatrixWorld(true)
      const HS: Record<string, string> = { diary: 'hs_diary', computer: 'hs_computer', voice: 'hs_voice', shelf: 'hs_shelf', window: 'hs_window', door: 'hs_door', export: 'hs_export' }
      for (const [id, n] of Object.entries(HS)) {
        const o = this.root.getObjectByName(n)
        if (o) this.anchorsKit.set(id, o.getWorldPosition(new THREE.Vector3()))
      }
      this.doorTarget = this.doorOpen
      // A settled home gets its residue back before anything else claims the floor.
      if (data.showcase) this.root.add(buildClutter())
      this.staticLamps = this.ctx.lamps.length
      this.staticGlows = this.ctx.glows.length
      return
    }
    this.shell = buildShell(data.house, data.wall, data.floor, this.ctx)
    this.extendVilla(data.house)
    this.root.add(this.shell.group)
    const desk = buildDesk(this.ctx)
    const chair = buildChair()
    const shelf = buildShelf()
    const table = buildAnsweringTable(this.ctx, data.welcome)
    const bed = buildPetBed()
    const rug = buildRug(data.wall)
    this.led = table.led
    this.root.add(desk, chair, shelf, table.group, bed, rug)
    this.pickRoots.push(desk, shelf, table.group, bed)
    // Door pivot and window hit area live inside the wall groups.
    this.pickRoots.push(this.shell.doorPivot)
    this.shell.walls[0]!.group.traverse((o) => {
      if (o.userData.pick === 'window') this.pickRoots.push(o)
    })
    this.doorTarget = this.doorOpen
    if (data.showcase) this.root.add(buildClutter())
    this.staticLamps = this.ctx.lamps.length
    this.staticGlows = this.ctx.glows.length
  }

  private buildDynamic(data: HomeData) {
    this.occluderCache = null
    this.fades.clear()
    // Remove old dynamic content; lamps and glows registered by static parts stay.
    this.ctx.lamps.length = this.staticLamps
    this.ctx.glows.length = this.staticGlows
    this.pickRoots = this.pickRoots.filter((o) => !o.userData.dyn)
    disposeTree(this.dynamic)
    this.dynamic.clear()
    this.objects.clear()
    let plantDrawn = false // growth
    for (const d of data.decor) {
      const g = new THREE.Group()
      g.add(this.kitUsed ? kitDecor(d.kind, this.ctx) : buildDecor(d.kind, this.ctx))
      if (this.kitUsed) {
        decorDetail(g, d.kind)
        applyKindTint(g, d.kind)
        calmPalette(g, 0.7)
        addContactShadows(g)
      }
      if (!plantDrawn && d.kind === 'plant' && data.plantStage !== undefined) { plantDrawn = true; g.clear(); g.add(buildGrowthPlant(data.plantStage, data.plantSpecies)) } // growth
      const fc = footprintCentre(d)
      g.position.set(fc.x, 0, fc.z)
      g.rotation.y = (d.rot * Math.PI) / 2
      g.userData.pick = `decor:${d.id}`
      g.userData.dyn = true
      this.dynamic.add(g)
      this.pickRoots.push(g)
      this.objects.set(`decor:${d.id}`, g)
    }
    for (const m of data.memory) {
      const pose = SLOT_POSES[m.slot]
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
        if(this.disposed||!g.parent){tex.dispose();return}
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
          const oldTex = (m.material as THREE.MeshStandardMaterial).map
          ;(m.material as THREE.MeshStandardMaterial).map = tex
          ;(m.material as THREE.MeshStandardMaterial).needsUpdate = true
          oldTex?.dispose()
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
      // No dot. The button is an invisible patch of tolerance over the thing itself: it makes a fingertip
      // land where the eye aimed, and says nothing at all on screen.
      el.innerHTML = `<span class="hot-tip"></span>`
      ;(el.querySelector('.hot-tip') as HTMLElement).textContent = this.opts.label(id)
      // A marker is a button, so a drag starting on one never reaches the canvas and the room refuses to turn.
      // The marker hands the pointer to the camera, and swallows the click once the player was actually turning.
      let downAt = { x: 0, y: 0 }
      let dragged = false
      el.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        downAt = { x: e.clientX, y: e.clientY }
        dragged = false
        this.onDown(e)
      })
      el.addEventListener('pointermove', (e) => {
        if (!this.pointers.has(e.pointerId)) return
        if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) dragged = true
        this.onMove(e)
      })
      const release = (e: PointerEvent) => {
        if (!this.pointers.has(e.pointerId)) return
        this.onUp(e)
      }
      el.addEventListener('pointerup', release)
      el.addEventListener('pointercancel', release)
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        if (dragged) {
          dragged = false
          return
        }
        this.choose(id)
      })
      el.addEventListener('pointerenter', () => this.hover(id))
      el.addEventListener('pointerleave', () => this.hover(null))
      el.addEventListener('focus', () => this.hover(id))
      el.addEventListener('blur', () => this.hover(null))
      // Let drags through to the canvas.
      this.hotLayer.appendChild(el)
      this.hots.push({ id, el, anchor, wall })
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
      const pose = SLOT_POSES[m.slot]
      if (!pose) continue
      mk(`memory:${m.id}`, () => new THREE.Vector3(pose.x, pose.y + 0.28, pose.z), true, pose.wall ? 1 : undefined)
    }
  }

  /** Rebuilds the hotspot buttons (after a language change). */
  refreshHotspots() {
    this.buildHotspots()
    this.dirty = true
  }

  private hover(id: string | null) {
    if (this.lastHover === id) return
    this.lastHover = id
    for (const h of this.hots) h.el.classList.toggle('is-near', h.id === id)
    this.setGlow(id)
    this.opts.onHover?.(id)
    this.dirty = true
  }

  private findRoot(id: string): THREE.Object3D | undefined {
    return id === 'pet' ? this.pet.group : this.pickRoots.find((r) => r.userData.pick === id)
  }

  private setGlow(id: string | null) {
    if (this.nearId === id) return
    this.nearId = id
    this.paintAnswer()
  }

  /**
   * Which objects are answering right now: the one under the pointer, and — more quietly — the one the card is
   * talking about. There is no ring and no dot over either of them; they warm up and breathe instead, the way a
   * thing does when it notices you are looking at it.
   */
  private paintAnswer() {
    for (const l of this.litMats) {
      l.m.emissive.copy(l.c)
      l.m.emissiveIntensity = l.i
    }
    this.litMats = []
    const want: [string, number][] = []
    if (this.nearId) want.push([this.nearId, 1])
    if (this.guideAsk && this.guideAsk !== this.nearId) want.push([this.guideAsk, 0.6])
    for (const [id, k] of want) {
      const root = this.findRoot(id)
      if (!root) continue
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
        if (!m || Array.isArray(m) || !('emissive' in m)) return
        if (!m.userData.baseEmissive) m.userData.baseEmissive = { c: m.emissive.clone(), i: m.emissiveIntensity }
        const b = m.userData.baseEmissive as { c: THREE.Color; i: number }
        m.emissive.set('#ffd3a2')
        this.litMats.push({ m, c: b.c, i: b.i, k })
      })
    }
    this.dirty = true
  }

  /** A slow tide rather than a pulse: the thing is breathing, not blinking for attention. */
  private breatheAnswer(now: number) {
    if (!this.litMats.length) return
    const tide = this.opts.reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(now * 0.0017)
    for (const l of this.litMats) l.m.emissiveIntensity = Math.max(l.i, 0.02) + l.k * (0.028 + 0.07 * tide)
  }

  /** The card put a job on an object; read it off the DOM rather than plumbing a second channel through the app. */
  private syncGuideAsk() {
    if (!this.hots.length) return
    let ask: string | null = null
    for (const h of this.hots) if (h.el.hasAttribute('data-guide-on')) { ask = h.id; break }
    if (ask === this.guideAsk) return
    this.guideAsk = ask
    this.paintAnswer()
  }

  private nearId: string | null = null
  private guideAsk: string | null = null
  private litMats: { m: THREE.MeshStandardMaterial; c: THREE.Color; i: number; k: number }[] = []

  /**
   * Let Boo say one short line where it stands. The bubble follows the ghost like a thought balloon, so the room
   * explains itself in the room's own voice instead of in a corner of the HUD.
   */
  say(text: string, ms = 6500) {
    const el = this.sayEl
    if (!el || !text) return
    if (this.sayText) this.sayText.textContent = text
    el.style.opacity = '1'
    this.sayUntil = performance.now() + ms
    // Re-anchor at once: the first frame of a bubble should already sit over the ghost, not slide in from 0,0.
    this.updateSay(performance.now())
  }

  private updateSay(now: number) {
    const el = this.sayEl
    if (!el) return
    if (!this.sayUntil) return
    if (now > this.sayUntil) {
      el.style.opacity = '0'
      this.sayUntil = 0
      return
    }
    const w = this.renderer.domElement.clientWidth
    const h = this.renderer.domElement.clientHeight
    const cam = this.hotCam
    cam.fov = this.camera.fov
    cam.aspect = this.camera.aspect
    cam.near = this.camera.near
    cam.far = this.camera.far
    const c = this.cam.cur
    const az = c.az + this.cam.shiftAngle
    const sp = Math.sin(c.pol)
    const r = Math.max(0.5, this.camera.position.distanceTo(this.tgt))
    cam.position.set(this.tgt.x + r * sp * Math.sin(az), this.tgt.y + r * Math.cos(c.pol), this.tgt.z + r * sp * Math.cos(az))
    cam.lookAt(this.tgt)
    cam.updateMatrixWorld()
    cam.updateProjectionMatrix()
    const p = new THREE.Vector3(this.pet.group.position.x, this.pet.group.position.y + 0.56, this.pet.group.position.z).project(cam)
    // The bubble lives on the document, not in the room's layer: a WebGL canvas and a DOM caption are two different
    // stacks. It is placed with plain left/top — a transform on a fixed element over the canvas does not always paint.
    const box = this.opts.container.getBoundingClientRect()
    const x = box.left + ((p.x + 1) / 2) * w
    const y = box.top + ((1 - p.y) / 2) * h
    const bw = el.offsetWidth || 200
    const bh = el.offsetHeight || 44
    // Keep the balloon inside the room and above the ghost: nudged in from an edge, its tail leans back toward Boo.
    const cx = Math.max(box.left + bw / 2 + 6, Math.min(box.left + w - bw / 2 - 6, x))
    const cy = Math.max(box.top + 74, y - bh - 12)
    el.style.left = `${Math.round(cx - bw / 2)}px`
    el.style.top = `${Math.round(cy)}px`
    if (this.sayTail) {
      const lean = Math.max(-bw / 2 + 18, Math.min(bw / 2 - 18, x - cx))
      this.sayTail.style.left = `calc(50% + ${Math.round(lean)}px)`
    }
  }

  private updateHotspots() {
    if (!this.hots.length) return
    const w = this.renderer.domElement.clientWidth
    const h = this.renderer.domElement.clientHeight
    // Project from the un-swayed shot: same distance and target as the real camera, but without the idle drift and
    // breath. A marker then sits exactly on its furniture and holds still, so it can actually be pointed at.
    const cam = this.hotCam
    cam.fov = this.camera.fov
    cam.aspect = this.camera.aspect
    cam.near = this.camera.near
    cam.far = this.camera.far
    const c = this.cam.cur
    const az = c.az + this.cam.shiftAngle
    const sp = Math.sin(c.pol)
    const r = Math.max(0.5, this.camera.position.distanceTo(this.tgt))
    cam.position.set(this.tgt.x + r * sp * Math.sin(az), this.tgt.y + r * Math.cos(c.pol), this.tgt.z + r * sp * Math.cos(az))
    cam.lookAt(this.tgt)
    cam.updateMatrixWorld()
    cam.updateProjectionMatrix()
    // Pass one: where would each marker sit, and is it visible at all?
    const placed: { el: HTMLElement; x: number; y: number; tip: boolean; flip: boolean }[] = []
    for (const hot of this.hots) {
      const p = hot.anchor().project(cam)
      let show = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05
      if (hot.wall !== undefined) show = show && (this.shell.walls[hot.wall]?.alpha ?? 1) > 0.6
      if (this.decorMode && !hot.id.startsWith('memory:')) show = false
      if (hot.el.style.display !== (show ? '' : 'none')) hot.el.style.display = show ? '' : 'none'
      if (show) placed.push({ el: hot.el, x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, tip: !!hot.el.dataset.tip, flip: false })
    }

    // Pass two: two things that land on the very same pixel (a notebook and the desk it lies on) cannot both be
    // aimed at, so they part by a few pixels — just enough to stop one swallowing the other. Nothing on screen
    // moves: these are invisible patches of tolerance, and they belong on their objects, not fanned out like
    // buttons in a toolbar.
    const minGap = w < 700 ? 26 : 30
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i]!, b = placed[j]!
          let dx = b.x - a.x, dy = b.y - a.y
          let d = Math.hypot(dx, dy)
          if (d >= minGap) continue
          if (d < 0.01) { dx = 1; dy = 0; d = 1 } // perfectly stacked: split them sideways
          const push = (minGap - d) / 2
          const ux = dx / d, uy = dy / d
          a.x -= ux * push; a.y -= uy * push
          b.x += ux * push; b.y += uy * push
        }
      }
      for (const p of placed) {
        p.x = Math.max(26, Math.min(w - 26, p.x))
        p.y = Math.max(26, Math.min(h - 26, p.y))
      }
    }

    // Pass three: write the positions, and keep the name tag inside the screen.
    for (const p of placed) {
      const half = Math.min(80, p.tip ? 0 : 70)
      const shift = half ? (p.x < half + 6 ? Math.round(half + 6 - p.x) : p.x > w - half - 6 ? Math.round(w - half - 6 - p.x) : 0) : 0
      p.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -50%)`
      p.el.style.setProperty('--tip-shift', `${shift}px`)
      const flip = p.x < 150
      if (p.el.dataset.tip === 'left' && flip !== p.flip) p.el.toggleAttribute('data-flip', flip)
    }
  }

  // ---------------------------------------------------------------- modes and selection

  setDecorMode(on: boolean) {
    this.decorMode = on
    if (on && this.seating?.busy) this.standNow()
    // Decorating looks from higher up so the grid reads; leaving puts the camera back where it was.
    if (on) {
      this.decorBack = { az: this.want.az, pol: this.want.pol, radius: this.want.radius, tgt: this.want.tgt.clone(), mode: this.cam.mode }
      this.cam.setMode('decorate')
      this.want.pol = Math.min(this.want.pol, 1.1)
      this.want.radius = Math.max(this.want.radius, Math.min(this.baseRadius, 5.5))
    } else if (this.cam.mode === 'decorate') {
      const b = this.decorBack
      this.cam.setMode(b && b.mode !== 'decorate' ? b.mode : this._inspect ? 'free' : 'overview')
      if (b) this.cam.flyTo({ az: b.az, pol: b.pol, radius: b.radius, tgt: b.tgt })
      this.decorBack = null
    }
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

  /** If the avatar is standing on a cell that is now blocked (it sat there, and the furniture changed), move it to the nearest free one. */
  private unstick(near: { x: number; z: number }) {
    const a = this.avatar
    if (!a) return
    const cx = Math.floor(a.position.x), cz = Math.floor(a.position.z)
    if (this.standable(cx, cz)) return
    const c = this.nearestStandable(Math.floor(near.x), Math.floor(near.z))
    if (c) a.place(c.x + 0.5, c.z + 0.5)
  }

  /** Stand up at once, without the animation: used when the room is about to be rearranged. */
  private standNow() {
    const s = this.seating
    if (!s?.busy) return
    const at = s.approachPoint
    s.stopNow()
    this.route = []
    this.avatar?.goTo(this.avatar.position.x, this.avatar.position.z)
    this.unstick(at)
  }

  private updateSelection() {
    const o = this.selected ? this.objects.get(this.selected) : undefined
    this.ring.visible = !!o
    if (o) this.ring.position.set(o.position.x, 0.03 + (o.position.y > 0.2 ? o.position.y - 0.02 : 0), o.position.z)
  }

  private rebuildGrid() {
    disposeTree(this.grid)
    this.grid.clear()
    const taken = new Set((this.data?.decor ?? []).flatMap((d) => cellsOf(d).map((c) => `${c.x},${c.z}`)))
    for (let z = 0; z < FLOOR_SIZE; z++) {
      for (let x = 0; x < FLOOR_SIZE; x++) {
        if (isReservedCell(x, z)) continue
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
    // The arrival always uses the drawn cottage: it is the one frame a judge is guaranteed to see, and the
    // procedural house can carry the storybook detail (shutters, window boxes, porch, path, fence) that the
    // packed Blender shell does not.
    this.ext = buildExterior(house, wall)
    if (this.kitUsed) kitExteriorGlows(this.ext, this.ctx)
    this.scene.add(this.ext.group)
    // A little night haze pulls the far lawn and the tree line back, so the plot has depth instead of
    // ending at the edge of a disc.
    this.scene.fog = new THREE.Fog('#0d1018', 16, 34)
    for (const l of this.ext.lamps) {
      l.userData.base = l.intensity
      this.ctx.lamps.push(l)
    }
    this.root.visible = false
    this.dynamic.visible = false
    this.mode = 'exterior'
    this.sun.position.set(-5, 10, 10)
    this.sun.target.position.set(0, 0, 0)
    if(this.avatar)this.avatar.group.visible=false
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
    this.scene.fog = null
    this.root.visible = true
    this.dynamic.visible = true
    this.sun.position.set(8, 9, -8)
    this.sun.target.position.set(3, 0, 3)
    if(this.avatar)this.avatar.group.visible=true
    this.pet.frozen = false
    this.pet.placeAt('door')
    this.pet.set('greet')
    this.extraAnchors.clear()
    this.hotIds = hotspots
    this.buildHotspots()
    this.jump(Math.PI / 4, this.basePol, this.baseRadius, new THREE.Vector3(3, 1.0, 3))
    this.resetView()
    if (import.meta.env.DEV) {
      // Where each floor cell lands on screen, and whether a person may stand there. Used only while framing the room.
      ;(window as unknown as { __liCam?: () => unknown }).__liCam = () => this.camState()
      // Where I am standing, in cell coordinates. Only for framing and for the walk-to-furniture check.
      ;(window as unknown as { __liSelf?: () => unknown }).__liSelf = () => {
        const g = this.avatar?.group.position
        return g ? { x: +g.x.toFixed(2), z: +g.z.toFixed(2) } : null
      }
      ;(window as unknown as { __liCells?: () => unknown }).__liCells = () => {
        const out: { x: number; z: number; free: boolean; sx: number; sy: number }[] = []
        for (let z = 0; z < FLOOR_SIZE; z++)
          for (let x = 0; x < FLOOR_SIZE; x++) {
            const p = new THREE.Vector3(x, 0.9, z).project(this.camera)
            out.push({ x, z, free: this.standable(x, z), sx: Math.round(((p.x + 1) / 2) * window.innerWidth), sy: Math.round(((1 - p.y) / 2) * window.innerHeight) })
          }
        return out
      }
    }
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

  private _inspect = false
  /** Looking around closely (the Home screen's inspect chip): the free camera, and a tap flies to the spot. */
  get inspect() { return this._inspect }
  set inspect(v: boolean) {
    this._inspect = v
    if (v && this.cam.mode === 'overview') this.cam.setMode('free')
    else if (!v && this.cam.mode === 'free') this.cam.setMode('overview')
  }

  rotateBy(rad: number) {
    this.cam.rotate(rad)
    this.dirty = true
  }

  /** Zooms; when zooming in with a screen point (wheel, pinch centre) the view also drifts toward what is under it. */
  zoomBy(f: number, at?: { x: number; y: number }) {
    const before = this.want.radius
    this.cam.zoom(f)
    if (at && f < 1 && this.want.radius < before && this.cam.limits.pan) {
      const r = this.renderer.domElement.getBoundingClientRect()
      this.raycaster.setFromCamera(new THREE.Vector2(((at.x - r.left) / r.width) * 2 - 1, -((at.y - r.top) / r.height) * 2 + 1), this.camera)
      const hit = this.raycaster.intersectObjects([this.root, this.dynamic, this.pet.group], true).find((h) => h.object.visible && h.distance > 0.3)
      const p = hit?.point ?? this.raycaster.ray.intersectPlane(this.floorPlane, new THREE.Vector3()) ?? null
      if (p) {
        const k = Math.min(0.6, (1 - this.want.radius / before) * 1.6)
        this.want.tgt.lerp(p, k).clamp(this.cam.panMin, this.cam.panMax)
      }
    }
    this.dirty = true
  }

  /** Moves the look-at point across the screen plane by a pixel delta (two-finger drag, right/shift drag). */
  private panBy(dxPx: number, dyPx: number) {
    if (!this.cam.limits.pan) return
    const h = Math.max(1, this.renderer.domElement.clientHeight)
    const unit = (2 * this.radius * Math.tan((this.camera.fov * Math.PI) / 360)) / h
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0)
    right.y = 0
    right.normalize()
    const forward = new THREE.Vector3(-right.z, 0, right.x)
    this.cam.pan(right.multiplyScalar(-dxPx * unit).add(forward.multiplyScalar(-dyPx * unit)))
    this.dirty = true
  }

  /** Flies close to the point under the pointer (double tap / double click): look at details up close. */
  private focusPoint(e: PointerEvent): boolean {
    // A framed view (a panel is open on a piece of furniture) is not the place to wander off from.
    if (this.cam.mode !== 'overview' && this.cam.mode !== 'free' && this.cam.mode !== 'follow') return false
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
    if (this.cam.mode !== 'follow') this.cam.setMode('free')
    this.want.tgt.copy(h.point).clamp(this.cam.panMin, this.cam.panMax)
    this.want.radius = clamp(dist * 0.42, 1.5, this.baseRadius)
    this.want.pol = clamp(this.pol, 0.7, 1.2)
    this.dirty = true
    return true
  }

  /** The view before the last framed view (a closeup, a panel). Kept for older callers: the controller remembers it itself. */
  rememberView() {}
  /** Back to the view that was showing before the last framed view. */
  returnToRoom() {
    // Standing at the shelf or the record player ends with its panel; sitting does not (they stay in the chair).
    const sp = this.seating
    if (sp?.active && sp.spot && !holds(sp.spot.doing)) sp.release()
    this.cam.leave()
    this.dirty = true
  }
  /** Follow the owner, or stop following. */
  showResident() {
    if (!this.avatar) return
    if (this.cam.mode === 'follow') this.cam.setMode(this._inspect ? 'free' : 'overview')
    else {
      this.avatar.group.visible = true
      this.cam.setMode('follow')
      this.want.tgt.copy(this.avatar.position)
      this.want.tgt.y = 0.65
      this.want.radius = 3.3
    }
    this.dirty = true
  }
  get camMode(): CamMode {
    return this.cam.mode
  }
  capturePhoto(aspect:number){
    this.paint()
    const src=this.renderer.domElement
    const w=Math.min(src.width,src.height*aspect),h=w/aspect
    const c=document.createElement('canvas');c.width=w;c.height=h
    c.getContext('2d')?.drawImage(src,(src.width-w)/2,(src.height-h)/2,w,h,0,0,w,h)
    return c.toDataURL('image/jpeg',.92)
  }
  enterDoorway() {
    // The door is at x=0, z=4.5. Look from just inside it toward the lit desk.
    if (this.opts.container.clientWidth < this.opts.container.clientHeight * .8) {
      this.camera.fov = HOME_FOV
      this.resize()
      const width = this.data?.house === 'villa' ? 8.5 : 6
      const horizontalExtent = (width + 6) * Math.SQRT1_2
      const distance = horizontalExtent / (2 * Math.tan(THREE.MathUtils.degToRad(HOME_FOV / 2)) * this.camera.aspect)
      this.jump(-Math.PI / 4, .98, distance * 1.1, new THREE.Vector3(width / 2, 1.15, 3))
      return
    }
    this.camera.fov=62
    this.camera.updateProjectionMatrix()
    const target=new THREE.Vector3(2.85,1.13,1.0)
    this.jump(-.62,1.43,4.05,target)
  }
  resetView() {
    this.camera.fov=HOME_FOV
    this.camera.updateProjectionMatrix()
    this.cam.toOverview({ az: Math.PI / 4, pol: this.basePol, radius: this.baseRadius, tgt: this.baseTgt.clone() }, this._inspect ? 'free' : 'overview')
    this.dirty = true
  }

  /** Moves the camera close to an object (the sheet that opens covers the lower part). */
  /** Adds a hotspot that has an anchor (used for the mailbox once the guestbook is known to exist). */
  addHotspot(id: string) {
    if (this.hotIds.includes(id) || !this.extraAnchors.has(id)) return
    this.hotIds = [...this.hotIds, id]
    this.buildHotspots()
    this.dirty = true
  }

  /**
   * Frame a piece of furniture. Where to look from, how close, and what to keep clear come from the registry (assets.ts
   * `viewFor`); the controller does the flying, remembers where the camera was, and `returnToRoom` goes back.
   */
  focus(id: string) {
    const a = ANCHORS[id]
    let p: THREE.Vector3 | null = this.anchorsKit.get(id)?.clone() ?? (a ? new THREE.Vector3(...a) : null)
    const o = this.objects.get(id)
    if (o) p = o.position.clone()
    if (id === 'pet') p = new THREE.Vector3(this.pet.position.x, 0.6, this.pet.position.z)
    if (!p) return
    const kind = id.startsWith('decor:') ? this.data?.decor.find((d) => `decor:${d.id}` === id)?.kind : undefined
    const spec = viewFor(kind ?? id)
    // The same framing at a wider lens needs a shorter distance.
    const lens = Math.tan((HOME_FOV * Math.PI) / 360) / Math.tan((this.camera.fov * Math.PI) / 360)
    // Someone seated (or standing) at what is being looked at is in the way of a straight-on view: look past their shoulder.
    const seated = !!spec.seated && !!this.seating?.active && this.seating.spot?.key === spec.seated.seat
    const wide = seated ? spec.seated!.radius : undefined
    const radius = wide !== undefined ? wide * lens : spec.radius !== undefined ? spec.radius * lens : Math.max(2.4, this.baseRadius * 0.3)
    const az = seated ? spec.seated!.az : spec.az !== undefined ? spec.az : this.cam.cur.az
    const look = (seated && spec.seated!.look) || spec.look || [0, 0, 0]
    const shot: Shot = {
      mode: seated ? 'shoulder' : 'closeup',
      id,
      pose: { az: nearestAz(this.cam.cur.az, az), pol: spec.pol ?? Math.max(this.basePol, 1.05), radius, tgt: p.clone().add(new THREE.Vector3(...look)) },
      safe: spec.safe,
      minRadius: spec.minRadius,
      maxRadius: spec.maxRadius,
    }
    this.cam.enter(shot)
    this.dirty = true
  }

  /**
   * Hands-on work with an object (turn a diary page, line up a photo): closer than a closeup, and the owner is hidden so
   * nothing stands between the player and the thing. The registry's `operate` entry gives the framing.
   */
  operate(id: string) {
    this.focus(id)
    const op = viewFor(id.startsWith('decor:') ? (this.data?.decor.find((d) => `decor:${d.id}` === id)?.kind ?? id) : id).operate
    const sh = this.cam.shot
    if (!op || !sh) return
    const pose = { ...sh.pose, tgt: sh.pose.tgt.clone() }
    const lens = Math.tan((HOME_FOV * Math.PI) / 360) / Math.tan((this.camera.fov * Math.PI) / 360)
    if (op.az !== undefined) pose.az = nearestAz(pose.az, op.az)
    if (op.pol !== undefined) pose.pol = op.pol
    if (op.radius !== undefined) pose.radius = op.radius * lens
    if (op.look) pose.tgt.add(new THREE.Vector3(...op.look))
    this.cam.enter({ ...sh, mode: 'operate', pose, minRadius: op.minRadius, maxRadius: op.maxRadius, hideAvatar: true })
    this.dirty = true
  }

  /** Sets the camera instantly (used by the visitor intro). */
  jump(az: number, pol: number, radius: number, tgt: THREE.Vector3) {
    this.cam.jump({ az, pol, radius, tgt }, this._inspect ? 'free' : 'overview')
    this.cam.dropReturn()
    this.dirty = true
  }

  flyTo(az: number, pol: number, radius: number, tgt: THREE.Vector3) {
    this.cam.flyTo({ az, pol, radius, tgt })
    this.dirty = true
  }

  get defaultRadius() {
    return this.baseRadius
  }

  // ---------------------------------------------------------------- input

  private onDown = (e: PointerEvent) => {
    // Capturing a pointer that the browser no longer knows about throws, and a throw here would leave the press
    // unregistered — no drag, and no tap either. The capture is an optimisation; losing it must not cost the tap.
    try {
      try {
        this.renderer.domElement.setPointerCapture?.(e.pointerId)
      } catch {
        /* a synthetic pointer (tests, pen lifts off) has no capture slot */
      }
    } catch {}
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
      const was = { az: this.want.az, pol: this.want.pol }
      this.cam.rotate(-dx * k, -dy * k)
      // Dragging turns the picture as you move, not after it: the eased pose follows at once, up to what the mode allows.
      this.az += this.want.az - was.az
      this.pol = this.want.pol
      this.vAz = ((this.want.az - was.az) / 0.016)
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
      this.cam.rotate(Math.max(-0.5, Math.min(0.5, this.vAz * 0.12)))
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
    return this.pickAt(e).id
  }

  /** The picked id and the mesh that was actually hit, so a tap can answer both the panel and the prop. */
  private pickAt(e: PointerEvent): { id: string | null; obj: THREE.Object3D | null } {
    this.raycaster.setFromCamera(this.ndc(e), this.camera)
    const roots = this.mode === 'exterior' ? [this.pet.group] : [...this.pickRoots.filter((r) => this.pickable(r)), this.pet.group]
    const hits = this.raycaster.intersectObjects(roots, true)
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object
      while (o) {
        if (o.userData.pick) return { id: o.userData.pick as string, obj: h.object }
        o = o.parent
      }
    }
    return { id: null, obj: null }
  }

  /** Slide out the drawer of the piece that was touched — the first one still closed, else close them.
   *  A tap that only opens a settings sheet leaves the room feeling like a picture of a room. */
  private pullDrawer(hit: THREE.Object3D | null) {
    if (!hit) return
    const near: typeof this.ctx.drawers = []
    for (const d of this.ctx.drawers) {
      let o: THREE.Object3D | null = hit
      while (o) {
        if (o === d.node || o === d.node.parent) { near.push(d); break }
        o = o.parent
      }
    }
    // Walk up from the hit until we meet the furniture that owns a drawer.
    if (!near.length) {
      for (const d of this.ctx.drawers) {
        let up: THREE.Object3D | null = d.node
        while (up && up.parent) {
          up = up.parent
          if (up === hit || up === hit.parent || up === (hit.parent?.parent ?? null)) { near.push(d); break }
        }
      }
    }
    if (!near.length) return
    const closed = near.find((d) => !d.open)
    if (closed) closed.open = true
    else for (const d of near) d.open = false
    sfx('paper')
    this.dirty = true
  }

  private pulse(hit: THREE.Object3D | null) {
    if (!hit) return
    // Hop up to the piece of furniture rather than the sub-mesh that was hit, otherwise only a drawer
    // front twitches and the desk behind it stays rigid.
    let o: THREE.Object3D = hit
    while (o.parent && o.parent !== this.root && o.parent !== this.dynamic) o = o.parent
    if (this.pulses.some((p) => p.o === o)) return
    this.pulses.push({ o, t: 0, s: o.scale.clone() })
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
    // A press that starts on a marker is captured by the canvas so the room can be dragged from there; the marker's own
    // click never arrives. Repeat the tap as what the finger was actually on, so every marker opens by touch as well as
    // by a synthetic click.
    const under = typeof document !== 'undefined' ? document.elementFromPoint(e.clientX, e.clientY) : null
    const marker = under instanceof Element ? (under.closest('.hotspot') as HTMLElement | null) : null
    if (marker?.dataset.id) { this.choose(marker.dataset.id); return }
    if(this.inspect && this.mode==='home'){
      this.raycaster.setFromCamera(this.ndc(e),this.camera)
      const hit=this.raycaster.intersectObjects([...this.pickRoots,this.dynamic,this.pet.group],true)[0]
      if(hit){this.want.tgt.copy(hit.point);this.want.radius=2.2;this.dirty=true}
      return
    }
    const { id, obj } = this.pickAt(e)
    if (id && id.startsWith('decor:') && !this.decorMode && this.mode === 'home' && this.avatar && this.seating) {
      const it = this.data?.decor.find((d) => `decor:${d.id}` === id)
      const spec = it && spotForDecor(it)
      if (spec) {
        this.pulse(obj)
        if (this.seating.spot?.key === spec.key && this.seating.active) this.seating.release()
        else this.useSpot(spec, id, obj)
        this.dirty = true
        return
      }
    }
    if (id) {
      if (id === 'door') sfx('door')
      else if (id === 'diary' || id === 'calendar') sfx('paper')
      this.pulse(obj)
      this.pullDrawer(obj)
      this.choose(id)
      return
    }
    if (this.mode === 'home' && (this.avatar || this.decorMode)) {
      this.raycaster.setFromCamera(this.ndc(e), this.camera)
      const p = new THREE.Vector3()
      if (this.raycaster.ray.intersectPlane(this.floorPlane, p)) {
        const x = Math.floor(p.x)
        const z = Math.floor(p.z)
        if (x >= 0 && z >= 0 && x < FLOOR_SIZE && z < FLOOR_SIZE) {
          const now = performance.now()
          const again = now - this.lastFloor.at < 420 && Math.abs(this.lastFloor.x - x) <= 1 && Math.abs(this.lastFloor.z - z) <= 1
          this.lastFloor = { at: now, x, z }
          if(this.decorMode) this.opts.onCell?.(x,z)
          else if (this.standable(x, z)) {
            if (again) this.afterStanding(() => { this.teleportTo(x, z) })
            else this.afterStanding(() => { this.walkTo(x, z) })
          } else {
            // Somebody tapped the bed, or the rug under the table. Standing still reads as "this is not a place",
            // which is the opposite of what a room wants to say, so walk to the nearest edge of it instead.
            const near = this.nearestStandable(x, z)
            if (near) this.afterStanding(() => { this.walkTo(near.x, near.z) })
          }
          this.dirty=true
        }
      }
    }
  }

  // ---------------------------------------------------------------- lighting

  setNight(night: boolean, instant = false) {
    this.night = night
    if (instant) this.nightMix = night ? 1 : 0
    this.opts.container.classList.toggle('is-night', night)
    this.opts.container.classList.toggle('is-day', !night)
    this.dirty = true
  }

  recordPlaying=false
  private lampsOn=true
  private lampNodes: THREE.Object3D[] = []
  private lampKick = 0
  private lampPhase = 0
  private daylightColor=''
  roomHour(setting:PeriodSetting,instant=false){
    const w=worldTime(setting,new Date()),h=w.hour
    this.daylightColor=w.period==='dusk'?'#f6a073':h<10?'#ffe1b9':'#fff0d2'
    this.setNight(w.isNight,instant)
    this.sun.position.x=h<10?-3:7;this.dirty=true
  }

  private applyLight() {
    const n = this.nightMix
    const lerp = (a: number, b: number) => a + (b - a) * n
    // Outside there is no ceiling to bounce light back: the night needs a little more air or the plot
    // reads as a black rectangle with a house cut out of it.
    const outdoor = this.mode === 'exterior' ? 1 : 0
    // A high key light and a low fill is what separates "a room at night" from "a flat diagram of a room".
    this.sun.intensity = lerp(6.6, 1.5 + outdoor * 0.9)
    this.sun.color.set(n > 0.5 ? '#b9c6ff' : this.daylightColor || '#ffd9a8')
    this.hemi.intensity = lerp(0.62, 0.22 + outdoor * 0.2)
    this.hemi.color.set(n > 0.5 ? '#2c3a63' : '#cfe2f2')
    this.hemi.groundColor.set(n > 0.5 ? '#1d1826' : '#8a765c')
    this.ambient.intensity = lerp(0.16, 0.1 + outdoor * 0.08)
    this.rim.intensity = lerp(0.62, 0.42)
    this.rim.color.set(n > 0.5 ? '#6c86c8' : '#b9d4ee')
    // Night used to run at 1.6 stops of gain: with a table lamp at arm's length the desk went to pure white
    // and the wall behind it lost the shelf. 1.4 keeps the room warm and lets the CRT, the paper and the
    // wood keep their detail.
    this.renderer.toneMappingExposure = lerp(1.42, 1.36)
    for (const l of this.ctx.lamps) {
      const base = (l.userData.base as number) ?? 1
      const flick = l.userData.flicker ? 1 + Math.sin(performance.now() / 120) * 0.05 : 1
      // Lamps keep a low ember in daylight so the room never loses its warm pools.
      // A lamp whose stand is fading (it is between the camera and what is being looked at) gives less light and glow.
      const seen = this.fadeOf(l)
      l.intensity = Number(this.lampsOn) * base * (0.3 + 0.7 * n) * 1.45 * flick * (0.35 + 0.65 * seen)
      const halo = l.userData.halo as THREE.Sprite | undefined
      if (halo) (halo.material as THREE.SpriteMaterial).opacity = Number(this.lampsOn) * (0.05 + 0.36 * n) * seen
    }
    for (const g of this.ctx.glows) g.mat.emissiveIntensity = lerp(g.day, g.night)
    if (this.dust) (this.dust.material as THREE.PointsMaterial).opacity = lerp(0.11, 0.34)
    this.pipeline?.setBackground(n > 0.5)
    this.renderer.domElement.style.setProperty('--night', String(n))
  }

  private paint() {
    if (this.pipeline) this.pipeline.render()
    else this.renderer.render(this.scene, this.camera)
  }

  /**
   * A turntable is not a spinning disc: it is a platter coming up to speed while a tone arm swings over
   * and drops. Both halves take about a second, which is the whole reason putting a record on feels
   * like something you did rather than something that happened.
   */
  private deck: { pivot: THREE.Object3D | null; spin: number; speed: number; arm: number; dropped: boolean } | null = null
  /** Where the record lives when it is not playing: a little rack on the cabinet top, right of the deck. */
  private rack: THREE.Group | null = null
  private carrierT = 0          // 0 = on the rack, 1 = on the platter
  private carrierGoal = 0
  private recordHome = new THREE.Vector3(2.96, 0.9, 0.36)
  private setupDeck() {
    if (this.deck) return this.deck
    // The kit is flattened into the root with an `hs_` prefix on the group, so the parts are found by
    // their own names rather than through a parent that is not named the way the source file names it.
    const disc = this.root.getObjectByName('record')
    const arm = this.root.getObjectByName('tone-arm')
    const head = this.root.getObjectByName('head-shell')
    const base = this.root.getObjectByName('arm-base')
    let pivot: THREE.Object3D | null = null
    if (arm && head && base) {
      // Swing both halves around the arm's base, not around their own centres, or the needle slides sideways.
      pivot = new THREE.Group()
      pivot.position.copy(base.position)
      arm.parent!.add(pivot)
      pivot.attach(arm)
      pivot.attach(head)
      pivot.userData.rest = pivot.rotation.y
      pivot.userData.restY = pivot.position.y
    }
    // The loop runs before the room is assembled, so a miss is not a verdict: try again next frame.
    if (!pivot || !disc) return { pivot: null, spin: 0, speed: 0, arm: 0, dropped: false }
    this.deck = { pivot, spin: 0, speed: 0, arm: 0, dropped: false }
    this.buildRack(disc)
    return this.deck
  }
  /**
   * The record waits beside the deck, propped against the little start knob the way a sleeve leans on a
   * turntable's plinth; when music starts it is lifted, turned over and set down on the platter.
   */
  private buildRack(disc: THREE.Object3D) {
    if (this.rack) return
    this.deckSpinNode = disc
    this.recordHome.copy(disc.position)
    this.recordRestQuat.copy(disc.quaternion)
    // Standing on edge to the right of the platter, tilted back a little so it catches the light.
    this.recordRackPos.set(this.recordHome.x + 0.24, this.recordHome.y + 0.13, this.recordHome.z + 0.02)
    // Edge-on pose = the rest pose turned about its own X axis, then angled so it is not a flat silhouette.
    this.recordRackQuat.copy(this.recordRestQuat).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.22, 0.55, 0)))
    // The kit disc is a plain near-black disc with no map; standing up, that reads as a ball. It also
    // ships without UVs, with rounded normals, and with the kit's world-space UV rewrite baked into its
    // shader. A fresh material is simpler than undoing all three.
    const src = disc as THREE.Mesh
    const g = src.geometry
    const np = g.attributes.position, nn = g.attributes.normal
    for (let i = 0; i < np.count; i++) nn.setXYZ(i, 0, np.getY(i) >= 0 ? 1 : -1, 0)
    nn.needsUpdate = true
    if (!g.attributes.uv) {
      const uv = new Float32Array(np.count * 2)
      for (let i = 0; i < np.count; i++) { uv[i * 2] = (np.getX(i) + 1) / 2; uv[i * 2 + 1] = 1 - (np.getZ(i) + 1) / 2 }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    }
    src.material = new THREE.MeshStandardMaterial({ map: vinylTex(), roughness: 0.6, metalness: 0.02, side: THREE.DoubleSide })
    this.rack = new THREE.Group()
    // A thin wooden rest, so the disc is not balancing on nothing.
    const rest = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.12), new THREE.MeshStandardMaterial({ color: '#8a6a4a', roughness: 0.9 }))
    rest.position.copy(this.recordRackPos).add(new THREE.Vector3(0.02, -0.1, 0))
    this.rack.add(rest)
    this.root.add(this.rack)
    this.dirty = true
  }
  private recordRestQuat = new THREE.Quaternion()
  private recordRackPos = new THREE.Vector3()
  private recordRackQuat = new THREE.Quaternion()
  private deckSpinNode: THREE.Object3D | null = null
  private discSpin = 0
  liveScreen: import('./builders.ts').LiveScreen | null = null
  private discPose = new THREE.Quaternion()
  private updateDeck(dt: number) {
    const d = this.setupDeck()
    this.updateCarrier(dt)
    const target = this.recordPlaying ? 3.49 : 0
    const ease = 1 - Math.exp(-dt * (this.recordPlaying ? 4.2 : 2.4))
    d.speed += (target - d.speed) * ease
    if (this.deckSpinNode) {
      // The disc's pose is a quaternion (rack ↔ platter); the spin is a turn about its own axis on top.
      this.discSpin += d.speed * dt
      const spinQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.discSpin)
      this.deckSpinNode.quaternion.copy(this.discPose).multiply(spinQ)
    }
    // The arm only lowers once the platter is moving; a needle on a still record is a scratch.
    const armGoal = this.recordPlaying ? 1 : 0
    d.arm += (armGoal - d.arm) * (1 - Math.exp(-dt * 3.2))
    if (d.pivot) {
      const rest = (d.pivot.userData.rest as number) ?? 0
      d.pivot.rotation.y = rest - d.arm * 0.34
      // The kit models the arm a good 3 cm clear of the platter, which reads as hovering. It lowers with
      // the swing and drops the last millimetre onto the groove, where the needle actually goes.
      const lift = 1 - d.arm
      const landing = d.arm > 0.9 ? 0.004 * Math.min(1, (d.arm - 0.9) * 10) : 0
      d.pivot.position.y = ((d.pivot.userData.restY as number) ?? 0.1) - 0.027 * (1 - lift) - landing
      this.dirty = true
    }
  }
  /**
   * The record itself: lifted off the rack, carried over the platter, lowered onto the spindle; and the
   * reverse when the music stops. The platter only starts once it is down, and the arm follows.
   */
  private updateCarrier(dt: number) {
    const disc = this.deckSpinNode
    if (!disc || !this.recordRestQuat) return
    this.carrierGoal = this.recordPlaying ? 1 : 0
    const speed = this.carrierGoal > this.carrierT ? 1.5 : 1.2
    this.carrierT += Math.sign(this.carrierGoal - this.carrierT) * Math.min(Math.abs(this.carrierGoal - this.carrierT), dt * speed)
    const t = Math.max(0, Math.min(1, this.carrierT))
    const a = this.recordRackPos, b = this.recordHome
    // Lift straight up, carry across in a shallow arc, lower onto the spindle. The disc turns from
    // upright to flat during the carry, which is the part that reads as "turning it over in your hands".
    const lift = 0.26
    let pos: THREE.Vector3
    if (t < 0.3) pos = a.clone().lerp(a.clone().add(new THREE.Vector3(0, lift, 0)), t / 0.3)
    else if (t < 0.7) { const u = (t - 0.3) / 0.4; pos = a.clone().add(new THREE.Vector3(0, lift, 0)).lerp(b.clone().add(new THREE.Vector3(0, lift, 0)), u); pos.y += Math.sin(u * Math.PI) * 0.05 }
    else pos = b.clone().add(new THREE.Vector3(0, lift, 0)).lerp(b, (t - 0.7) / 0.3)
    disc.position.copy(pos)
    const turn = Math.max(0, Math.min(1, (t - 0.1) / 0.6))
    this.discPose.copy(this.recordRackQuat).slerp(this.recordRestQuat, turn)
    disc.quaternion.copy(this.discPose)
    // Once it is down the platter owns it; the spin is applied as a rotation about its own up axis.
    this.dirty = true
  }

  private makeDust() {
    const count = 150
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = Math.random() * 6
      pos[i * 3 + 1] = 0.15 + Math.random() * 2.9
      pos[i * 3 + 2] = Math.random() * 6
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const m = new THREE.PointsMaterial({
      size: 0.022,
      map: glowTexture(),
      color: '#ffe4bd',
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
    this.dust = new THREE.Points(geo, m)
    this.dust.frustumCulled = false
    this.scene.add(this.dust)
  }

  // ---------------------------------------------------------------- loop

  private resize() {
    const c = this.opts.container
    const w = Math.max(1, c.clientWidth)
    const h = Math.max(1, c.clientHeight)
    this.renderer.setSize(w, h, false)
    this.pipeline?.setSize(w, h, this.renderer.getPixelRatio())
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.camera.aspect = w / h
    // Portrait screens stand farther back (and look more from above) to fit the whole room.
    const asp = w / h
    // Portrait phones get their own framing, not a shrunken desktop one: the room must fill the narrow width and
    // the owner must stay on screen, so the camera comes in closer, sits lower and looks up a little.
    // Stand in the room, do not look at it from outside. The old framing pulled back until the whole box fitted, which
    // turns a home into a model of a home: outer walls, a cut-away roof, everything the size of a doll's house on a
    // table. A short lens at eye height, with the wall behind you doing the framing, is the difference between
    // "here is your room" and "here is a picture of your room".
    if (asp < 0.8) {
      this.baseRadius = 3.55
      this.basePol = 1.24
      this.baseTgt = new THREE.Vector3(TARGET.x, 1.24, TARGET.z)
    } else {
      this.baseRadius = 3.35
      this.basePol = 1.28
      this.baseTgt = new THREE.Vector3(TARGET.x, 1.28, TARGET.z)
    }
    this.cam.rebase({ radius: this.baseRadius, pol: this.basePol })
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  /** Boxes of what can stand between the camera and what it looks at. Rebuilt only when the room is. */
  private occluders(): Occluder[] {
    if (!this.occluderCache) {
      const list: { id: string; obj: THREE.Object3D; box: THREE.Box3 }[] = []
      this.root.updateMatrixWorld(true)
      this.dynamic.updateMatrixWorld(true)
      for (const [id, obj] of this.objects) if (id.startsWith('decor:')) list.push({ id, obj, box: new THREE.Box3().setFromObject(obj) })
      for (const n of BIG_FURNITURE) {
        const obj = this.furniture?.getObjectByName(n)
        if (obj) list.push({ id: n, obj, box: new THREE.Box3().setFromObject(obj) })
      }
      this.occluderCache = list
    }
    const out: Occluder[] = this.occluderCache
    // The owner stands (or sits) where they are now, so their box is made fresh: a person is about 0.5 wide.
    const a = this.avatar
    if (a?.group.visible && this.cam.mode !== 'follow' && this.cam.mode !== 'tryon') {
      const p = a.position
      return [...out, { id: 'avatar', box: new THREE.Box3(new THREE.Vector3(p.x - 0.28, 0, p.z - 0.28), new THREE.Vector3(p.x + 0.28, ROOM_PERSON_HEIGHT + 0.1, p.z + 0.28)) }]
    }
    return out
  }

  /** Where the camera may be when it is inside the room. */
  private roomBox(): THREE.Box3 {
    const east = this.data?.house === 'villa' ? 8.4 : 5.9
    return new THREE.Box3(new THREE.Vector3(0.2, 0.2, 0.2), new THREE.Vector3(east, 2.55, 5.9))
  }

  /**
   * What is between the camera and what it looks at becomes see-through, and solid again when it is not. Materials are
   * copied the first time (the models share theirs), and the copies are the room's to dispose of.
   */
  private fadeBlockers(blocked: string[], dt: number) {
    const want = new Set(blocked)
    const objs = new Map<string, THREE.Object3D>()
    for (const o of this.occluderCache ?? []) objs.set(o.id, o.obj)
    for (const id of want) {
      const o = objs.get(id)
      if (o && !this.fades.has(o)) this.fades.set(o, 1)
    }
    for (const [o, v] of this.fades) {
      const isBlocked = [...want].some((id) => objs.get(id) === o)
      const goal = isBlocked ? FADE_TO : 1
      const next = this.opts.reduceMotion ? goal : v + (goal - v) * Math.min(1, dt * 9)
      const value = Math.abs(next - goal) < 0.01 ? goal : next
      if (value !== v) {
        this.setObjectAlpha(o, value)
        this.fades.set(o, value)
        this.applyLight()
        this.dirty = true
      }
      if (value === 1 && !isBlocked) this.fades.delete(o)
    }
  }

  /** 1 unless the object this light belongs to is currently faded for the camera. */
  private fadeOf(o: THREE.Object3D): number {
    if (!this.fades.size) return 1
    for (let p: THREE.Object3D | null = o; p; p = p.parent) {
      const v = this.fades.get(p)
      if (v !== undefined) return v
    }
    return 1
  }

  private setObjectAlpha(o: THREE.Object3D, a: number) {
    // Nearly gone is gone: a ghost of a lamp stand laid over the person is worse than the lamp being absent for a moment.
    o.visible = a > 0.1
    o.traverse((n) => {
      const m = n as THREE.Mesh
      if (!m.isMesh) return
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      const own = mats.map((mat) => {
        const mm = mat as THREE.MeshStandardMaterial
        if (!mm.userData.fadeCopy) {
          const c = mm.clone()
          c.userData = { ...mm.userData, fadeCopy: true, roomOwned: true, solidTransparent: mm.transparent, solidDepthWrite: mm.depthWrite }
          // A lit lampshade or a screen is driven by day and night through ctx.glows: the copy takes over from the original.
          for (const g of this.ctx.glows) if (g.mat === mm) g.mat = c
          return c
        }
        return mm
      })
      m.material = Array.isArray(m.material) ? own : own[0]!
      for (const mm of own) {
        mm.opacity = a
        mm.transparent = a < 0.99 || !!mm.userData.solidTransparent
        mm.depthWrite = a > 0.95 ? (mm.userData.solidDepthWrite as boolean) : false
        mm.needsUpdate = true
      }
    })
  }

  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    if (document.hidden || !this.visible) return
    const now = performance.now()
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.elapsed += dt
    // Miss the budget for a second straight and give up resolution instead of frames: a slightly
    // softer image that still moves beats a crisp slideshow.
    this.slowFrames = dt > 0.024 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2)
    if (this.slowFrames > 40 && this.pixelCap > 0.8) {
      this.pixelCap = Math.max(0.8, this.pixelCap - 0.25)
      this.renderer.setPixelRatio(this.pixelCap)
      this.pipeline?.setSize(this.renderer.domElement.clientWidth, this.renderer.domElement.clientHeight, this.pixelCap)
      this.slowFrames = 0
    }
    const t = this.elapsed
    this.syncGuideAsk()
    this.breatheAnswer(now)
    this.stringLights?.update(now,!!this.opts.reduceMotion)
    const animated = !this.opts.reduceMotion
    // The curtains are the only thing in the frame that moves on its own, so they get the clock.
    if (animated) for (const m of this.ctx.winds) {
      const shaders = m.userData.shaders as { uniforms: Record<string, { value: number }> }[] | undefined
      if (shaders) for (const sh of shaders) {
        if (sh.uniforms.uWind) sh.uniforms.uWind.value = t
      }
    }

    // Camera: the controller eases the pose, keeps it inside the room and clear of furniture, and says what is in the way.
    const before = [this.az, this.pol, this.radius, this.tgt.x, this.tgt.y, this.tgt.z]
    const nowMs = performance.now()
    // A room you are standing in never holds perfectly still. Two slow sines (one for the drift, one
    // for the breath) are enough to stop the shot from reading as a screenshot.
    const drift = Math.sin(nowMs * 0.00021) * 0.0135 + Math.sin(t * 0.00057) * 0.004
    const breath = Math.sin(nowMs * 0.00034) * 0.006
    this.cam.reduceMotion = !!this.opts.reduceMotion
    // The overview is a dollhouse shot: it has to stand outside the room to fit the room in frame, and the
    // wall in the way fades (avoid: 'fade'). Every other mode is a body inside the room, so it stays inside.
    // Every mode is a body inside the room now, so the camera is always kept inside the walls.
    const room = this.roomBox()
    const frame = this.cam.update(dt, { occluders: this.occluders(), room, owner: this.avatar?.group.visible ? this.avatar.position : null, azExtra: drift })
    const camChanged = before.some((v, i) => Math.abs(v - [this.az, this.pol, this.radius, this.tgt.x, this.tgt.y, this.tgt.z][i]!) > 1e-5) || this.cam.shifting
    this.framePos.copy(frame.position)
    this.camera.position.copy(frame.position)
    this.camera.position.y += breath
    this.fadeBlockers(frame.blocked, dt)
    if (this.avatar && this.mode === 'home' && this.data?.outfit !== 'hidden') this.avatar.group.visible = !this.cam.hidesAvatar
    // The person turns their head to whoever is holding the camera.
    if (this.avatar) this.avatar.gazeAt = this.camera.position
    const ceiling=this.shell?.group.getObjectByName('interior-ceiling')
    if(ceiling){
      // A cutaway room has no ceiling: keeping it only for the inside-the-room camera stops it from
      // swallowing the top third of the frame.
      ceiling.visible=this.mode==='home'&&frame.radius<3.4
    }
    this.camera.lookAt(this.tgt)
    // Focus lands on what the camera is looking at, so zooming in on the desk softens the far wall
    // instead of sharpening everything at once.
    this.pipeline?.setFocus(Math.max(1.2, this.camera.position.distanceTo(this.tgt)))
    // A switched bulb shakes its stand for a moment. It is a 40 cm object, so the amplitude is tiny;
    // what the eye reads is that the room answered the tap, not that a lamp wobbled.
    if (this.lampKick > 0.0015 || Math.abs(this.lampNodes[0]?.rotation.z ?? 0) > 0.0005) {
      this.lampKick *= Math.exp(-dt * 5.5)
      this.lampPhase += dt * 24
      const a = this.lampKick * 0.03
      for (const l of this.lampNodes) {
        const rest = l.userData.rest as { y: number; z: number } | undefined
        l.rotation.z = (rest?.z ?? 0) + a * Math.sin(this.lampPhase)
        l.position.y = (rest?.y ?? 0) + a * 0.6 * Math.sin(this.lampPhase * 1.3)
      }
    }

    for (const d of this.ctx.drawers) {
      const goal = d.open ? 1 : 0
      if (Math.abs(d.k - goal) < 0.002) { d.k = goal; continue }
      // Second-order spring rather than a lerp: a drawer that slides out on an exponential ease looks
      // like a UI transition, while one that overshoots a few millimetres and settles looks like wood.
      d.v = (d.v ?? 0) + (goal - d.k) * 260 * dt - (d.v ?? 0) * 18 * dt
      d.k = Math.min(1.08, Math.max(-0.08, d.k + (d.v ?? 0) * dt))
      const e = d.k < 0 ? 0 : d.k
      d.node.position.copy(d.home).addScaledVector(d.dir, 0.1 * e)
      this.dirty = true
    }

    if (this.pulses.length) {
      for (const p of this.pulses) {
        p.t += dt
        const k = p.t < 0.5 ? 1 + 0.032 * Math.sin(p.t * 26) * Math.exp(-p.t * 9) : 1
        p.o.scale.set(p.s.x * k, p.s.y * (2 - k), p.s.z * k)
      }
      this.pulses = this.pulses.filter((p) => {
        if (p.t < 0.5) return true
        p.o.scale.copy(p.s)
        return false
      })
      this.dirty = true
    }

    // Walls between the camera and the room fade out.
    let fading = false
    for (const w of this.shell?.walls ?? []) {
      const dot = this.camera.position.clone().sub(w.point).dot(w.inward)
      const target = dot > 0.2 ? 1 : 0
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

    if(this.seating?.busy){this.seating.tick(dt);this.dirty=true}
    if (this.shakes.length) {
      // A short, damped side-to-side: "no", said politely. With reduced motion the knock is all there is.
      for (const sh of this.shakes) {
        sh.t += dt
        const k = this.opts.reduceMotion ? 0 : Math.exp(-sh.t * 9) * Math.sin(sh.t * 46) * 0.035
        sh.o.position.x = sh.x + k
      }
      for (const sh of this.shakes) if (sh.t > 0.45) sh.o.position.x = sh.x
      this.shakes = this.shakes.filter((sh) => sh.t <= 0.45)
      this.dirty = true
    }
    if(this.avatar&&!this.avatar.moving&&this.route.length){const next=this.route.shift()!;this.avatar.goTo(next.x+.5,next.z+.5);this.dirty=true}
    if (animated) {
      if (this.dust) this.dust.rotation.y = t * 0.018
      this.updateDeck(dt)
      this.liveScreen?.update(dt)
      this.avatar?.update(dt,t)
      this.pet.update(dt, t)
      if (this.led && this.data?.welcome) this.led.emissiveIntensity = 0.7 + (Math.sin(t * 3) + 1) * 0.5
      if (this.ring.visible) this.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.05)
      for (const l of this.ctx.lamps) l.userData.flicker = l.distance < 2
    } else if (this.dirty) {
      this.avatar?.update(0.016,t)
      this.pet.update(0.016, t)
    }

    {
      const near = clamp((4.6 - this.radius) / 3.2, 0, 1)
      // A light bolted to the camera blows out whatever you zoom into: at 7 cd the sofa went pure
      // white the moment the framing tightened. This is a lift, not a key light.
      this.fill.intensity = near * near * (this.nightMix > 0.5 ? 0.5 : 0.75)
      this.fill.position.copy(this.camera.position)
    }
    this.updateSay(now)
    if (animated || this.dirty || camChanged || fading || lightChanged) {
      // The sun and furniture stay put. Reuse the depth map between pet animation samples.
      if (this.dirty || fading || lightChanged || (animated && now - this.lastShadowUpdate >= 125)) {
        this.renderer.shadowMap.needsUpdate = true
        this.lastShadowUpdate = now
      }
      this.paint()
      this.updateHotspots()
      this.dirty = false
    }
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.sayEl?.remove()
    this.ro.disconnect()
    this.io.disconnect()
    document.removeEventListener('visibilitychange', this.onVis)
    for (const h of this.hots) h.el.remove()
    window.clearTimeout(this.lostTimer)
    const el = this.renderer.domElement
    el.removeEventListener('webglcontextlost', this.onLost)
    el.removeEventListener('webglcontextrestored', this.onRestored)
    disposeTree(this.scene)
    this.pipeline?.dispose()
    this.renderer.dispose()
    // Release the GPU context now instead of waiting for garbage collection (contexts are a scarce resource).
    this.renderer.forceContextLoss()
    el.remove()
  }

  /** For tests: the current camera azimuth in radians. */
  get azimuth() {
    return this.az
  }
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

/** The equivalent of `target` (mod 2π) that is closest to `current`, so reset turns the short way. */

export function disposeTree(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  const geometries = new Set<THREE.BufferGeometry>()
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.geometry && !o.userData.kit) geometries.add(m.geometry)
    const local = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []
    for (const mat of local) {
      if (o.userData.kit && !mat.userData.roomOwned) continue
      materials.add(mat)
      for (const value of Object.values(mat)) {
        const tex = value as THREE.Texture | null
        if (tex?.isTexture && (!o.userData.kit || tex.userData.roomOwned)) textures.add(tex)
      }
    }
  })
  textures.forEach(t => t.dispose())
  materials.forEach(m => m.dispose())
  geometries.forEach(g => g.dispose())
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

let _vinyl: THREE.Texture | null = null
function vinylTex() {
  if (_vinyl) return _vinyl
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n
  const g = c.getContext('2d')!
  const cx = n / 2
  g.fillStyle = '#15181c'; g.fillRect(0, 0, n, n)
  // grooves: thin rings with a faint sheen every few
  for (let r = 52; r < 250; r += 3) {
    g.strokeStyle = r % 21 === 0 ? 'rgba(120,130,150,.22)' : 'rgba(40,44,52,.9)'
    g.lineWidth = 1.2
    g.beginPath(); g.arc(cx, cx, r, 0, Math.PI * 2); g.stroke()
  }
  // label
  g.fillStyle = '#d9b36a'; g.beginPath(); g.arc(cx, cx, 46, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#7a3b3b'; g.beginPath(); g.arc(cx, cx, 40, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#f3e3c2'; g.font = 'bold 13px Georgia, serif'; g.textAlign = 'center'; g.fillText('LITTLE', cx, cx - 6); g.fillText('INTERNET', cx, cx + 10)
  g.fillStyle = '#0a0a0c'; g.beginPath(); g.arc(cx, cx, 5, 0, Math.PI * 2); g.fill()
  _vinyl = new THREE.CanvasTexture(c)
  _vinyl.colorSpace = THREE.SRGBColorSpace
  _vinyl.anisotropy = 4
  return _vinyl
}
