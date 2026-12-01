import * as THREE from 'three'
import { buildDoll, type Doll, type LookId } from './doll.ts'
import { PERSON_HEIGHT, type PersonId, type Pose } from './people.ts'

/**
 * The owner's little person.
 *
 * It is drawn in code (room3d/doll.ts) rather than loaded from the adventurer models: those have a hood where a face
 * should be, and at one metre beside a sofa they read as garden gnomes. The doll keeps the public surface the rest of the
 * game already uses — walk to a cell, turn, sit, wave, pick something up — and adds the small life that makes a
 * character feel alive: breathing, a weight shift, blinking, a head that follows the viewer, and a face that is on
 * screen when you stop moving.
 */
export class Avatar {
  readonly group = new THREE.Group()
  private variant: 'warm' | 'cool'
  private doll: Doll
  private bodyGroup: THREE.Group
  private shadow: THREE.Mesh
  private target = new THREE.Vector3(3, 0, 3.2)
  private pos = new THREE.Vector3(3, 0, 3.2)
  private heading = Math.PI
  private walk = 0
  private still: boolean
  private arrived = 0
  private look: LookId = 'oat'
  private chosen: PersonId | null = null
  private lift = 0
  private liftTo = 0
  private blink = 0
  private nextBlink = 3.2
  private glance = 0
  private nextGlance = 6
  /** How far the head is turned past the shoulders toward the viewer, in radians. */
  private gaze = 0
  /** Where the viewer is, while there is one: the head turns that way when the body stops. */
  gazeAt: THREE.Vector3 | null = null
  /** Walking speed in world units per second. The room is 6 units wide; the plaza is 44, so outdoors this is higher. */
  speed = 1.35
  /** What the body is doing when it is not walking. */
  pose: Pose = 'stand'
  /** Where the joints are right now; every pose eases toward its target so nothing snaps. */
  private rig = { legX: 0, armX: 0, armRz: 0, lean: 0, drop: 0, tilt: 0 }
  /** Seconds the current pose has been held, and which pose that was. */
  private poseHeld = 0
  private lastPose: Pose = 'stand'

  constructor(reduceMotion: boolean, variant: 'warm' | 'cool' = 'warm', height = PERSON_HEIGHT) {
    this.variant = variant
    this.still = reduceMotion
    this.look = variant === 'warm' ? 'oat' : 'ink'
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
  }

  /** Which look this person has. The five old adventurer ids map one-to-one onto the five doll looks. */
  static lookFor(id: PersonId): LookId {
    return LOOK_MAP[id]
  }

  setPerson(id: PersonId) {
    if (this.chosen === id) return
    this.chosen = id
    this.setLook(Avatar.lookFor(id))
  }

  setVariant(variant: 'warm' | 'cool') {
    if (this.chosen || this.variant === variant) return
    this.variant = variant
    this.setLook(variant === 'warm' ? 'oat' : 'ink')
  }

  private setLook(look: LookId) {
    if (look === this.look) return
    this.look = look
    this.doll.setLook(look)
  }

  get lookId(): LookId {
    return this.look
  }

  /** A greeting: the right hand comes up and waves for a moment, then falls back. */
  wave() {
    this.pose = 'wave'
    this.waveFor = 1.4
  }

  private waveFor = 0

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

  /**
   * A one-shot pose (reaching, picking up, waving) counts as done after it has been held for a moment. Without a clip to
   * measure, this is the whole timing: it is what stops a reach from lasting one frame.
   */
  poseDone(): boolean {
    return ONE_SHOT.has(this.pose) ? this.poseHeld > 0.45 : true
  }

  /** The doll is posed in code, so there is no clip to measure. */
  clipLength(_name: string): number | undefined {
    return undefined
  }

