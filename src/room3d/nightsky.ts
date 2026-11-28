import * as THREE from 'three'

/**
 * The sky outside the window, as a place rather than a picture. A dome whose shader draws the
 * gradient, the stars and a slow band of milky light; three ridgelines; a dark lawn; fireflies. And
 * the two things you do there: draw with a fingertip (a ribbon of sparks that follows a pointer) and
 * let go of a firework. Everything is a point cloud, so a thousand sparks cost one draw call.
 */

type Spark = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; hue: number; size: number; drag: number; grav: number; tw: number; warm: number; trail: boolean; still: boolean }

const WHITE = new THREE.Color('#fff6e0')

export class NightSky {
  readonly group = new THREE.Group()
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.05, 220)
  private sparks: Spark[] = []
  private trailQ: number[] = []
  private points: THREE.Points
  private pos: Float32Array
  private col: Float32Array
  private siz: Float32Array
  private max = 1600
  private dome: THREE.Mesh
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  private t = 0
  private trail: THREE.Vector3 | null = null
  private lastTrail = 0
  onSpent: ((n: number) => void) | null = null
  private later: { at: number; fn: () => void }[] = []

  constructor() {
    // --- sky dome: a gradient, a horizon glow, stars and a soft galactic band, all in one shader.
    const domeGeo = new THREE.SphereGeometry(120, 48, 32)
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uHue: { value: new THREE.Color('#5a3f6e') } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vDir; uniform float uTime; uniform vec3 uHue;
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
          gl_FragColor = vec4(col,1.0);
        }`,
    })
    this.dome = new THREE.Mesh(domeGeo, domeMat)
    this.group.add(this.dome)

    // --- the moon, a soft disc with a halo sprite behind it.
    const moon = new THREE.Mesh(new THREE.SphereGeometry(2.6, 32, 24), new THREE.MeshBasicMaterial({ color: '#fff4d8', fog: false }))
    moon.position.set(-34, 46, -72)
    this.group.add(moon)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex(), color: '#ffe9b8', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }))
    halo.position.copy(moon.position); halo.scale.setScalar(30)
    this.group.add(halo)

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
      const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: col, fog: false }))
      m.position.set(0, -2, z)
      this.group.add(m)
    }
    ridge(-95, 16, '#1a1d3d', 1.3)
    ridge(-70, 11, '#131635', 3.7)
    ridge(-45, 6.5, '#0d1029', 6.1)

    // --- lawn: a disc with a faint sheen so it is not a flat black.
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(120, 64), new THREE.MeshStandardMaterial({ color: '#1b2a24', roughness: 1 }))
    lawn.rotation.x = -Math.PI / 2; lawn.position.y = -2.2
    this.group.add(lawn)

    // --- fireflies: a few dozen slow drifting motes over the grass.
    const n = this.reduced ? 0 : 90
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
          vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = 26.0/(-mv.z);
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

    this.camera.position.set(0, 1.6, 6)
    this.camera.lookAt(0, 4, -40)
  }
  private fireflies!: THREE.Points
  private flyPts!: THREE.Points
  private flyPos = new Float32Array(48 * 3)
  private flyCol = new Float32Array(48 * 3)
  private flySiz = new Float32Array(48)
  private sparkMat!: THREE.ShaderMaterial

  resize(w: number, h: number, dpr: number) {
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.sparkMat.uniforms.uPx.value = Math.min(2, dpr) * Math.max(0.6, h / 800)
  }

  /** Pointer in -1..1 screen space; drawing a ribbon. */
  draw(nx: number, ny: number, strength = 1) {
    const now = performance.now()
    const p = this.screenToWorld(nx, ny, 9)
    if (this.trail && now - this.lastTrail < 120) {
      // Fill between the last point and this one so a fast stroke is a line, not a row of dots.
      const a = this.trail, n = 12
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / n
        const x = a.x + (p.x - a.x) * t, y = a.y + (p.y - a.y) * t, z = a.z + (p.z - a.z) * t
        this.spawn(x, y, z, 0, 0, 0, 2.4, 40, 0.75, 0.2, 0, false, true)
        if (Math.random() < 0.5) this.spawn(x, y, z, (Math.random() - 0.5) * 0.6, Math.random() * 0.5, (Math.random() - 0.5) * 0.3, 1.2 + Math.random(), 30 + Math.random() * 20, 0.6, 0.8, 0.3)
      }
    } else this.spawn(p.x, p.y, p.z, 0, 0, 0, 2.4, 40, 0.8, 0.2, 0, false, true)
    this.trail = p
    this.lastTrail = now
    void strength
  }

  /** A firework at the pointer (or at a point of the sky), with an optional word to spell. */
  burst(nx = 0, ny = 0.3, word?: string, power = 1) {
    const p = this.screenToWorld(nx, ny, 16)
    const hue = Math.random() < 0.5 ? 20 + Math.random() * 30 : 190 + Math.random() * 70
    const shell = (count: number, speed: number, life: number, h: number, size: number, grav: number) => {
      for (let i = 0; i < count; i++) {
        // A sphere shell gives the round shape; a little jitter keeps it from looking mathematical.
        const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = speed * (0.82 + Math.random() * 0.3)
        const s = Math.sqrt(1 - u * u)
        this.spawn(p.x, p.y, p.z, Math.cos(th) * s * r, u * r, Math.sin(th) * s * r, life * (0.8 + Math.random() * 0.4), h, size, 0.45, grav)
      }
    }
    // power 0..1: a small gathered spark is a small firework, a fully charged fist is the whole sky.
    const k = (this.reduced ? 0.35 : 1) * (0.35 + 0.65 * Math.min(1, Math.max(0, power)))
    const v = 0.72 + 0.28 * Math.min(1, Math.max(0, power))
    shell(Math.round(150 * k), 9.5 * v, 1.5, 46, 1.5, 1.4)        // the white-gold flash that opens it
    shell(Math.round(130 * k), 6.5 * v, 2.6, hue, 1.2, 1.0)       // the coloured body
    shell(Math.round(60 * k), 4.2 * v, 3.6, hue + 40, 0.9, 0.5)   // slow drifting embers that hang
    for (let i = 0; i < Math.round(14 * k); i++) {            // a few heavy ones that fall and leave trails
      const th = Math.random() * Math.PI * 2, r = 3 + Math.random() * 3
      this.spawn(p.x, p.y, p.z, Math.cos(th) * r, 2 + Math.random() * 3, Math.sin(th) * r, 3.2, 36, 1.6, 0.25, 2.2, true)
    }
    if (word) this.spell(word, p)
    this.onSpent?.(Math.round(354 * k))
  }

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
  }

  /** A closed fist collecting light: sparks fall inward and a core grows. `level` is 0..1. */
  gather(nx: number, ny: number, level: number) {
    const p = this.screenToWorld(nx, ny, 9)
    this.chargeLevel = level
    const n = this.reduced ? 2 : 3 + Math.round(level * 7)
    const radius = 1.5 - level * 0.7
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.5) * Math.PI
      const dx = Math.cos(a) * Math.cos(b), dy = Math.sin(b), dz = Math.sin(a) * Math.cos(b)
      this.spawn(p.x + dx * radius, p.y + dy * radius, p.z + dz * radius, -dx * radius * 3, -dy * radius * 3, -dz * radius * 3, 0.34, 38 + level * 20, 0.8 + level * 0.6, 0, 0, false, true)
    }
    // The core: brighter and larger the longer you hold.
    this.spawn(p.x, p.y, p.z, 0, 0, 0, 0.14, 44, 2.2 + level * 5, 0, 0, false, true)
  }

  /** A rocket from the fist to where it was thrown, then a firework as big as the charge. */
  launch(nx: number, ny: number, tx: number, ty: number, power: number) {
    const from = this.screenToWorld(nx, ny, 9), to = this.screenToWorld(tx, ty, 16)
    const dur = this.reduced ? 0.25 : 0.55
    this.spawn(from.x, from.y, from.z, (to.x - from.x) / dur, (to.y - from.y) / dur, (to.z - from.z) / dur, dur, 44, 2.2, 0, 0, true, true)
    this.later.push({ at: this.t + dur, fn: () => this.burst(tx, ty, undefined, power) })
    this.chargeLevel = 0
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

  /** A heart of light between the hands. */
  heart(nx: number, ny: number) {
    const c = this.screenToWorld(nx, ny, 14)
    const k = 0.2
    const steps = this.reduced ? 70 : 170
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2
      const x = 16 * Math.sin(t) ** 3
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
      this.spawn(c.x + x * k, c.y + y * k, c.z, (Math.random() - 0.5) * 0.1, 0.05, 0, 4.2 + Math.random() * 0.8, 340 + Math.random() * 14, 1.25, 0.02, 0, false, true)
    }
    for (let i = 0; i < (this.reduced ? 20 : 60); i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random())
      const x = 14 * r * Math.sin(a) * 0.8, y = 11 * r * Math.cos(a) * 0.9 + 1
      this.spawn(c.x + x * k, c.y + y * k, c.z, 0, 0, 0, 3 + Math.random(), 350, 0.7, 0.02, 0, false, true)
    }
    this.burst(nx, ny + 0.02, undefined, 0.55)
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
    // Slow parallax so the sky is never a still image: the camera breathes with a 20 s period.
    if (!this.reduced) { this.camera.position.x = Math.sin(this.t * 0.31) * 0.5; this.camera.position.y = 1.6 + Math.sin(this.t * 0.23) * 0.12 }
    let i = 0
    const s = this.sparks
    for (let k = 0; k < s.length; k++) {
      const p = s[k]
      p.life -= dt
      if (p.life <= 0) { s.splice(k, 1); k--; continue }
      const damp = Math.exp(-dt * p.drag * 6)
      p.vx *= damp; p.vz *= damp; p.vy = p.vy * damp - p.grav * dt
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      if (p.trail && Math.random() < dt * 40) this.trailQ.push(p.x, p.y, p.z, p.hue)
      const a = Math.min(1, p.life / p.max * 1.6)
      const twk = p.still ? 1 : 0.75 + 0.25 * Math.sin(this.t * 9 + p.tw)
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z
      // Hot core to coloured rim: white when it is fresh and warm, its own hue as it cools.
      const cool = p.still ? 0.6 : Math.min(1, (1 - p.life / p.max) * 3.2)
      const c = new THREE.Color().setHSL(p.hue / 360, 0.9 * cool, 0.6 + 0.32 * p.warm * (1 - cool))
      if (p.still) c.lerp(WHITE, 0.45)
      this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b
      this.siz[i] = p.size * (0.5 + 0.5 * a) * twk
      i++
    }
    if (this.trailQ.length && s.length < this.max) {
      const q = this.trailQ
      for (let k = 0; k + 3 < q.length && s.length < this.max; k += 4) this.spawn(q[k], q[k + 1], q[k + 2], 0, 0, 0, 0.45, q[k + 3], 0.7, 0.1, 0.1)
    }
    this.trailQ.length = 0
    const geo = this.points.geometry
    geo.attributes.position.needsUpdate = true
    geo.attributes.aColor.needsUpdate = true
    geo.attributes.aSize.needsUpdate = true
    geo.setDrawRange(0, i)
  }

  clear() { this.sparks = []; this.later = []; this.trail = null }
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
