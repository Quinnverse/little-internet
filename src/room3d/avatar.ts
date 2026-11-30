import * as THREE from 'three'
import { chooseMove, fitScale, isOnce, loadPerson, PERSON_HEIGHT, POSES, skinnedBounds, type Move, type PersonId, type Pose } from './people.ts'
import { buildDoll, type Doll, type LookId } from './doll.ts'

/**
 * The owner's little person.
 *
 * It is drawn in code (room3d/doll.ts) rather than loaded from the adventurer models: those have a hood where a face
 * should be, and at one metre beside a sofa they read as garden gnomes. The doll keeps the same public surface the rest
 * of the game already uses — walk to a cell, turn, sit, wave, pick something up — but adds the small life that makes a
 * character feel alive: breathing, a weight shift, blinking, a head that turns to look about.
 */
export class Avatar {
  readonly group = new THREE.Group()
  private person: { root: THREE.Group; mixer: THREE.AnimationMixer; clips: Map<string, THREE.AnimationClip>; current: Move | null; sitFor: number } | null = null
  private variant: 'warm' | 'cool'
  private gone = false
  private height: number
  private loadId = 0
  private doll: Doll
  private bodyGroup: THREE.Group
  private shadow: THREE.Mesh
  private target = new THREE.Vector3(3, 0, 3.2)
  private pos = new THREE.Vector3(3, 0, 3.2)
  private heading = Math.PI
  private walk = 0
  private still: boolean
  private arrived = 0
  private look: LookId = 'moss'
  private chosen: PersonId | null = null
  private lift = 0
  private liftTo = 0
  private blink = 0
  private nextBlink = 3.2
  private glance = 0
  private nextGlance = 6
  /** Walking speed in world units per second. The room is 6 units wide; the plaza is 44, so outdoors this is higher. */
  speed = 1.35
  /** What the body is doing when it is not walking. */
  pose: Pose = 'stand'

