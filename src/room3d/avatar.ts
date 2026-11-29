import * as THREE from 'three'
import { ball, box, mat } from './materials.ts'
import { chooseMove, fitScale, isOnce, loadPerson, PERSON_HEIGHT, POSES, skinnedBounds, type Move, type PersonId, type Pose } from './people.ts'

/**
 * The owner's little avatar — a distinct character from the ghost pet (Boo).
 * It starts as a small figure drawn in code, so something is always there at once and offline. When the animated person
 * (room3d/people.ts) has loaded it takes that figure's place; if it never loads, nothing changes for the player.
 * It walks to a tapped floor cell, turns toward where it is going, swings its
 * legs while moving and settles when it arrives. The pet can follow it.
 */
const SKIN = '#f2d3b3'
const SHIRT = '#e08a5d'
const SHIRT_ALT = '#7fa8b8'
const HAIR = '#4a3428'
const PANTS = '#54617a'

export class Avatar {
  readonly group = new THREE.Group()
  private body = new THREE.Group()
  private legL: THREE.Mesh
  private legR: THREE.Mesh
  private armL: THREE.Group
  private armR: THREE.Group
  private shadow: THREE.Mesh
  private shirtMat: THREE.MeshStandardMaterial
  private target = new THREE.Vector3(3, 0, 3.2)
  private pos = new THREE.Vector3(3, 0, 3.2)
  private heading = Math.PI
  private walk = 0
  private still: boolean
  private arrived = 0
  private placeholder = new THREE.Group()
  private person: { root: THREE.Group; mixer: THREE.AnimationMixer; clips: Map<string, THREE.AnimationClip>; current: Move | null; sitFor: number } | null = null
  private variant: 'warm' | 'cool'
  /** Who this is, if chosen. Otherwise the two-colour look decides. */
  private chosen: PersonId | null = null
  private reduce: boolean
  private gone = false
  /** Walking speed in world units per second. The room is 6 units wide; the plaza is 44, so outdoors this is higher. */
  speed = 1.35
  /** What the body is doing when it is not walking. */
  pose: Pose = 'stand'

  private height: number
  /** Which load is the current one (see upgrade). */
  private loadId = 0
  /** How far the body is raised above the floor (sitting on something tall), and where it is going. */
  private lift = 0
  private liftTo = 0

