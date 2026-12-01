import * as THREE from 'three'
import { Avatar } from './avatar.ts'
import type { PersonId } from './people.ts'

/**
 * The little stage in front of the hall mirror: one person facing you, a warm lamp, a frame behind them. It only exists while
 * the mirror is open (it is loaded on demand), draws on a single canvas and is disposed when the mirror closes.
 *
 * The person is the same doll the home draws (room3d/avatar.ts), so what you pick at the mirror is exactly what walks
 * around the room — same face, same hair, same clothes — and not a different cast of characters.
 */
export class MirrorStage {
  readonly renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30)
  private holder = new THREE.Group()
  private who: Avatar | null = null
  private raf = 0
  private last = performance.now()
  private t = 0
  private disposed = false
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

    this.scene.add(new THREE.HemisphereLight('#b8b0d8', '#3a2a22', 1.1))
    const key = new THREE.DirectionalLight('#ffd9a8', 2.4)
    key.position.set(2.2, 3.4, 3.2)
    key.castShadow = true
    // The stage is 1.25 units tall but the default shadow camera spans ten: at 512px that is a 2 cm
    // texel, and the pinafore came out looking like wood grain. A tight camera at 1024 and a normal
    // bias remove the acne instead of blurring the whole figure.
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.left = -1.4
    key.shadow.camera.right = 1.4
    key.shadow.camera.top = 2.2
    key.shadow.camera.bottom = -0.6
    key.shadow.camera.near = 0.5
    key.shadow.camera.far = 9
    key.shadow.bias = -0.0008
    key.shadow.normalBias = 0.02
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
    if (this.disposed) return
    if (!this.who) {
      this.who = new Avatar(false, 'warm', 1.25)
      this.who.face(0) // the doll faces +z, toward the camera
      this.holder.add(this.who.group)
    }
    this.who.setPerson(id)
    this.who.place(0, 0)
    this.who.face(0)
    if (greet) this.who.wave()
    this.spin = 0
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
    this.t += dt
    // The viewer stands where the camera is: the doll looks back at them.
    if (this.who) {
      this.who.gazeAt = this.camera.position
      this.who.update(dt, this.t)
    }
    this.holder.rotation.y += (this.spin - this.holder.rotation.y) * Math.min(1, dt * 8)
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    this.who?.dispose()
    this.who = null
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