  constructor(reduceMotion: boolean, variant: 'warm' | 'cool' = 'warm', height = PERSON_HEIGHT) {
    this.height=height
    this.variant=variant
    this.still = reduceMotion
    this.look = variant === 'warm' ? 'moss' : 'clay'
    this.doll = buildDoll(this.look)
    this.bodyGroup = this.doll.body

    // The doll is drawn at about 1.17 units; every place asks for its own height (room 1.25, plaza more).
    const box = new THREE.Box3().setFromObject(this.doll.root)
    const tall = box.max.y - box.min.y
    if (tall > 0) this.doll.root.scale.setScalar(height / tall)
    this.group.add(this.doll.root)

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 20),
      new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18, depthWrite: false }),
    )
    this.shadow.rotation.x = -Math.PI / 2
    this.shadow.position.y = 0.012
    this.group.add(this.shadow)
    this.group.userData.pick = 'avatar'
    this.group.position.copy(this.pos)
    this.group.rotation.y = this.heading
    void this.upgrade()
  }

  /** Which look this person has. Person ids from the old adventurer cast map onto the three doll palettes. */
  static lookFor(id: PersonId): LookId {
    if (id === 'knight' || id === 'mage') return 'clay'
    if (id === 'barbarian') return 'lilac'
    return 'moss'
  }

  setPerson(id: PersonId) {
    if (this.chosen === id) return
    this.chosen = id
    this.setLook(Avatar.lookFor(id))
    void this.upgrade()
  }

  setVariant(variant: 'warm' | 'cool') {
    if (this.chosen || this.variant===variant) return
    this.variant=variant
    void this.upgrade()
    this.setLook(variant === 'warm' ? 'moss' : 'clay')
  }

  private setLook(look: LookId) {
    if (look === this.look) return
    this.look = look
    this.doll.setLook(look)
  }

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
      this.doll.root.visible = false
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

  goTo(x: number, z: number) {
    this.target.set(x, 0, z)
  }

  place(x: number, z: number) {
    this.pos.set(x, 0, z)
    this.target.copy(this.pos)
    this.group.position.set(x, 0, z)
  }

  face(h: number) {
    this.heading = h
    this.group.rotation.y = h
  }

  get facing() {
    return this.heading
  }

  turnToward(h: number, dt: number): boolean {
    let d = Math.atan2(Math.sin(h - this.heading), Math.cos(h - this.heading))
    if (this.still || Math.abs(d) < 0.04) {
      this.face(this.heading + d)
      return true
    }
    const step = Math.min(Math.abs(d), 7 * dt)
    this.face(this.heading + Math.sign(d) * step)
    return false
  }

  setLift(y: number) {
    this.liftTo = y
    if (this.still) this.lift = y
  }

  /** Nothing here waits on a loaded animation, so a one-shot pose is done as soon as it starts. */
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

    if(this.person){this.drive(dt,moving);return}
    // --- step and swing
    const swing = moving ? Math.sin(this.walk) * 0.55 : 0
    this.doll.legL.rotation.x = swing
    this.doll.legR.rotation.x = -swing
    this.doll.armL.rotation.x = -swing * 0.65
    this.doll.armR.rotation.x = swing * 0.65

    let bob = moving ? Math.abs(Math.sin(this.walk)) * 0.04 : Math.sin(t * 1.5) * 0.007
    const hop = this.arrived > 0 ? Math.sin(((0.32 - this.arrived) / 0.32) * Math.PI) * 0.08 : 0

    // --- sitting: knees up, hands resting, body lowered
    if (!moving && this.pose === 'sit') {
      this.doll.legL.rotation.x = this.doll.legR.rotation.x = -1.45
      this.doll.legL.rotation.z = -0.06
      this.doll.legR.rotation.z = 0.06
      this.doll.armL.rotation.x = this.doll.armR.rotation.x = -0.5
      bob = -0.19 + Math.sin(t * 1.1) * 0.008
    } else if (!moving && this.pose === 'wave') {
      this.doll.armR.rotation.x = -2.6
      this.doll.armR.rotation.z = Math.sin(t * 10) * 0.5
    } else if (this.pose !== 'sit') {
      this.doll.legL.rotation.z = this.doll.legR.rotation.z = 0
      this.doll.armR.rotation.z = 0
    }

    // --- the small life: breathing, a weight shift, looking about, blinking
    const breath = Math.sin(t * 1.7)
    if (!this.still) {
      this.bodyGroup.scale.y = 1 + breath * 0.006
      this.bodyGroup.rotation.z = moving ? 0 : Math.sin(t * 0.8) * 0.012
      this.glanceAbout(dt)
      this.doll.head.rotation.y = moving ? 0 : this.glance
      this.doll.head.rotation.z = moving ? 0 : Math.sin(t * 1.2) * 0.02
      this.doBlink(dt)
    }

    this.bodyGroup.position.y = bob + hop
    this.shadow.scale.setScalar(1 - hop * 1.4)
  }

  private glanceAbout(dt: number) {
    this.nextGlance -= dt
    if (this.nextGlance <= 0) {
      this.nextGlance = 4 + Math.random() * 5
      this.glance = (Math.random() - 0.5) * 0.45
    }
  }

  private doBlink(dt: number) {
    this.nextBlink -= dt
    if (this.nextBlink <= 0) {
      this.blink = 0.16
      this.nextBlink = 2.8 + Math.random() * 3.4
    }
    if (this.blink > 0) {
      this.blink = Math.max(0, this.blink - dt)
      const p = 1 - this.blink / 0.16
      const close = Math.sin(Math.PI * p)
      for (const e of this.doll.eyes) e.scale.y = 1 - 0.85 * close
    } else {
      for (const e of this.doll.eyes) e.scale.y = 1
    }
  }

  /** Pick the animation for what the body is doing and fade to it. */
  private drive(dt: number, moving: boolean) {
    const p = this.person!
    // How long it has been in this pose without moving: a pose with a way in plays that first, then holds.
    p.sitFor = !moving && this.pose !== 'stand' ? p.sitFor + dt : 0
    const def = POSES[this.pose]
    const into = def.into ? (p.clips.get(def.into)?.duration ?? 1) : 0
    const want = chooseMove({ moving, fast: this.speed > 3, pose: this.pose, reduceMotion: this.still }, p.sitFor, into)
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
      if (m.isMesh) m.geometry?.dispose()
    })
    this.doll.dispose()
  }
}