  constructor(reduceMotion: boolean, variant: 'warm' | 'cool' = 'warm', height = PERSON_HEIGHT) {
    this.height = height
    this.still = reduceMotion
    this.reduce = reduceMotion
    this.variant = variant
    this.shirtMat = mat(variant === 'warm' ? SHIRT : SHIRT_ALT, { roughness: 0.75 })

    // Torso: a soft rounded box so it reads as a toy figure next to the low-poly furniture.
    const torso = box(0.42, 0.46, 0.3, this.shirtMat.color.getStyle(), 0.1)
    ;(torso.material as THREE.MeshStandardMaterial).dispose()
    torso.material = this.shirtMat
    torso.position.y = 0.62
    this.body.add(torso)

    // Head, hair cap, eyes and a tiny smile.
    const head = ball(0.2, SKIN)
    head.position.y = 1.02
    this.body.add(head)
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.205, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(HAIR))
    hair.position.y = 1.03
    hair.castShadow = true
    this.body.add(hair)
    const eyeM = mat('#2a2a35', { roughness: 0.3 })
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), eyeM)
      eye.scale.set(0.85, 1.25, 0.6)
      eye.position.set(s * 0.075, 1.03, 0.185)
      this.body.add(eye)
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 14, Math.PI), mat('#a85a4a'))
    smile.position.set(0, 0.985, 0.192)
    smile.rotation.z = Math.PI
    this.body.add(smile)

    // Arms pivot from the shoulder so they can swing opposite the legs.
    this.armL = new THREE.Group()
    this.armR = new THREE.Group()
    for (const [g, s] of [[this.armL, -1], [this.armR, 1]] as const) {
      const arm = box(0.1, 0.3, 0.1, this.shirtMat.color.getStyle(), 0.045)
      ;(arm.material as THREE.MeshStandardMaterial).dispose()
      arm.material = this.shirtMat
      arm.position.y = -0.14
      const hand = ball(0.06, SKIN)
      hand.position.y = -0.31
      g.add(arm, hand)
      g.position.set(s * 0.27, 0.78, 0)
      this.body.add(g)
    }

    // Legs swing from the hip.
    this.legL = box(0.13, 0.34, 0.14, PANTS, 0.05)
    this.legR = box(0.13, 0.34, 0.14, PANTS, 0.05)
    this.legL.position.set(-0.1, 0.19, 0)
    this.legR.position.set(0.1, 0.19, 0)
    const pivotL = new THREE.Group()
    const pivotR = new THREE.Group()
    pivotL.position.set(-0.1, 0.36, 0)
    pivotR.position.set(0.1, 0.36, 0)
    this.legL.position.set(0, -0.18, 0)
    this.legR.position.set(0, -0.18, 0)
    pivotL.add(this.legL)
    pivotR.add(this.legR)
    this.legL.userData.pivot = pivotL
    this.legR.userData.pivot = pivotR
    this.body.add(pivotL, pivotR)

    this.placeholder.add(this.body)
    this.group.add(this.placeholder)
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 20),
      new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.2, depthWrite: false }),
    )
    this.shadow.rotation.x = -Math.PI / 2
    this.shadow.position.y = 0.012
    this.group.add(this.shadow)
    this.group.userData.pick = 'avatar'
    this.group.position.copy(this.pos)
    this.group.rotation.y = this.heading
    void this.upgrade()
  }

  /** Be this person (the one picked at the mirror). Keeps where they stand; swaps the figure once the new one has loaded. */
  setPerson(id: PersonId) {
    if (this.chosen === id) return
    this.chosen = id
    if (this.person) {
      this.group.remove(this.person.root)
      this.person.mixer.stopAllAction()
      this.person = null
      this.placeholder.visible = true
    }
    void this.upgrade()
  }

  /** Which person this look maps to. Two looks for now; the rest of the cast is there for a character picker. */
  static personFor(variant: 'warm' | 'cool'): PersonId {
    return variant === 'warm' ? 'hooded' : 'mage'
  }

  /** Swap the figure drawn in code for the animated person, once it has loaded. Failure leaves the figure in place. */
  private async upgrade() {
    // Choosing a person and setting the look can both ask for a load before either has finished. Only the latest request
    // may put a figure in: an earlier one that finishes late would otherwise stay behind as a second, undriven person.
    const mine = ++this.loadId
    try {
      const { scene, clips } = await loadPerson(this.chosen ?? Avatar.personFor(this.variant))
      if (this.gone || mine !== this.loadId) return
      const mixer = new THREE.AnimationMixer(scene)
      // Pose it once so its size is measured standing up, not in the bind pose.
      const idle = clips.get('idle')
      if (idle) { mixer.clipAction(idle).play(); mixer.update(0) }
      scene.scale.setScalar(fitScale(scene, this.height))
      scene.rotation.y = 0
      // The model's origin is not at its feet. Lift or sink it so the soles rest on the ground.
      scene.updateMatrixWorld(true)
      const feet = skinnedBounds(scene)
      if (feet) scene.position.y -= feet.min.y
      if (this.person) {
        this.group.remove(this.person.root)
        this.person.mixer.stopAllAction()
      }
      this.group.add(scene)
      this.placeholder.visible = false
      this.person = { root: scene, mixer, clips, current: idle ? 'idle' : null, sitFor: 0 }
    } catch {
      /* offline or the files are missing: the figure drawn in code stays */
    }
  }

  get position(): THREE.Vector3 {
    return this.pos
  }

  get moving(): boolean {
    return this.pos.distanceTo(this.target) > 0.06
  }

  /** Walk to a floor position (world x/z within the 0..6 room). */
  goTo(x: number, z: number) {
    this.target.set(x, 0, z)
  }

  /** Instant placement (entry / reset). */
  place(x: number, z: number) {
    this.pos.set(x, 0, z)
    this.target.copy(this.pos)
    this.group.position.set(x, 0, z)
  }

  /** Turn to face a heading (radians, 0 = toward +z) without moving. */
  face(h: number) {
    this.heading = h
    this.group.rotation.y = h
  }

  get facing() {
    return this.heading
  }

  /** Turn toward a heading at the walking turn rate. True once there (at once when motion is reduced). */
  turnToward(h: number, dt: number): boolean {
    let d = Math.atan2(Math.sin(h - this.heading), Math.cos(h - this.heading))
    if (this.still || Math.abs(d) < 0.04) {
      this.face(this.heading + d)
      return true
    }
    // A fixed turn rate, so turning round on the spot takes about half a second whatever the frame rate.
    const step = Math.min(Math.abs(d), 7 * dt)
    this.face(this.heading + Math.sign(d) * step)
    return false
  }

  /** Raise the body above the floor, easing there. The shadow stays on the floor. */
  setLift(y: number) {
    this.liftTo = y
    if (this.still) this.lift = y
  }

  /** Whether a one-shot pose (picking up, using, getting up) has finished playing. True too if there is no animation to wait for. */
  poseDone(): boolean {
    const p = this.person
    if (!p || this.still) return true
    const def = POSES[this.pose]
    if (!def.once) return true
    return p.sitFor >= (p.clips.get(def.hold)?.duration ?? 0)
  }

  /** How long one of the people's animations plays, or undefined if they have not loaded yet. */
  clipLength(name: string): number | undefined {
    return this.person?.clips.get(name)?.duration
  }

  setVariant(variant: 'warm' | 'cool') {
    this.shirtMat.color.set(variant === 'warm' ? SHIRT : SHIRT_ALT)
    if (variant === this.variant) return
    this.variant = variant
    // Someone who picked a person at the mirror stays that person; the two colours only matter when nobody was picked.
    if (this.chosen) return
    // A different look is a different person: swap, keeping where they stand.
    if (this.person) {
      this.group.remove(this.person.root)
      this.person.mixer.stopAllAction()
      this.person = null
      this.placeholder.visible = true
    }
    void this.upgrade()
  }

  update(dt: number, t: number) {
    this.arrived = Math.max(0, this.arrived - dt)
    const to = this.target.clone().sub(this.pos)
    const dist = to.length()
    const moving = !this.still && dist > 0.06
    if (moving) {
      this.pos.addScaledVector(to.normalize(), Math.min(dist, this.speed * dt))
      const want = Math.atan2(to.x, to.z)
      let d = want - this.heading
      d = Math.atan2(Math.sin(d), Math.cos(d))
      this.heading += d * Math.min(1, dt * 9)
      this.walk += dt * 11
      this.arrived = 0.32
    } else {
      this.pos.copy(this.target)
      this.walk += dt * 1.2
    }
    this.group.position.x = this.pos.x
    this.group.position.z = this.pos.z
    this.group.rotation.y = this.heading
    this.lift += (this.liftTo - this.lift) * Math.min(1, dt * 7)
    if (Math.abs(this.liftTo - this.lift) < 0.002) this.lift = this.liftTo
    this.group.position.y = this.lift
    this.shadow.position.y = 0.012 - this.lift

    const swing = moving ? Math.sin(this.walk) * 0.6 : 0
    const pivotL = this.legL.userData.pivot as THREE.Group
    const pivotR = this.legR.userData.pivot as THREE.Group
    pivotL.rotation.x = swing
    pivotR.rotation.x = -swing
    this.armL.rotation.x = -swing * 0.7
    this.armR.rotation.x = swing * 0.7
    let bob = moving ? Math.abs(Math.sin(this.walk)) * 0.045 : Math.sin(t * 1.6) * 0.008
    const hop = this.arrived > 0 ? Math.sin((0.32 - this.arrived) / 0.32 * Math.PI) * 0.09 : 0
    if (!moving && this.pose === 'sit') {
      // Knees up, body lowered: reads as sitting on a cushion or a bench from any angle.
      pivotL.rotation.x = pivotR.rotation.x = -1.45
      this.armL.rotation.x = this.armR.rotation.x = -0.5
      bob = -0.2 + Math.sin(t * 1.2) * 0.01
    } else if (!moving && this.pose === 'wave') {
      this.armR.rotation.x = -2.7
      this.armR.rotation.z = Math.sin(t * 11) * 0.45
    }
    if (this.pose !== 'wave' || moving) this.armR.rotation.z = 0
    this.body.position.y = bob + hop
    this.shadow.scale.setScalar(1 - hop * 1.4)
    if (this.person) this.drive(dt, moving)
  }

  /** Pick the animation for what the body is doing and fade to it. */
  private drive(dt: number, moving: boolean) {
    const p = this.person!
    // How long it has been in this pose without moving: a pose with a way in plays that first, then holds.
    p.sitFor = !moving && this.pose !== 'stand' ? p.sitFor + dt : 0
    const def = POSES[this.pose]
    const into = def.into ? (p.clips.get(def.into)?.duration ?? 1) : 0
    const want = chooseMove({ moving, fast: this.speed > 3, pose: this.pose, reduceMotion: this.reduce }, p.sitFor, into)
    if (want !== p.current) {
      const next = p.clips.get(want) ?? p.clips.get('idle')
      if (next) {
        const to = p.mixer.clipAction(next)
        to.reset()
        const once = isOnce(want)
        to.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity)
        to.clampWhenFinished = once
        if (p.current) p.mixer.clipAction(p.clips.get(p.current) ?? next).fadeOut(0.18)
        to.fadeIn(0.18).play()
        p.current = want
      }
    }
    p.mixer.update(this.still ? 0 : dt)
  }

  dispose() {
    this.gone = true
    // The person's geometry and textures are shared with everyone else on screen, so they are not freed here.
    if (this.person) {
      this.person.mixer.stopAllAction()
      this.group.remove(this.person.root)
      this.person = null
    }
    this.group.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.geometry?.dispose()
        const mm = m.material as THREE.Material | THREE.Material[]
        if (mm !== this.shirtMat) {
          if (Array.isArray(mm)) mm.forEach((x) => x.dispose())
          else mm?.dispose()
        }
      }
    })
    this.shirtMat.dispose()
  }
}
