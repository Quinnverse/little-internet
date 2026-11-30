import * as THREE from 'three'

/**
 * The one camera for the home. Every way of looking at the room is a mode with its own limits (how far in, how far round,
 * whether the view may be panned), and moving between them is eased, remembered and reversible.
 *
 * It does not touch the DOM or the scene: the room hands it the boxes of what stands in the way each frame and it hands
 * back where the camera goes. That keeps the rules (collision, occlusion, limits, returning) testable without a GPU.
 *
 *   overview   the whole room, the default
 *   follow     keeps the owner in view as they walk
 *   free       look around by hand, closer than the overview allows
 *   closeup    one piece of furniture, framed from a registry anchor
 *   shoulder   a closeup past the owner's shoulder (they are seated at what you are looking at)
 *   operate    first-person work on an object (a diary page, a record, the viewfinder)
 *   tryon      walk round the owner at the mirror
 *   decorate   from above, to move furniture
 *   outdoor    reserved: the places have their own rig for now (see docs/v8/STATUS.md)
 */
export type CamMode = 'overview' | 'follow' | 'free' | 'closeup' | 'shoulder' | 'operate' | 'tryon' | 'decorate' | 'outdoor'

export type Pose = { az: number; pol: number; radius: number; tgt: THREE.Vector3 }

/** What to do when something stands between the camera and what it looks at. */
export type Avoid = 'shift' | 'fade' | 'none'

export type Limits = {
  minRadius: number
  maxRadius: number
  minPol: number
  maxPol: number
  /** How far the player may turn the view either side of where the shot put it. null: all the way round. */
  azSpan: number | null
  pan: boolean
  avoid: Avoid
  /** The target follows the owner. */
  follows: boolean
}

/** A framed view of something: where to look, from which side, how close, and how much room to keep from other things. */
export type Shot = {
  mode: CamMode
  pose: Pose
  /** Closest the player may zoom. Defaults to the mode's. */
  minRadius?: number
  maxRadius?: number
  /** Distance to keep from other furniture, in metres. */
  safe?: number
  /** Hide the owner (first-person work). */
  hideAvatar?: boolean
  id?: string
}

export type Base = { radius: number; pol: number }

/** The mode's rules. `base` is the overview's radius and pitch, which depend on the screen's shape. */
export function limitsFor(mode: CamMode, base: Base, shot?: Shot | null): Limits {
  const wide = base.radius * 1.25
  const L: Record<CamMode, Limits> = {
    overview: { minRadius: 1.1, maxRadius: wide, minPol: 0.45, maxPol: 1.35, azSpan: null, pan: true, avoid: 'fade', follows: false },
    follow: { minRadius: 2.0, maxRadius: Math.min(wide, 6.5), minPol: 0.6, maxPol: 1.3, azSpan: null, pan: false, avoid: 'fade', follows: true },
    free: { minRadius: 0.9, maxRadius: wide, minPol: 0.35, maxPol: 1.45, azSpan: null, pan: true, avoid: 'fade', follows: false },
    closeup: { minRadius: 1.3, maxRadius: 4.2, minPol: 0.8, maxPol: 1.4, azSpan: 0.9, pan: false, avoid: 'shift', follows: false },
    shoulder: { minRadius: 1.3, maxRadius: 3.6, minPol: 0.85, maxPol: 1.4, azSpan: 0.5, pan: false, avoid: 'shift', follows: false },
    operate: { minRadius: 0.7, maxRadius: 3.0, minPol: 0.9, maxPol: 1.45, azSpan: 0.35, pan: false, avoid: 'shift', follows: false },
    tryon: { minRadius: 1.6, maxRadius: 4.6, minPol: 0.9, maxPol: 1.4, azSpan: null, pan: false, avoid: 'fade', follows: true },
    decorate: { minRadius: 3.0, maxRadius: wide, minPol: 0.45, maxPol: 1.1, azSpan: null, pan: true, avoid: 'none', follows: false },
    outdoor: { minRadius: 4, maxRadius: 22, minPol: 0.6, maxPol: 1.4, azSpan: null, pan: false, avoid: 'none', follows: true },
  }
  const l = { ...L[mode] }
  if (shot?.minRadius !== undefined) l.minRadius = shot.minRadius
  if (shot?.maxRadius !== undefined) l.maxRadius = shot.maxRadius
  return l
}

