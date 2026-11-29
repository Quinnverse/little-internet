import * as THREE from 'three'
import { fitScale, loadPerson, skinnedBounds, type PersonId } from './people.ts'

/**
 * The little stage in front of the hall mirror: one person facing you, a warm lamp, a frame behind them. It only exists while
 * the mirror is open (it is loaded on demand), draws on a single canvas and is disposed when the mirror closes.
 *
 * The people are the shared ones from people.ts, so opening the mirror after you have been outside costs nothing extra.
 */
export class MirrorStage {
  readonly renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30)
  private holder = new THREE.Group()
  private mixer: THREE.AnimationMixer | null = null
  private raf = 0
  private last = performance.now()
  private disposed = false
  private serial = 0
  private spin = 0
  private ro: ResizeObserver
  private host: HTMLElement

  constructor(host: HTMLElement) {
    this.host = host
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    // Pointer events go to the frame around it (dragging turns the person); the arrows sit above.
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none'
    host.appendChild(this.renderer.domElement)

    this.scene.add(new THREE.HemisphereLight('#b8b0d8', '#3a2a22', 0.9))
    const key = new THREE.DirectionalLight('#ffd9a8', 2.2)
    key.position.set(2.2, 3.4, 3.2)
    key.castShadow = true
    this.scene.add(key)
    const rim = new THREE.PointLight('#9ab4ff', 3, 6)
    rim.position.set(-2, 1.8, -1.2)
    this.scene.add(rim)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), new THREE.MeshStandardMaterial({ color: '#4a3c4a', roughness: 1 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    this.scene.add(floor)
    this.scene.add(this.holder)
    this.camera.position.set(0, 1.0, 3.6)
    this.camera.lookAt(0, 0.62, 0)

    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(host)
    this.resize()
    this.raf = requestAnimationFrame(this.frame)
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    // A tall phone view is narrow: pull the camera back so the whole person fits.
    this.camera.position.z = w / h < 0.8 ? 4.6 : 3.6
    this.camera.updateProjectionMatrix()
  }

  /** Show this person, facing the viewer, standing quietly. Replaces whoever was there. */
  async show(id: PersonId, greet = false): Promise<void> {
    const mine = ++this.serial
    const { scene, clips } = await loadPerson(id)
    if (this.disposed || mine !== this.serial) return
    this.holder.clear()
    this.mixer?.stopAllAction()
    this.mixer = new THREE.AnimationMixer(scene)
    const idle = clips.get('idle')
    if (idle) { this.mixer.clipAction(idle).play(); this.mixer.update(0) }
    scene.scale.setScalar(fitScale(scene, 1.25))
    scene.updateMatrixWorld(true)
    const b = skinnedBounds(scene)
    if (b) scene.position.y -= b.min.y
    scene.rotation.y = 0 // the models face +z, toward the camera
    this.holder.add(scene)
    this.spin = 0
    if (greet) this.wave(clips)
  }

  /** A short cheer, then back to standing. */
  private wave(clips: Map<string, THREE.AnimationClip>) {
    const m = this.mixer
    const cheer = clips.get('cheer'), idle = clips.get('idle')
    if (!m || !cheer || !idle) return
    const a = m.clipAction(cheer).reset()
    a.setLoop(THREE.LoopOnce, 1)
    a.clampWhenFinished = true
    m.clipAction(idle).fadeOut(0.15)
    a.fadeIn(0.15).play()
    window.setTimeout(() => {
      if (this.disposed || this.mixer !== m) return
      a.fadeOut(0.25)
      m.clipAction(idle).reset().fadeIn(0.25).play()
    }, Math.min(1500, cheer.duration * 1000))
  }

  /** Turn the person a little to the side, by dragging. Resets when someone else is shown. */
  turn(dx: number) {
    this.spin = Math.max(-1.2, Math.min(1.2, this.spin + dx * 0.01))
  }

  private frame = (now: number) => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.mixer?.update(dt)
    this.holder.rotation.y += (this.spin - this.holder.rotation.y) * Math.min(1, dt * 8)
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    this.mixer?.stopAllAction()
    // People's geometry and textures are shared with the rest of the game, so only this stage's own things are freed.
    this.holder.clear()
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh && (m.geometry as THREE.BufferGeometry).type === 'CircleGeometry') {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    })
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