  update(dt: number, t: number) {
    this.arrived = Math.max(0, this.arrived - dt)
    if (this.pose !== this.lastPose) {
      this.lastPose = this.pose
      this.poseHeld = 0
    } else {
      this.poseHeld += dt
    }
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

    // --- step and swing
    const swing = moving ? Math.sin(this.walk) * 0.55 : 0

    let bob = moving ? Math.abs(Math.sin(this.walk)) * 0.04 : Math.sin(t * 1.5) * 0.007
    const hop = this.arrived > 0 ? Math.sin(((0.32 - this.arrived) / 0.32) * Math.PI) * 0.08 : 0

    if (this.waveFor > 0) this.waveFor = Math.max(0, this.waveFor - dt)
    if (this.pose === 'wave' && this.waveFor <= 0 && !moving) this.pose = 'stand'

    // --- the body settles into whatever it was asked to do, instead of snapping: the GLB clips used to carry this, and
    // without them a person who sits down does it in one frame and reads as a doll being posed by hand.
    const rig = POSE_RIG[this.pose] ?? POSE_RIG.stand
    const k = Math.min(1, dt * 9)
    this.rig.legX += (rig.legX - this.rig.legX) * k
    this.rig.armX += (rig.armX - this.rig.armX) * k
    this.rig.armRz += (rig.armRz - this.rig.armRz) * k
    this.rig.lean += (rig.lean - this.rig.lean) * k
    this.rig.drop += (rig.drop - this.rig.drop) * k
    this.rig.tilt += (rig.tilt - this.rig.tilt) * k

    if (moving) {
      this.doll.legL.rotation.x = swing
      this.doll.legR.rotation.x = -swing
      this.doll.armL.rotation.x = -swing * 0.65
      this.doll.armR.rotation.x = swing * 0.65
      this.doll.legL.rotation.z = this.doll.legR.rotation.z = 0
      this.doll.armR.rotation.z = 0
      this.doll.head.rotation.x = 0
      this.doll.body.rotation.x = 0
    } else {
      this.doll.legL.rotation.x = this.rig.legX
      this.doll.legR.rotation.x = this.rig.legX
      this.doll.legL.rotation.z = -0.06 * Math.min(1, -this.rig.legX)
      this.doll.legR.rotation.z = 0.06 * Math.min(1, -this.rig.legX)
      this.doll.armL.rotation.x = this.rig.armX
      this.doll.armR.rotation.x = this.rig.armX
      this.doll.armL.rotation.z = 0
      this.doll.armR.rotation.z = this.rig.armRz
      this.doll.body.rotation.x = this.rig.lean + this.rig.tilt
      this.doll.head.rotation.x = this.pose === 'use' ? 0.16 : this.pose === 'pickup' ? 0.2 : 0
      bob += this.rig.drop
      if (this.pose === 'use') {
        // A hand that keeps moving while it works: writing, turning a record over, stirring a cup.
        this.doll.armR.rotation.x += Math.sin(t * 5.4) * 0.055
        this.doll.armR.rotation.z = -0.1 + Math.sin(t * 3.1) * 0.04
      }
      if (this.pose === 'wave') {
        this.doll.armR.rotation.x = -2.5
        this.doll.armR.rotation.z = Math.sin(t * 9) * 0.42
      }
    }

    // --- the small life: breathing, a weight shift, looking about, blinking, turning to the viewer
    const breath = Math.sin(t * 1.7)
    if (!this.still) {
      this.bodyGroup.scale.y = 1 + breath * 0.006
      this.bodyGroup.rotation.z = moving ? 0 : Math.sin(t * 0.8) * 0.012
      this.glanceAbout(dt)
      this.turnToViewer(dt, moving)
      this.doll.head.rotation.y = moving ? 0 : this.gaze + this.glance * 0.35
      this.doll.head.rotation.z = moving ? 0 : Math.sin(t * 1.2) * 0.02
      // A quarter turn of the chest with the head, so the whole upper body is in on it.
      this.bodyGroup.rotation.y = moving ? 0 : this.gaze * 0.22
      this.doBlink(dt)
    }

    this.bodyGroup.position.y = bob + hop
    this.shadow.scale.setScalar(1 - hop * 1.4)
  }

  /**
   * When the body has been standing still for a moment, the head comes round to the person watching. It is the cheapest
   * way to stop a life game showing the back of someone's head for the whole session: the body keeps facing what it was
   * doing, and the face is still there.
   */
  private turnToViewer(dt: number, moving: boolean) {
    const at = this.gazeAt
    let want = 0
    if (at && !moving && this.pose === 'stand') {
      const dx = at.x - this.pos.x
      const dz = at.z - this.pos.z
      if (dx * dx + dz * dz > 0.25) {
        let rel = Math.atan2(dx, dz) - this.heading
        rel = Math.atan2(Math.sin(rel), Math.cos(rel))
        want = Math.max(-0.85, Math.min(0.85, rel))
      }
    }
    this.gaze += (want - this.gaze) * Math.min(1, dt * (want === 0 ? 4 : 2.2))
    if (Math.abs(want - this.gaze) < 0.005) this.gaze = want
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

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) m.geometry?.dispose()
    })
    this.doll.dispose()
  }
}

/**
 * How each pose sits on the doll, in radians and metres. The old GLB clips are gone, so these replace them: knees for a
 * chair, a hand out for a record sleeve, a lean for picking something off the floor, and a flat-out tilt for lying down.
 */
const POSE_RIG: Record<Pose, { legX: number; armX: number; armRz: number; lean: number; drop: number; tilt: number }> = {
  stand: { legX: 0, armX: 0, armRz: 0, lean: 0, drop: 0, tilt: 0 },
  sit: { legX: -1.45, armX: -0.5, armRz: 0, lean: 0, drop: -0.19, tilt: 0 },
  getup: { legX: 0, armX: 0, armRz: 0, lean: 0, drop: 0, tilt: 0 },
  wave: { legX: 0, armX: 0, armRz: 0, lean: 0, drop: 0, tilt: 0 },
  use: { legX: 0, armX: -1.02, armRz: -0.1, lean: 0.10, drop: -0.01, tilt: 0 },
  pickup: { legX: -0.22, armX: -1.35, armRz: 0, lean: 0.24, drop: -0.03, tilt: 0 },
  interact: { legX: 0, armX: -0.92, armRz: 0, lean: 0.06, drop: 0, tilt: 0 },
  lie: { legX: 0, armX: -0.12, armRz: 0, lean: 0, drop: -0.62, tilt: -1.42 },
  lieup: { legX: 0, armX: 0, armRz: 0, lean: 0, drop: 0, tilt: 0 },
  floor: { legX: -1.1, armX: -0.3, armRz: 0, lean: 0, drop: -0.46, tilt: 0 },
  floorup: { legX: 0, armX: 0, armRz: 0, lean: 0, drop: 0, tilt: 0 },
}

const ONE_SHOT = new Set<Pose>(['use', 'pickup', 'interact', 'wave'])

const LOOK_MAP: Record<PersonId, LookId> = {
  hooded: 'oat',
  rogue: 'ink',
  mage: 'plum',
  knight: 'rose',
  barbarian: 'sand',
}