/** The way round to an angle that is equivalent to `target` (mod a full turn) and nearest `current`. */
export function nearestAz(current: number, target: number): number {
  const tau = Math.PI * 2
  return target + Math.round((current - target) / tau) * tau
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const clonePose = (p: Pose): Pose => ({ az: p.az, pol: p.pol, radius: p.radius, tgt: p.tgt.clone() })

/** Camera position for a pose (the orbit the room has always used: azimuth about +y, polar angle from straight up). */
export function orbitPosition(p: Pose, az = p.az, out = new THREE.Vector3()): THREE.Vector3 {
  const sp = Math.sin(p.pol)
  return out.set(p.tgt.x + p.radius * sp * Math.sin(az), p.tgt.y + p.radius * Math.cos(p.pol), p.tgt.z + p.radius * sp * Math.cos(az))
}

export type Occluder = { id: string; box: THREE.Box3 }

const ray = new THREE.Ray()
const hit = new THREE.Vector3()

/**
 * Which boxes stand between `from` (what is being looked at) and `to` (the camera). What is looked at has width, so this is
 * a tube of radius `width` round the line, not a thread: a lamp shade a hand's breadth beside the line still covers a
 * good part of the picture. A box that already contains `from` is what is being looked at and never counts, and neither
 * does one the camera is inside of (that is what `keepClear` is for). `shrink` makes the boxes a little smaller, so a view
 * that only grazes a corner is not called blocked.
 */
export function blockers(from: THREE.Vector3, to: THREE.Vector3, boxes: Occluder[], shrink = 0.04, width = 0.18): string[] {
  const len = from.distanceTo(to)
  if (len < 1e-6) return []
  ray.origin.copy(from)
  ray.direction.copy(to).sub(from).divideScalar(len)
  const out: string[] = []
  const b = new THREE.Box3()
  for (const o of boxes) {
    b.copy(o.box).expandByScalar(width - shrink)
    if (b.isEmpty() || o.box.containsPoint(from) || o.box.containsPoint(to)) continue
    const p = ray.intersectBox(b, hit)
    if (p && from.distanceTo(p) < len) out.push(o.id)
  }
  return out
}

/** Move `p` toward `tgt`, keeping `k` of the way out (k=1 leaves it, k=0 puts it on the target). Reads p before writing it. */
function pull(p: THREE.Vector3, tgt: THREE.Vector3, k: number) {
  p.set(tgt.x + (p.x - tgt.x) * k, tgt.y + (p.y - tgt.y) * k, tgt.z + (p.z - tgt.z) * k)
}

/** Pull the camera in along its line to the target until it is inside `room` and outside every box (plus `safe`). */
export function keepClear(tgt: THREE.Vector3, pos: THREE.Vector3, room: THREE.Box3 | null, boxes: Occluder[], safe: number, floor = 0.2): THREE.Vector3 {
  const p = pos.clone()
  p.y = Math.max(floor, p.y)
  if (room) {
    // Largest t in (0,1] that keeps tgt + (p - tgt) * t inside the room, axis by axis.
    let t = 1
    for (const axis of ['x', 'y', 'z'] as const) {
      const d = p[axis] - tgt[axis]
      if (Math.abs(d) < 1e-9) continue
      const bound = d > 0 ? room.max[axis] : room.min[axis]
      if ((d > 0 && p[axis] > bound) || (d < 0 && p[axis] < bound)) t = Math.min(t, (bound - tgt[axis]) / d)
    }
    if (t < 1) pull(p, tgt, Math.max(0.05, t))
  }
  const b = new THREE.Box3()
  for (let i = 0; i < 14; i++) {
    const inside = boxes.find((o) => !o.box.containsPoint(tgt) && b.copy(o.box).expandByScalar(safe).containsPoint(p))
    if (!inside) break
    pull(p, tgt, 0.88)
  }
  return p
}

/** What the room tells the camera each frame. */
export type CamWorld = {
  occluders: Occluder[]
  /** Where the camera may be when it is inside the room. */
  room: THREE.Box3 | null
  /** Where the owner stands, for the modes that follow them. */
  owner?: THREE.Vector3 | null
  /** Added to the azimuth at render, for the room's slow drift. */
  azExtra?: number
}

export type CamFrame = {
  position: THREE.Vector3
  target: THREE.Vector3
  /** Boxes still between the camera and what it looks at, to be faded. */
  blocked: string[]
  /** Distance from camera to target actually used (after collision). */
  radius: number
}

const SHIFTS = [0, 0.28, -0.28, 0.56, -0.56, 0.85, -0.85]

export class CameraController {
  mode: CamMode = 'overview'
  readonly cur: Pose
  readonly want: Pose
  base: Base = { radius: 7.2, pol: 1.19 }
  /** Skip easing: set for reduced motion. Manual dragging stays continuous either way. */
  reduceMotion = false
  shot: Shot | null = null
  /** Eased sideways turn that clears a view of something in the way. */
  private shift = 0
  private shiftGoal = 0
  /** How far the shot has stepped aside to clear furniture, in radians. Read-only for anything that projects into the frame. */
  get shiftAngle(): number { return this.shift }
  /** The camera is still gliding round an obstacle. */
  get shifting(): boolean {
    return this.shift !== this.shiftGoal
  }
  private back: { mode: CamMode; want: Pose; shot: Shot | null } | null = null
  /** Bounds the target may be panned within. */
  panMin = new THREE.Vector3(-0.5, 0.05, -0.5)
  panMax = new THREE.Vector3(6.5, 2.4, 6.5)
  /** How fast the view settles (per second). */
  speed = 7

  constructor(start: Pose) {
    this.cur = clonePose(start)
    this.want = clonePose(start)
  }

  get limits(): Limits {
    return limitsFor(this.mode, this.base, this.shot)
  }
  /** Whether a return view is waiting. */
  get hasReturn(): boolean {
    return !!this.back
  }
  get hidesAvatar(): boolean {
    return !!this.shot?.hideAvatar
  }

  private snap() {
    this.cur.az = this.want.az
    this.cur.pol = this.want.pol
    this.cur.radius = this.want.radius
    this.cur.tgt.copy(this.want.tgt)
    this.shift = 0
  }

  /** Put the camera here at once (a cut). */
  jump(p: Pose, mode: CamMode = this.mode) {
    this.mode = mode
    this.shot = null
    this.want.az = this.cur.az = p.az
    this.want.pol = this.cur.pol = p.pol
    this.want.radius = this.cur.radius = p.radius
    this.want.tgt.copy(p.tgt)
    this.cur.tgt.copy(p.tgt)
    this.shift = 0
  }

  /** Move to this pose, easing there (or at once when motion is reduced). Keeps the current mode. */
  flyTo(p: Pose) {
    this.want.az = nearestAz(this.cur.az, p.az)
    this.want.pol = p.pol
    this.want.radius = p.radius
    this.want.tgt.copy(p.tgt)
    if (this.reduceMotion) this.snap()
  }

  /**
   * Go to a framed view. The view that was showing before it is remembered if it was one of the ordinary ones, so `leave`
   * returns to the room as it was. Going from one closeup to another keeps the original return.
   */
  enter(shot: Shot) {
    const ordinary = this.mode === 'overview' || this.mode === 'follow' || this.mode === 'free' || this.mode === 'decorate'
    if (ordinary || !this.back) this.back = { mode: this.mode, want: clonePose(this.want), shot: this.shot }
    this.mode = shot.mode
    this.shot = shot
    this.flyTo(shot.pose)
  }

  /** Back to what was showing before the first `enter`. False if there was nothing to go back to. */
  leave(): boolean {
    const b = this.back
    if (!b) return false
    this.back = null
    this.mode = b.mode
    this.shot = b.shot
    this.flyTo(b.want)
    return true
  }

  /** Forget the view a `leave` would return to (the room was rebuilt, or the camera was cut somewhere new). */
  dropReturn() {
    this.back = null
  }

  /** Back to the ordinary view of the room, whatever was showing, easing there. */
  toOverview(p: Pose, mode: 'overview' | 'free' = 'overview') {
    this.back = null
    this.mode = mode
    this.shot = null
    this.flyTo(p)
  }

  /** Change to an ordinary mode (overview, follow, free, decorate, tryon) without a framed shot. */
  setMode(mode: CamMode) {
    if (this.mode === mode) return
    this.mode = mode
    this.shot = null
    const l = this.limits
    this.want.radius = clamp(this.want.radius, l.minRadius, l.maxRadius)
    this.want.pol = clamp(this.want.pol, l.minPol, l.maxPol)
    if (this.reduceMotion) this.snap()
  }

  /** The player turns the view. Clamped to what the mode allows round its shot. */
  rotate(dAz: number, dPol = 0) {
    const l = this.limits
    if (l.azSpan !== null && this.shot) {
      // Work out where the turn would end up measured from the shot's own angle, so a swing of more than a full turn
      // is held at the edge instead of wrapping round to the other side of the limit.
      const centre = nearestAz(this.want.az, this.shot.pose.az)
      this.want.az = clamp(this.want.az + dAz - centre, -l.azSpan, l.azSpan) + centre
    } else this.want.az += dAz
    this.want.pol = clamp(this.want.pol + dPol, l.minPol, l.maxPol)
  }

  /** Multiply the distance (pinch, wheel). */
  zoom(f: number) {
    const l = this.limits
    this.want.radius = clamp(this.want.radius * f, l.minRadius, l.maxRadius)
  }

  /** Move the target by a world offset, if the mode allows panning. */
  pan(d: THREE.Vector3) {
    if (!this.limits.pan) return
    this.want.tgt.add(d).clamp(this.panMin, this.panMax)
    this.cur.tgt.copy(this.want.tgt)
  }

  /** The screen got a different shape: the overview's own distance and pitch change, and so does the view if it is on them. */
  rebase(base: Base) {
    const old = this.base
    this.base = base
    if (Math.abs(this.want.radius - old.radius) < 0.01) this.want.radius = base.radius
    if (Math.abs(this.cur.radius - old.radius) < 0.01) this.cur.radius = base.radius
    if (Math.abs(this.want.pol - old.pol) < 0.01) this.want.pol = base.pol
    if (Math.abs(this.cur.pol - old.pol) < 0.01) this.cur.pol = base.pol
  }

  /** Advance one frame. */
  update(dt: number, w: CamWorld): CamFrame {
    const l = this.limits
    if (l.follows && w.owner) {
      this.want.tgt.copy(w.owner)
      this.want.tgt.y = this.mode === 'tryon' ? 0.75 : 0.62
    }
    const k = this.reduceMotion ? 1 : 1 - Math.exp(-dt * this.speed)
    this.cur.az += (this.want.az - this.cur.az) * k
    this.cur.pol += (this.want.pol - this.cur.pol) * k
    this.cur.radius += (this.want.radius - this.cur.radius) * k
    this.cur.tgt.lerp(this.want.tgt, k)

    const safe = this.shot?.safe ?? 0.12
    const extra = w.azExtra ?? 0
    // Turn aside to clear the view, where the mode asks for that. The turn is eased so the camera glides rather than jumps.
    let want = 0
    if (l.avoid === 'shift') {
      for (const s of SHIFTS) {
        const p = orbitPosition(this.want, this.want.az + s)
        if (!blockers(this.cur.tgt, keepClear(this.cur.tgt, p, w.room, w.occluders, safe), w.occluders).length) {
          want = s
          break
        }
      }
    }
    this.shift += (want - this.shift) * (this.reduceMotion ? 1 : 1 - Math.exp(-dt * 5))
    if (Math.abs(want - this.shift) < 0.002) this.shift = want
    this.shiftGoal = want

    const pos = orbitPosition(this.cur, this.cur.az + this.shift + extra)
    const inRoom = this.cur.radius < 3.4 || l.avoid === 'shift'
    const place = keepClear(this.cur.tgt, pos, inRoom ? w.room : null, w.occluders, safe)
    const blocked = l.avoid === 'none' ? [] : blockers(this.cur.tgt, place, w.occluders)
    return { position: place, target: this.cur.tgt.clone(), blocked, radius: place.distanceTo(this.cur.tgt) }
  }
}
