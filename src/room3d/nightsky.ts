import * as THREE from 'three'
import { planBurst, type BurstOpts, type PatternId } from '../gesture/patterns.ts'
import { heartOutline, heartSchedule, rocketSpeedFor, swirlFor } from '../gesture/feel.ts'

/**
 * The sky outside the window, as a place rather than a picture. A dome whose shader draws the
 * gradient, the stars and a slow band of milky light; three ridgelines; a dark lawn; fireflies. And
 * the two things you do there: draw with a fingertip (a ribbon of sparks that follows a pointer) and
 * let go of a firework. Everything is a point cloud, so a thousand sparks cost one draw call.
 */

type Spark = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; hue: number; size: number; drag: number; grav: number; tw: number; warm: number; trail: boolean; still: boolean; tr?: number; guide?: boolean; att?: { x: number; y: number; z: number; k: number } }

const WHITE = new THREE.Color('#fff6e0')
/** How many line segments the glowing stroke can hold at once (four vertices each). */
const RIBBON_SEGMENTS = 6000
/** A long written line has to outlive the letters that were drawn first. */
const TRAIL_LIFE_MS = 90_000
const GUIDE_LIFE_MS = 120_000


export class NightSky {
  readonly group = new THREE.Group()
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.05, 220)
  private sparks: Spark[] = []
  private trailQ: number[] = []
  private points: THREE.Points
  private pos: Float32Array
  private col: Float32Array
  private siz: Float32Array
  private max = 2800
  private dome: THREE.Mesh
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  private t = 0
  private trail: THREE.Vector3 | null = null
  private lastTrail = 0
  onSpent: ((n: number) => void) | null = null
  private later: { at: number; fn: () => void }[] = []
  /** One colour reused for every spark every frame (a new one per spark per frame was most of the garbage). */
  private tmpC = new THREE.Color()
  /** A low warm glow that outlasts the flash of a burst, so the sky does not snap back to dark. */
  private glow = 0
  /** A very small push on the field of view when light is released or lands (0 with reduced motion). */
  private kick = 0
  private readonly baseFov = 52
  private lastGather = -1
  private charged = false

  constructor() {
    // --- sky dome: a gradient, a horizon glow, stars and a soft galactic band, all in one shader.
    const domeGeo = new THREE.SphereGeometry(120, 48, 32)
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uHue: { value: new THREE.Color('#5a3f6e') }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color('#ffd9a0') }, uFlashDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vDir; uniform float uTime; uniform vec3 uHue; uniform float uFlash; uniform vec3 uFlashCol; uniform vec3 uFlashDir;
        float hash(vec3 p){ p = fract(p*0.3183099+vec3(0.1,0.2,0.3)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float star(vec3 d, float scale, float tw){
          vec3 q = d*scale; vec3 i = floor(q); vec3 f = fract(q)-0.5;
          float h = hash(i); if(h < 0.86) return 0.0;
          vec3 o = vec3(hash(i+1.3),hash(i+2.7),hash(i+5.1))-0.5; float r = length(f-o*0.6);
          float twk = 0.6+0.4*sin(uTime*(0.6+h)+h*40.0);
          return smoothstep(0.08,0.0,r)*twk;
        }
        void main(){
          float y = clamp(vDir.y, -0.1, 1.0);
          vec3 top = vec3(0.035,0.045,0.12);
          vec3 mid = uHue*0.55;
          vec3 low = vec3(0.42,0.26,0.36);
          vec3 col = mix(low, mid, smoothstep(-0.02,0.22,y));
          col = mix(col, top, smoothstep(0.18,0.7,y));
          // horizon glow, strongest where the ridge dips
          col += vec3(0.35,0.18,0.14)*smoothstep(0.18,0.0,y)*0.9;
          // a milky band tilted across the sky
          float band = exp(-pow((vDir.y*0.8 + vDir.x*0.55 - 0.25)*3.2,2.0));
          col += vec3(0.22,0.19,0.26)*band*0.55;
          float s = star(vDir,120.0,0.0)*1.1 + star(vDir,60.0,0.0)*0.7 + star(vDir,24.0,0.0)*1.3;
          col += vec3(1.0,0.94,0.82)*s*smoothstep(0.02,0.25,y);
          // a firework lights the sky around it, and a little of the whole sky
          float fg = pow(max(dot(normalize(vDir), uFlashDir), 0.0), 5.0);
          col += uFlashCol * uFlash * (0.3 * fg + 0.028);
          gl_FragColor = vec4(col,1.0);
        }`,
    })
    this.dome = new THREE.Mesh(domeGeo, domeMat)
    this.group.add(this.dome)

    // --- the moon, a soft disc with a halo sprite behind it.
    const moon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 24), new THREE.MeshBasicMaterial({ color: '#fff6e2', fog: false }))
    // Upper left, inside the frame: the header sits in the top-left corner, so the moon is lifted clear of it
    // and kept well away from the middle, where a firework goes off.
    moon.position.set(-38, 33, -76)
    this.group.add(moon)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex(), color: '#ffe9b8', transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending }))
    halo.position.copy(moon.position); halo.scale.setScalar(26)
    this.group.add(halo)
    const moonHalo2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex(), color: '#cfd4ff', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }))
    moonHalo2.position.copy(moon.position); moonHalo2.scale.setScalar(54)
    this.group.add(moonHalo2)

    // --- three ridgelines, each a little lighter and bluer than the one in front of it.
    const ridge = (z: number, height: number, col: string, seed: number, w = 260) => {
      const shape = new THREE.Shape()
      shape.moveTo(-w / 2, -4)
      const n = 64
      for (let i = 0; i <= n; i++) {
        const x = -w / 2 + (i / n) * w
        const y = height * (0.5 + 0.5 * Math.sin(i / 7 + seed) * Math.cos(i / 3.1 + seed * 2)) + Math.sin(i * 1.7 + seed) * height * 0.08
        shape.lineTo(x, y)
      }
      shape.lineTo(w / 2, -4)
      const mat = new THREE.MeshBasicMaterial({ color: col, fog: false })
      this.ridgeMats.push({ mat, base: new THREE.Color(col) })
      const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat)
      m.position.set(0, -2, z)
      this.group.add(m)
    }
    ridge(-95, 16, '#1a1d3d', 1.3)
    ridge(-70, 11, '#131635', 3.7)
    ridge(-45, 6.5, '#0d1029', 6.1)

    // --- lawn: a disc that darkens toward the viewer and lightens toward the ridge, so the field has a depth instead of
    // reading as a black void under the controls. A radial ramp does the job with no extra light in the scene.
    const lawnTex = (() => {
      const c = document.createElement('canvas')
      c.width = c.height = 256
      const g = c.getContext('2d')!
      const rg = g.createRadialGradient(128, 128, 8, 128, 128, 128)
      // The camera always stands near the middle of the disc, so the ramp has to fall away fast over the first half:
      // that is the only part of the field the player ever sees below the ridge.
      rg.addColorStop(0, '#3d5546')
      rg.addColorStop(0.22, '#31463a')
      rg.addColorStop(0.45, '#22332b')
      rg.addColorStop(0.66, '#161f1b')
      rg.addColorStop(0.85, '#120f18')
      rg.addColorStop(1, '#100e16')
      g.fillStyle = rg
      g.fillRect(0, 0, 256, 256)
      const tex = new THREE.CanvasTexture(c)
      tex.colorSpace = THREE.SRGBColorSpace
      // The disc is 120 units across but the player only ever sees the first 40 or so, so the ramp is zoomed in:
      // without this the whole visible field lands on one colour and reads as flat paint.
      tex.repeat.set(2.4, 2.4)
      tex.offset.set(-0.7, -0.7)
      return tex
    })()
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(120, 64), new THREE.MeshBasicMaterial({ color: '#ffffff', map: lawnTex }))
    lawn.rotation.x = -Math.PI / 2; lawn.position.y = -2.2
    this.group.add(lawn)

    // --- the field you are sitting in. Without a near silhouette the lawn is a flat green band between the
    // player and the mountains, and the bottom third of the screen is empty paint. Two camera-fixed fringes
    // of grass stand in front, one dark and close, one lighter and further, which gives the hill a depth the
    // lawn alone cannot: the near blades read as "you are lying in the grass", the far ones hide the seam.
    const fringe = (seed: number, tone: string, opacity: number, distance: number, height: number, blades: number) => {
      const c = document.createElement('canvas')
      c.width = 1024; c.height = 256
      const g = c.getContext('2d')!
      g.clearRect(0, 0, c.width, c.height)
      let s = seed
      const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
      g.fillStyle = tone
      for (let i = 0; i < blades; i++) {
        const x = rnd() * c.width
        const h = 40 + rnd() * (rnd() < 0.18 ? 200 : 120)
        const lean = (rnd() - 0.5) * 34
        const w = 2 + rnd() * 4
        g.beginPath()
        g.moveTo(x - w, c.height)
        g.quadraticCurveTo(x + lean * 0.4, c.height - h * 0.6, x + lean, c.height - h)
        g.quadraticCurveTo(x + lean * 0.4 + w * 0.8, c.height - h * 0.55, x + w, c.height)
        g.closePath(); g.fill()
      }
      // a few seed heads, so the fringe is not a comb of identical blades
      for (let i = 0; i < blades / 6; i++) {
        const x = rnd() * c.width, y = c.height - (60 + rnd() * 120)
        g.beginPath(); g.ellipse(x, y, 2.4, 8 + rnd() * 6, (rnd() - 0.5) * 0.5, 0, Math.PI * 2); g.fill()
      }
      const tex = new THREE.CanvasTexture(c)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.userData.roomOwned = true
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, depthTest: false, fog: false })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
      // Camera space: bottom edge of the frame, whatever the camera does. `distance` sets the parallax layer.
      const halfH = Math.tan((this.camera.fov * Math.PI) / 360) * distance
      mesh.position.set(0, -halfH + height / 2, -distance)
      mesh.scale.set(2 * halfH * 1.9, height, 1)
      mesh.renderOrder = 2
      mesh.frustumCulled = false
      this.camera.add(mesh)
    }
    fringe(11, '#0a0c14', 0.96, 3.0, 0.62, 220)
    fringe(29, '#121423', 0.85, 7.5, 0.86, 260)
    fringe(47, '#1c1a2e', 0.6, 15, 1.1, 240)

    // --- far lights: a village in the valley under the ridge. Three or four warm pinpricks say "other people
    // live out here" better than another hill, and they give the eye a sense of distance at night.
    const villageGeo = new THREE.BufferGeometry()
    const vpos: number[] = []
    let vse = 99
    const vr = () => { vse = (vse * 48271) % 2147483647; return vse / 2147483647 }
    for (let i = 0; i < 34; i++) {
      const x = (vr() - 0.5) * 90
      const y = -1.4 + vr() * 1.4
      vpos.push(x, y, -40 - vr() * 8)
    }
    villageGeo.setAttribute('position', new THREE.Float32BufferAttribute(vpos, 3))
    const village = new THREE.Points(villageGeo, new THREE.PointsMaterial({ size: 0.16, map: radialTex(), color: '#ffc98a', transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }))
    village.frustumCulled = false
    this.group.add(village)

    // --- grass in the near field. Without it the lawn is a flat plane with a hard seam against the ridge, which reads
    // as a table rather than a hilltop. Two silhouetted rows of blades, close and closer, stand in for the field you
    // are sitting in and hide the seam at the same time.
    // --- a band of haze sitting on the ridge line, so the field and the mountains meet in air instead of a cut.
    const hazeTex = (() => {
      const c = document.createElement('canvas')
      c.width = 4; c.height = 128
      const g = c.getContext('2d')!
      const lg = g.createLinearGradient(0, 128, 0, 0)
      lg.addColorStop(0, 'rgba(74,54,86,0.75)')
      lg.addColorStop(0.45, 'rgba(58,42,72,0.35)')
      lg.addColorStop(1, 'rgba(40,30,56,0)')
      g.fillStyle = lg; g.fillRect(0, 0, 4, 128)
      const tex = new THREE.CanvasTexture(c)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.userData.roomOwned = true
      return tex
    })()
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(260, 9), new THREE.MeshBasicMaterial({ map: hazeTex, transparent: true, depthWrite: false, fog: false }))
    haze.position.set(0, -0.6, -44)
    this.group.add(haze)

    // --- fireflies: a few dozen slow drifting motes over the grass.
    const n = this.reduced ? 0 : 150
    const fpos = new Float32Array(n * 3), fseed = new Float32Array(n)
    for (let i = 0; i < n; i++) { fpos[i * 3] = (Math.random() - 0.5) * 40; fpos[i * 3 + 1] = -1.5 + Math.random() * 3; fpos[i * 3 + 2] = -10 - Math.random() * 30; fseed[i] = Math.random() * 6.28 }
    const fgeo = new THREE.BufferGeometry()
    fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3))
    fgeo.setAttribute('aSeed', new THREE.BufferAttribute(fseed, 1))
    const fmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uMap: { value: radialTex() } },
      vertexShader: /* glsl */ `attribute float aSeed; varying float vA; uniform float uTime;
        void main(){ vec3 p = position; p.x += sin(uTime*0.3+aSeed)*0.8; p.y += sin(uTime*0.7+aSeed*2.0)*0.4; p.z += cos(uTime*0.2+aSeed)*0.6;
          vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(74.0/max(1.0,-mv.z), 1.6, 10.0);
          vA = 0.35+0.65*(0.5+0.5*sin(uTime*1.6+aSeed*3.0)); }`,
      fragmentShader: /* glsl */ `varying float vA; uniform sampler2D uMap;
        void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(0.95,0.9,0.55, t.a*vA*0.9); }`,
    })
    this.fireflies = new THREE.Points(fgeo, fmat)
    this.fireflies.frustumCulled = false
    this.group.add(this.fireflies)

    // --- the spark pool. One geometry, rewritten every frame from the Spark array.
    this.pos = new Float32Array(this.max * 3)
    this.col = new Float32Array(this.max * 3)
    this.siz = new Float32Array(this.max)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage))
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uMap: { value: radialTex() }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `attribute vec3 aColor; attribute float aSize; varying vec3 vC; varying float vS; uniform float uPx;
        void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
          gl_PointSize = clamp(aSize*uPx*(170.0/max(0.6,-mv.z)), 1.0, 64.0); vC = aColor; vS = aSize; }`,
      fragmentShader: /* glsl */ `varying vec3 vC; varying float vS; uniform sampler2D uMap;
        void main(){ vec4 t = texture2D(uMap, gl_PointCoord); float core = smoothstep(0.5,0.0,length(gl_PointCoord-0.5));
          gl_FragColor = vec4(vC, t.a) * (0.55+0.6*core); }`,
    })
    this.points = new THREE.Points(geo, mat)
    this.points.frustumCulled = false
    this.group.add(this.points)
    this.sparkMat = mat

    // --- The stroke itself. Sparks alone read as a dotted line: each dot is 1–2 px, and between two of them
    // the sky is empty, so a drawn star looked like a pencil sketch instead of light. The ribbon is a quad
    // strip rebuilt every frame from the last few seconds of the stroke, brightest in the middle and fading
    // at both ends, so the line holds a soft glow and then dissolves instead of blinking out.
    const maxVerts = RIBBON_SEGMENTS * 6
    this.ribbonPos = new Float32Array(maxVerts * 3)
    this.ribbonUv = new Float32Array(maxVerts * 2)
    this.ribbonA = new Float32Array(maxVerts)
    const rgeo = new THREE.BufferGeometry()
    rgeo.setAttribute('position', new THREE.BufferAttribute(this.ribbonPos, 3).setUsage(THREE.DynamicDrawUsage))
    rgeo.setAttribute('aUv', new THREE.BufferAttribute(this.ribbonUv, 2).setUsage(THREE.DynamicDrawUsage))
    rgeo.setAttribute('aA', new THREE.BufferAttribute(this.ribbonA, 1).setUsage(THREE.DynamicDrawUsage))
    rgeo.setDrawRange(0, 0)
    const rmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color('#ffdca6') }, uHue: { value: new THREE.Color('#ff9ad5') }, uHot: { value: 1 } },
      vertexShader: /* glsl */ `attribute vec2 aUv; attribute float aA; varying vec2 vUv; varying float vA;
        void main(){ vUv = aUv; vA = aA; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vA; uniform vec3 uColor; uniform vec3 uHue; uniform float uHot;
        void main(){
          float d = abs(vUv.y*2.0-1.0);
          // Three layers across the ribbon: a white-hot filament, a gold body, a wide violet halo.
          // The falloff is a power curve rather than a gaussian: a gaussian narrow enough to look like a
          // filament leaves nothing but a 1 px line, which is exactly the pencil sketch this replaces.
          float e = max(1.0 - d, 0.0);
          float core = pow(e, 12.0);
          float body = pow(e, 2.4);
          float halo = pow(e, 1.15);
          vec3 c = mix(uHue, uColor, clamp(body,0.0,1.0));
          c = mix(c, vec3(1.0,0.97,0.90), clamp(core*0.95*uHot,0.0,1.0));
          float a = (core*0.9 + body*0.55 + halo*0.38) * vA;
          gl_FragColor = vec4(c, a);
        }`,
    })
    this.ribbon = new THREE.Mesh(rgeo, rmat)
    this.ribbon.frustumCulled = false
    this.ribbon.renderOrder = 3
    this.group.add(this.ribbon)

    // The pen: a small hot star that sits under the fingertip while the stroke is being made.
    this.pen = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex(), color: '#ffe6b8', transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }))
    this.pen.renderOrder = 4
    this.pen.scale.setScalar(1.1)
    this.group.add(this.pen)

    // --- the catchable fireflies and the hand cursor: a few dozen points, rewritten by `setFlies`.
    const fgeo2 = new THREE.BufferGeometry()
    fgeo2.setAttribute('position', new THREE.BufferAttribute(this.flyPos, 3).setUsage(THREE.DynamicDrawUsage))
    fgeo2.setAttribute('aColor', new THREE.BufferAttribute(this.flyCol, 3).setUsage(THREE.DynamicDrawUsage))
    fgeo2.setAttribute('aSize', new THREE.BufferAttribute(this.flySiz, 1).setUsage(THREE.DynamicDrawUsage))
    fgeo2.setDrawRange(0, 0)
    this.flyPts = new THREE.Points(fgeo2, mat)
    this.flyPts.frustumCulled = false
    this.group.add(this.flyPts)

    // Lights for the lawn only; everything else is unlit.
    this.group.add(new THREE.HemisphereLight('#3a3a6a', '#0a0a14', 0.6))
    const moonLight = new THREE.DirectionalLight('#cfd6ff', 0.8)
    moonLight.position.set(30, 40, -50)
    this.group.add(moonLight)

    // A firework is also a lamp: a point light for the ground, and a soft additive bloom around the burst.
    this.flashLight = new THREE.PointLight('#ffd9a0', 0, 0, 2)
    this.flashLight.position.set(0, 6, -8)
    this.group.add(this.flashLight)
    this.bloom = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex(), color: '#ffd9a0', transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }))
    this.bloom.renderOrder = 5
    this.bloom.visible = false
    this.group.add(this.bloom)
    // The glow of a fist that is gathering light.
    this.core = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex(), color: '#ffe3a6', transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }))
    this.core.renderOrder = 5
    this.core.visible = false
    this.group.add(this.core)

    // The hill is a stage for the sky, not a lawn with a sky on top. The camera looks up enough that the
    // horizon sits about a quarter from the bottom, which leaves room for a firework to open without
    // leaving its top half outside the frame. The grass fringe (below) then closes the bottom edge.
    this.camera.position.set(0, 2.2, 7)
    this.camera.lookAt(0, 11.5, -40)
  }
  private ridgeMats: { mat: THREE.MeshBasicMaterial; base: THREE.Color }[] = []
  private flashLight!: THREE.PointLight
  private bloom!: THREE.Sprite
  private core!: THREE.Sprite
  private flashLevel = 0
  private flashColor = new THREE.Color('#ffd9a0')
  private coreUntil = 0
  /** While on, what is drawn lingers long enough to be seen as a shape (so a custom firework can be drawn first, then let go). */
  private guideOn = false
  /** What the last firework was, for the interface and for tests. */
  lastBurst: { pattern: PatternId; made: PatternId; size: number; sparks: number; at: number } | null = null
  burstCount = 0
  private fireflies!: THREE.Points
  private flyPts!: THREE.Points
  private flyPos = new Float32Array(48 * 3)
  private flyCol = new Float32Array(48 * 3)
  private flySiz = new Float32Array(48)
  private sparkMat!: THREE.ShaderMaterial
  private ribbon!: THREE.Mesh
  private ribbonPos!: Float32Array
  private ribbonUv!: Float32Array
  private ribbonA!: Float32Array
  private pen!: THREE.Sprite
  /** The strokes still glowing, newest last. Each point keeps the clock time it was laid down. */
  private strokes: { hue: number; pts: { p: THREE.Vector3; t: number; w: number }[] }[] = []
  private penUntil = 0

  resize(w: number, h: number, dpr: number) {
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.sparkMat.uniforms.uPx.value = Math.min(2, dpr) * Math.max(0.6, h / 800)
  }

  /** Pointer in -1..1 screen space; drawing a ribbon. */
  draw(nx: number, ny: number, strength = 1) {
    const now = performance.now()
    const p = this.screenToWorld(nx, ny, 9)
    // A stroke that resumes after a pause is a new stroke: the glow must not jump across the gap.
    const joining = this.trail !== null && now - this.lastTrail < 150
    if (!joining || !this.strokes.length) this.strokes.push({ hue: 34 + Math.random() * 14, pts: [] })
    const cur = this.strokes[this.strokes.length - 1]!
    if (this.trail && joining) {
      // Fill between the last point and this one so a fast stroke is a line, not a row of dots.
      const a = this.trail, n = this.guideOn ? 3 : 4
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / n
        const x = a.x + (p.x - a.x) * t, y = a.y + (p.y - a.y) * t, z = a.z + (p.z - a.z) * t
        this.pushPoint(cur, x, y, z)
        // The ribbon carries the light; the sparks are the embers coming off it.
        if (i % 2 === 0) this.spawn(x, y, z, (Math.random() - 0.5) * 0.2, 0.04 + Math.random() * 0.18, (Math.random() - 0.5) * 0.1, (this.guideOn ? 6 : 2.4) * (0.5 + Math.random() * 0.7), 34 + Math.random() * 26, 0.28 + Math.random() * 0.26, 0.55, 0.14, false, true)
        if (this.guideOn) this.sparks[this.sparks.length - 1]!.guide = true
        if (!this.guideOn && Math.random() < 0.3) this.spawn(x, y, z, (Math.random() - 0.5) * 1.1, -Math.random() * 0.7, (Math.random() - 0.5) * 0.5, 1.4 + Math.random() * 1.4, 30 + Math.random() * 24, 1.3 + Math.random(), 0.7, 0.9, false, false)
      }
    } else {
      this.pushPoint(cur, p.x, p.y, p.z)
      this.spawn(p.x, p.y, p.z, 0, 0, 0, this.guideOn ? 8 : 2.4, 36 + Math.random() * 20, 0.45 + Math.random() * 0.35, 0.4, 0.1, false, true)
      if (this.guideOn) this.sparks[this.sparks.length - 1]!.guide = true
    }
    this.trail = p
    this.lastTrail = now
    this.pen.position.copy(p)
    this.pen.visible = true
    this.pen.scale.setScalar(0.9 + 0.5 * Math.min(1, strength))
    // A hot head under the fingertip: it is what the eye follows.
    this.spawn(p.x, p.y, p.z, 0, 0, 0, 0.12, 44, 3.4, 0, 0, false, true)
    ;(this.pen.material as THREE.SpriteMaterial).opacity = 0.9
    this.penUntil = this.t + 0.12
  }

  /** One sample of the glowing line. Width follows speed, but stays fine enough for small letters. */
  private pushPoint(cur: { hue: number; pts: { p: THREE.Vector3; t: number; w: number }[] }, x: number, y: number, z: number) {
    const last = cur.pts[cur.pts.length - 1]
    if (last && Math.hypot(x - last.p.x, y - last.p.y, z - last.p.z) < 0.007) return
    const speed = last ? Math.hypot(x - last.p.x, y - last.p.y, z - last.p.z) / Math.max(0.008, (performance.now() - last.t) / 1000) : 0
    const w = Math.max(0.044, Math.min(0.13, 0.13 - speed * 0.0034))
    cur.pts.push({ p: new THREE.Vector3(x, y, z), t: performance.now(), w })
    // The tail is trimmed by age in update(); this cap only stops a scribble from growing without bound.
    while (cur.pts.length > RIBBON_SEGMENTS) cur.pts.shift()
  }

  /**
   * A firework at the pointer (or at a point of the sky), with an optional word to spell. `opts.pattern` picks the shape
   * (see gesture/patterns.ts), `opts.size` (0..1) how big it flies, `opts.strokes` the shape for the 'custom' pattern.
   */
  burst(nx = 0, ny = 0.3, word?: string, power = 1, opts: Pick<BurstOpts, 'pattern' | 'size' | 'strokes' | 'hue'> = {}) {
    const plan = planBurst({ ...opts, power, reduced: this.reduced })
    // Keep the whole firework on screen: its outline reaches about `plan.radius` metres, and the view at this depth is only so big.
    const half = 16 * Math.tan((this.camera.fov * Math.PI) / 360)
    const ry = (plan.radius * 1.1) / half, rx = ry / Math.max(0.4, this.camera.aspect)
    const p = this.screenToWorld(Math.max(-0.95 + rx, Math.min(0.95 - rx, nx)), Math.max(-0.2, Math.min(0.95 - ry, ny)), 16)
    // The shape that was drawn becomes the firework: its guide sparks leave at once.
    if (plan.made === 'custom') for (const s of this.sparks) if (s.guide) { s.life = Math.min(s.life, 0.25); s.guide = false }
    for (const b of plan.sparks) {
      const at = () => {
        if (this.sparks.length >= this.max) this.sparks.shift()
        this.sparks.push({ x: p.x + b.p[0], y: p.y + b.p[1], z: p.z + b.p[2], vx: b.v[0], vy: b.v[1], vz: b.v[2], life: b.life, max: b.life, hue: b.hue + (Math.random() - 0.5) * 18, size: b.size * (0.6 + Math.random() * 0.8), drag: b.drag, grav: b.grav, tw: Math.random() * 6.28, warm: Math.random(), trail: b.trail, still: b.still, ...(b.tr ? { tr: b.tr } : {}) })
      }
      if (b.delay > 0) this.later.push({ at: this.t + b.delay, fn: at })
      else at()
    }
    if (word) this.spell(word, p)
    this.lightUp(p, plan.flash.hue, plan.flash.strength)
    this.burstCount++
    this.lastBurst = { pattern: plan.pattern, made: plan.made, size: opts.size ?? 0.5, sparks: plan.sparks.length, at: this.t }
    this.onSpent?.(plan.sparks.length)
  }

  /** The sky and the ground brighten with a burst, then settle. */
  private lightUp(p: THREE.Vector3, hue: number, strength: number) {
    const k = this.reduced ? 0.35 : 1
    this.flashLevel = Math.min(1.5, this.flashLevel + strength * k)
    // What stays after the flash: a low, warm glow for a couple of seconds. It is small on purpose; the night must stay night.
    this.glow = Math.min(0.25, this.glow + strength * 0.16 * k)
    if (!this.reduced) this.kick = Math.min(1, this.kick + 0.3 * Math.min(1, strength))
    this.flashColor.setHSL(hue / 360, 0.8, 0.62).lerp(WHITE, 0.3)
    ;(this.dome.material as THREE.ShaderMaterial).uniforms.uFlashDir.value.copy(p).normalize()
    this.flashLight.position.copy(p)
    this.bloom.position.copy(p)
  }

  /** Strength of the current flash, 0..1.5 (tests and the interface). */
  get flash() { return this.flashLevel }

  /** Keep what is drawn long enough to see it as a shape. */
  setGuide(on: boolean) { this.guideOn = on }

  /**
   * The fireflies to catch, and the cursor (a hand or a pointer) if there is one. Sky coordinates, -1..1.
   * `held` glows brighter; the cursor is a small pale light that tightens when closed.
   */
  setFlies(list: readonly { x: number; y: number; kind: 'fly' | 'held' | 'cursor'; seed?: number; closed?: boolean }[]) {
    const n = Math.min(list.length, 48)
    for (let i = 0; i < n; i++) {
      const f = list[i]!
      const p = this.screenToWorld(f.x, f.y, 11)
      this.flyPos[i * 3] = p.x; this.flyPos[i * 3 + 1] = p.y; this.flyPos[i * 3 + 2] = p.z
      const tw = 0.7 + 0.3 * Math.sin(this.t * 3.1 + (f.seed ?? 0) * 5)
      let r = 1, g = 0.9, b = 0.42, size = 1.7 * tw
      if (f.kind === 'held') { r = 1; g = 0.97; b = 0.6; size = 3.2 }
      else if (f.kind === 'cursor') { r = 0.8; g = 0.86; b = 1; size = f.closed ? 0.7 : 1.25 }
      this.flyCol[i * 3] = r; this.flyCol[i * 3 + 1] = g; this.flyCol[i * 3 + 2] = b
      this.flySiz[i] = size
    }
    const geo = this.flyPts.geometry
    geo.attributes.position.needsUpdate = true
    geo.attributes.aColor.needsUpdate = true
    geo.attributes.aSize.needsUpdate = true
    geo.setDrawRange(0, n)
  }

  /** A small shower of warm light where something was kept. */
  sparkle(nx: number, ny: number) {
    const p = this.screenToWorld(nx, ny, 11)
    const n = this.reduced ? 6 : 18
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 1.6
      this.spawn(p.x, p.y, p.z, Math.cos(th) * r, Math.sin(th) * r + 0.6, (Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.7, 50 + Math.random() * 14, 0.7, 0.5, 0.35)
    }
  }

  /** The hand left the sky (or changed what it is doing): the next stroke starts fresh instead of joining the last one. */
  lift() {
    this.trail = null
    this.pen.visible = false
  }

  /** A closed fist collecting light: it swirls in and speeds up, a ring orbits and grows, the core whitens. `level` is 0..1. */
  gather(nx: number, ny: number, level: number) {
    const p = this.screenToWorld(nx, ny, 9)
    if (this.t - this.lastGather > 0.4) this.charged = false
    this.lastGather = this.t
    this.chargeLevel = level
    const w = swirlFor(level, this.reduced)
    const att = { x: p.x, y: p.y, z: p.z, k: w.pull }
    for (let i = 0; i < w.inflow; i++) {
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.5) * Math.PI
      const dx = Math.cos(a) * Math.cos(b), dy = Math.sin(b), dz = Math.sin(a) * Math.cos(b)
      // Start sideways, not straight in, and let the pull do the rest: the light spirals and gains speed as it arrives.
      this.spawn(p.x + dx * w.inflowRadius, p.y + dy * w.inflowRadius, p.z + dz * w.inflowRadius, -Math.sin(a) * w.spin, dy * 0.4, Math.cos(a) * w.spin, 0.5, 36 + w.eased * 22, 0.7 + w.eased * 0.7, 0.35, 0, false, true)
      this.sparks[this.sparks.length - 1]!.att = att
    }
    // A ring of light that orbits the fist and widens with the hold.
    for (let j = 0; j < w.ringCount; j++) {
      const ang = (j / w.ringCount) * Math.PI * 2 + this.t * w.ringSpeed
      const R = w.ringRadius
      this.spawn(p.x + Math.cos(ang) * R, p.y + Math.sin(ang) * R, p.z, -Math.sin(ang) * R * w.ringSpeed, Math.cos(ang) * R * w.ringSpeed, 0, 0.1, 44 + w.eased * 8, 0.65 + w.eased * 0.5, 0, 0, false, true)
    }
    // The core: larger and whiter the longer you hold, with a halo that breathes.
    this.spawn(p.x, p.y, p.z, 0, 0, 0, 0.14, 44, 2.4 + w.eased * 5.5, 0, 0, false, true)
    this.core.position.copy(p)
    const breathe = this.reduced ? 1 : 0.9 + 0.1 * Math.sin(this.t * 14)
    this.core.scale.setScalar((1.6 + w.eased * 4.6) * breathe)
    const cm = this.core.material as THREE.SpriteMaterial
    cm.opacity = (0.2 + w.eased * 0.55) * (this.reduced ? 0.6 : 1)
    cm.color.set('#ffe3a6').lerp(WHITE, w.whiten * 0.8)
    this.core.visible = true
    this.coreUntil = this.t + 0.16
    // Full charge: one clear pop, once per hold (the sound is played by StarMagic at the same level).
    if (level >= 0.98 && !this.charged) {
      this.charged = true
      this.ringPop(p, 28, 3.2, 48)
      if (!this.reduced) this.kick = Math.min(1, this.kick + 0.5)
    }
  }

  /** A ring of sparks going outward from a point: the "now" of a release or a full charge. */
  private ringPop(p: THREE.Vector3, n: number, speed: number, hue: number) {
    const count = this.reduced ? Math.ceil(n / 3) : n
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.2, v = speed * (0.75 + Math.random() * 0.5)
      this.spawn(p.x, p.y, p.z, Math.cos(a) * v, Math.sin(a) * v, (Math.random() - 0.5) * 0.4, 0.38 + Math.random() * 0.2, hue + Math.random() * 10, 1.2, 1.2, 0, false, true)
    }
  }

  /** A rocket from the fist to where it was thrown, easing out as it climbs, then a firework (pattern and size as given) as bright as the charge. */
  launch(nx: number, ny: number, tx: number, ty: number, power: number, opts: Pick<BurstOpts, 'pattern' | 'size' | 'strokes' | 'hue'> = {}) {
    const from = this.screenToWorld(nx, ny, 9), to = this.screenToWorld(tx, ty, 16)
    // The burst sound is scheduled 560 ms after the release (see StarMagic.launch); keep the flight at 0.55 s.
    const dur = this.reduced ? 0.25 : 0.55
    const drag = this.reduced ? 0 : 0.35
    const v0 = rocketSpeedFor(1, dur, drag)
    this.spawn(from.x, from.y, from.z, (to.x - from.x) * v0, (to.y - from.y) * v0, (to.z - from.z) * v0, dur, 44, 2.8, drag, 0, true, true)
    this.sparks[this.sparks.length - 1]!.tr = this.reduced ? 20 : 120
    this.later.push({ at: this.t + dur, fn: () => this.burst(tx, ty, undefined, power, opts) })
    this.chargeLevel = 0
    // The release: a pop at the hand, so opening it is felt before the rocket is seen.
    this.ringPop(from, 22, 2.6 + power * 1.6, 44)
    this.core.position.copy(from)
    this.core.scale.setScalar(5.5)
    ;(this.core.material as THREE.SpriteMaterial).opacity = this.reduced ? 0.35 : 0.8
    this.core.visible = true
    this.coreUntil = this.t + 0.12
    if (!this.reduced) this.kick = Math.min(1, this.kick + 0.35)
  }

  /** Two hands holding a ball of stars. `radius` is in sky units (0..1). */
  orb(nx: number, ny: number, radius: number) {
    const c = this.screenToWorld(nx, ny, 12)
    const R = radius * 6
    const n = this.reduced ? 6 : 16
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u)
      const x = Math.cos(th) * s, y = u, z = Math.sin(th) * s
      // Sit on the shell and turn slowly around it, so the ball reads as a ball and not as noise.
      this.spawn(c.x + x * R, c.y + y * R, c.z + z * R, -z * 0.8, 0, x * 0.8, 0.5, 200 + Math.random() * 70, 0.9, 0.2, 0, false, true)
    }
    this.spawn(c.x, c.y, c.z, 0, 0, 0, 0.16, 48, 1.5 + radius * 5, 0, 0, false, true)
  }

  /** A heart of light between the hands. It draws itself around its outline in under a second. */
  heart(nx: number, ny: number) {
    const c = this.screenToWorld(nx, ny, 14)
    const k = 0.2
    const steps = this.reduced ? 70 : 170
    const outline = heartOutline(steps), when = heartSchedule(steps, this.reduced)
    this.spawn(c.x, c.y + 0.4, c.z, 0, 0, 0, 0.5, 350, 3.2, 0, 0, false, true)
    for (let i = 0; i < steps; i++) {
      const o = outline[i]!, hx = c.x + o.x * k, hy = c.y + o.y * k
      this.later.push({ at: this.t + when[i]!, fn: () => this.spawn(hx, hy, c.z, (Math.random() - 0.5) * 0.1, 0.05, 0, 4.2 + Math.random() * 0.8, 340 + Math.random() * 14, 1.25, 0.02, 0, false, true) })
    }
    const tail = this.reduced ? 0.2 : 0.8
    for (let i = 0; i < (this.reduced ? 20 : 60); i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random())
      const x = 14 * r * Math.sin(a) * 0.8, y = 11 * r * Math.cos(a) * 0.9 + 1
      this.later.push({ at: this.t + tail * 0.6 + Math.random() * tail * 0.4, fn: () => this.spawn(c.x + x * k, c.y + y * k, c.z, 0, 0, 0, 3 + Math.random(), 350, 0.7, 0.02, 0, false, true) })
    }
    // Once the heart is closed, it lights up in its own colour rather than a random one.
    this.later.push({ at: this.t + tail * 0.95, fn: () => this.burst(nx, ny + 0.02, undefined, 0.6, { pattern: 'heart', size: 0.5 }) })
  }

  private spell(word: string, centre: THREE.Vector3) {
    const c = document.createElement('canvas')
    c.width = 320; c.height = 80
    const g = c.getContext('2d')!
    g.font = 'bold 54px "Times New Roman", Georgia, serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(word, 160, 40, 300)
    const d = g.getImageData(0, 0, 320, 80).data
    const scale = 14 / 320
    for (let y = 0; y < 80; y += 2) for (let x = 0; x < 320; x += 2)
      if (d[(y * 320 + x) * 4 + 3] > 100)
        this.spawn(centre.x + (x - 160) * scale, centre.y + (40 - y) * scale + 2, centre.z, (Math.random() - 0.5) * 0.15, 0.12, 0, 4.6 + Math.random() * 0.8, 46, 1.0, 0.02, 0, false, true)
  }

  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, hue: number, size: number, drag = 0.6, grav = 0.9, trail = false, still = false) {
    if (this.sparks.length >= this.max) this.sparks.shift()
    // Every spark carries a little warmth (how white its core burns) and a twinkle phase, so a
    // burst reads as many small lights rather than one flat disc.
    this.sparks.push({ x, y, z, vx, vy, vz, life, max: life, hue: hue + (Math.random() - 0.5) * 18, size: size * (0.6 + Math.random() * 0.8), drag, grav, tw: Math.random() * 6.28, warm: Math.random(), trail, still })
  }

  private screenToWorld(nx: number, ny: number, dist: number) {
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(this.camera)
    v.sub(this.camera.position).normalize()
    return this.camera.position.clone().addScaledVector(v, dist)
  }

  update(dt: number) {
    this.t += dt
    if (this.later.length) {
      const due = this.later.filter((x) => x.at <= this.t)
      if (due.length) { this.later = this.later.filter((x) => x.at > this.t); for (const x of due) x.fn() }
    }
    ;(this.dome.material as THREE.ShaderMaterial).uniforms.uTime.value = this.t
    ;(this.fireflies.material as THREE.ShaderMaterial).uniforms.uTime.value = this.t
    this.updateLight(dt)
    if (this.kick > 0.002) {
      this.kick *= Math.exp(-dt * 7)
      this.camera.fov = this.baseFov - this.kick * 0.9
      this.camera.updateProjectionMatrix()
    } else if (this.camera.fov !== this.baseFov) { this.kick = 0; this.camera.fov = this.baseFov; this.camera.updateProjectionMatrix() }
    // Slow parallax so the sky is never a still image: the camera breathes with a 20 s period.
    if (!this.reduced) { this.camera.position.x = Math.sin(this.t * 0.31) * 0.5; this.camera.position.y = 1.6 + Math.sin(this.t * 0.23) * 0.12 }
    let i = 0
    const s = this.sparks
    for (let k = 0; k < s.length; k++) {
      const p = s[k]
      p.life -= dt
      if (p.life <= 0) { s.splice(k, 1); k--; continue }
      if (p.att) { const k = p.att.k * dt; p.vx += (p.att.x - p.x) * k; p.vy += (p.att.y - p.y) * k; p.vz += (p.att.z - p.z) * k }
      const damp = Math.exp(-dt * p.drag * 6)
      p.vx *= damp; p.vz *= damp; p.vy = p.vy * damp - p.grav * dt
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      if (p.trail && Math.random() < dt * (p.tr ?? 40)) this.trailQ.push(p.x, p.y, p.z, p.hue)
      const a = Math.min(1, p.life / p.max * 1.6)
      const twk = p.still ? 1 : 0.75 + 0.25 * Math.sin(this.t * 9 + p.tw)
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z
      // Hot core to coloured rim: white when it is fresh and warm, its own hue as it cools.
      const cool = p.still ? 0.6 : Math.min(1, (1 - p.life / p.max) * 3.2)
      const c = this.tmpC.setHSL(p.hue / 360, 0.9 * cool, 0.6 + 0.32 * p.warm * (1 - cool))
      if (p.still) c.lerp(WHITE, 0.45)
      this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b
      this.siz[i] = p.size * (0.5 + 0.5 * a) * twk
      i++
    }
    if (this.trailQ.length && s.length < this.max) {
      const q = this.trailQ
      for (let k = 0; k + 3 < q.length && s.length < this.max; k += 4) this.spawn(q[k], q[k + 1], q[k + 2], 0, 0, 0, 0.42, q[k + 3], 0.62, 0.1, 0.06)
    }
    this.trailQ.length = 0
    this.updateRibbon()
    const geo = this.points.geometry
    geo.attributes.position.needsUpdate = true
    geo.attributes.aColor.needsUpdate = true
    geo.attributes.aSize.needsUpdate = true
    geo.setDrawRange(0, i)
  }

  private updateRibbon() {
    const now = performance.now()
    const life = this.guideOn ? GUIDE_LIFE_MS : TRAIL_LIFE_MS
    const pos = this.ribbonPos, uv = this.ribbonUv, al = this.ribbonA
    let v = 0
    const cap = RIBBON_SEGMENTS * 6
    const dir = new THREE.Vector3(), toCam = new THREE.Vector3(), side = new THREE.Vector3()
    const pa = new THREE.Vector3(), pb = new THREE.Vector3()
    let newest = 0
    for (const st of this.strokes) {
      let shed = 0
      while (st.pts.length && now - st.pts[0]!.t > life) {
        const o = st.pts.shift()!
        // The tail does not just vanish: each point that expires lets go of a spark that drifts up and out.
        if (!this.reduced && shed++ < 4 && this.sparks.length < this.max - 300) {
          this.spawn(o.p.x, o.p.y, o.p.z, (Math.random() - 0.5) * 0.4, 0.12 + Math.random() * 0.3, (Math.random() - 0.5) * 0.2, 0.7 + Math.random() * 0.8, 38 + Math.random() * 20, 0.4 + Math.random() * 0.4, 0.6, 0.05, false, true)
        }
      }
      const n = st.pts.length
      if (n < 2) continue
      newest = st.hue
      const fadeAt = (k: number) => {
        const head = Math.min(1, k / 3), tail = Math.min(1, (n - 1 - k) / 3)
        return head * head * (3 - 2 * head) * (tail * tail * (3 - 2 * tail))
      }
      for (let i = 0; i < n - 1 && v + 6 <= cap; i++) {
        const a = st.pts[i]!, b = st.pts[i + 1]!
        const fa = fadeAt(i), fb = fadeAt(i + 1)
        const ageA = Math.max(0, 1 - (now - a.t) / life), ageB = Math.max(0, 1 - (now - b.t) / life)
        const aa = Math.pow(ageA, 1.35) * fa, ab = Math.pow(ageB, 1.35) * fb
        if (aa < 0.01 && ab < 0.01) continue
        pa.copy(a.p); pb.copy(b.p)
        dir.subVectors(pb, pa)
        if (dir.lengthSq() < 1e-8) continue
        toCam.subVectors(this.camera.position, pa)
        side.crossVectors(dir, toCam).normalize()
        const wa = a.w * (0.25 + 0.75 * fa), wb = b.w * (0.25 + 0.75 * fb)
        // six vertices, two triangles: A-, A+, B+, then A-, B+, B-
        const quad = [
          [pa, -1, wa, aa], [pa, 1, wa, aa], [pb, 1, wb, ab],
          [pa, -1, wa, aa], [pb, 1, wb, ab], [pb, -1, wb, ab],
        ] as const
        for (const [p, s2, w, alpha] of quad) {
          pos[v * 3] = p.x + side.x * s2 * w
          pos[v * 3 + 1] = p.y + side.y * s2 * w
          pos[v * 3 + 2] = p.z + side.z * s2 * w
          uv[v * 2] = 0
          uv[v * 2 + 1] = s2 > 0 ? 1 : 0
          al[v] = alpha
          v++
        }
      }
    }
    const m = this.ribbon.material as THREE.ShaderMaterial
    m.uniforms.uHue.value.setHSL(newest / 360, 0.62, 0.7)
    const geo = this.ribbon.geometry
    geo.attributes.position.needsUpdate = true
    geo.attributes.aUv.needsUpdate = true
    geo.attributes.aA.needsUpdate = true
    geo.setDrawRange(0, v)
    if (this.pen.visible && this.t > this.penUntil) {
      const mat = this.pen.material as THREE.SpriteMaterial
      mat.opacity = Math.max(0, mat.opacity - 0.12)
      if (mat.opacity <= 0.01) this.pen.visible = false
    }
  }

  private updateLight(dt: number) {
    this.flashLevel *= Math.exp(-dt * (this.reduced ? 1.5 : 2.4))
    if (this.flashLevel < 0.004) this.flashLevel = 0
    this.glow *= Math.exp(-dt * 0.5)
    if (this.glow < 0.004) this.glow = 0
    const f = this.flashLevel
    const g = this.glow
    const u = (this.dome.material as THREE.ShaderMaterial).uniforms
    u.uFlash.value = f + g
    u.uFlashCol.value.copy(this.flashColor)
    this.flashLight.color.copy(this.flashColor)
    this.flashLight.intensity = f * 380 + g * 140
    for (const r of this.ridgeMats) r.mat.color.copy(r.base).lerp(this.flashColor, Math.min(0.16, (f + g * 0.8) * 0.11))
    this.bloom.visible = f > 0.02
    if (this.bloom.visible) {
      this.bloom.scale.setScalar(7 + 15 * (1.5 - Math.min(1.5, f)) * (this.reduced ? 0.3 : 1) + 6 * f)
      const m = this.bloom.material as THREE.SpriteMaterial
      m.color.copy(this.flashColor)
      m.opacity = Math.min(0.44, f * 0.3) * (this.reduced ? 0.5 : 1)
    }
    if (this.core.visible && this.t > this.coreUntil) this.core.visible = false
  }

  clear() { this.sparks = []; this.later = []; this.trail = null; this.strokes = [] }
  private chargeLevel = 0
  set charging(v: number) { this.chargeLevel = v }
  get charge() { return this.chargeLevel }
}

// One texture per NightSky, so disposing the scene on close never leaves a shared texture marked dirty.
function radialTex() {
  const s = 64
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.35, 'rgba(255,255,255,.55)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad; g.fillRect(0, 0, s, s)
  const t = new THREE.CanvasTexture(c)
  t.userData.roomOwned = true
  return t
}
