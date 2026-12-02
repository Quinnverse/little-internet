import { fingersUp, handSize, indexUp, isHeart, palmCenter, pinchPoint, pinchRatio, dist } from './gestures.ts'
import { DRAW_FILTER, OneEuroFilter2D } from './oneEuro.ts'
import { LM, type Hand, type Pt } from './types.ts'

/**
 * Continuous hand control of the night sky.
 *
 * The recogniser elsewhere answers "which gesture just happened" (a wave, a heart). This answers a different question:
 * "where is the hand and what is it doing right now", every frame, so the sky can follow it. One finger is a
 * sparkler, a closed fist gathers light that grows the longer you hold it, opening the hand lets it go (and the way
 * the fist was moving aims it), two hands hold a ball of stars whose size is the distance between them, and the two-hand
 * heart makes a heart.
 *
 * Pure: hands in, commands out. No camera, no DOM, no clock except the timestamps it is given.
 *
 * Coordinates out are the sky's: -1..1, x to the right, y up, and **mirrored** (the preview is a mirror, so the hand
 * you raise on the right of the preview must draw on the right of the sky; the tracker's x is not mirrored).
 */

export type StarPose = 'none' | 'point' | 'pinch' | 'fist' | 'open' | 'other'

export type SkyCommand =
  | { type: 'draw'; x: number; y: number }
  /** The hand disappeared or changed what it was doing: the next stroke must not be joined to the last one. */
  | { type: 'lift' }
  /** A fist is gathering light. `level` grows 0..1 with the hold. */
  | { type: 'gather'; x: number; y: number; level: number }
  /** The fist opened. `tx,ty` is where the light goes, aimed by how the fist was moving. */
  | { type: 'launch'; x: number; y: number; tx: number; ty: number; power: number; size?: number }
  /** Two hands: a ball of stars between them. `size` (0..1) is the same radius as a firework size. */
  | { type: 'orb'; x: number; y: number; radius: number; size: number }
  | { type: 'heart'; x: number; y: number }

export const STAR = {
  /** Frames a new pose must hold before it replaces the old one (one stray frame is not a gesture). */
  settleFrames: 2,
  /** A fist has to be held this long before opening it launches anything. */
  minGatherMs: 260,
  /** Hold time that counts as fully charged. */
  fullGatherMs: 1500,
  /** How far, in sky units, a fast fist can throw the light. */
  maxThrow: 0.85,
  heartHoldMs: 320,
  heartCooldownMs: 2500,
  pinchRatio: 0.28,
  /** How long the size of the last ball of stars is remembered for the next launch. */
  orbMemoryMs: 6000,
} as const

const ORB_MIN = 0.08
const ORB_MAX = 0.85
/** The ball of stars between two hands as a firework size, 0 (hands almost together) to 1 (arms wide). */
export const orbSize = (radius: number): number => clamp((radius - ORB_MIN) / (ORB_MAX - ORB_MIN), 0, 1)

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Which of the poses this hand is making right now (no memory; the controller adds the hysteresis). */
export function classify(h: Hand): StarPose {
  const up = fingersUp(h)
  const count = up.filter(Boolean).length
  if (count >= 3) return 'open'
  // A pinch has the thumb and finger tips out in front of the palm. In a closed fist they are tucked against it,
  // and the two tips can be just as close, so closeness alone cannot tell a fist from a pinch.
  const size = handSize(h)
  const tucked = dist(h.points[LM.thumbTip]!, palmCenter(h)) < 0.5 * size
  if (count <= 1 && !tucked && pinchRatio(h) < STAR.pinchRatio) return 'pinch'
  if (indexUp(h) && count === 1) return 'point'
  if (count === 0) return 'fist'
  return 'other'
}

type Track = { x: number; y: number; t: number }

export class Starlight {
  /** What the hand is doing, for the on-screen hint. */
  pose: StarPose = 'none'
  /** What the hand is making this very frame, before it has settled. */
  private candidate: StarPose = 'none'
  private candidateFrames = 0
  private gatherStart = 0
  private gatherLevel = 0
  private path: Track[] = []
  private drawing = false
  private smooth: { x: number; y: number } | null = null
  /** Last three raw anchors, so one bad landmark cannot throw the line across the sky. */
  private recent: { x: number; y: number }[] = []
  /** Velocity-aware filter used only while a finger is drawing. */
  private euro: OneEuroFilter2D | null = null
  private heartSince = 0
  private lastHeart = -1e9
  /** The size of the last ball of stars held between two hands, and when. A launch soon after uses it. */
  private orbMemory: { size: number; t: number } | null = null

  /** Forget everything (camera stopped, window closed). */
  reset(): SkyCommand[] {
    const out: SkyCommand[] = this.drawing ? [{ type: 'lift' }] : []
    this.pose = this.candidate = 'none'
    this.candidateFrames = 0
    this.gatherStart = 0
    this.gatherLevel = 0
    this.path = []
    this.drawing = false
    this.smooth = null
    this.recent = []
    this.euro = null
    this.heartSince = 0
    this.orbMemory = null
    return out
  }

  feed(hands: readonly Hand[], t: number): SkyCommand[] {
    const out: SkyCommand[] = []
    const usable = hands.filter((h) => h.points.length >= 21)
    if (usable.length === 0) {
      // A hand that vanishes and comes back somewhere else must start a new stroke, not draw a line across the sky.
      if (this.drawing) out.push({ type: 'lift' })
      this.drawing = false
      this.pose = this.candidate = 'none'
      this.candidateFrames = 0
      this.gatherStart = 0
      this.gatherLevel = 0
      this.path = []
      this.smooth = null
      this.recent = []
      this.euro = null
      this.heartSince = 0
      return out
    }

    if (usable.length >= 2) {
      const [a, b] = usable as [Hand, Hand]
      if (isHeart(a, b)) {
        this.heartSince ||= t
        if (t - this.heartSince >= STAR.heartHoldMs && t - this.lastHeart >= STAR.heartCooldownMs) {
          this.lastHeart = t
          const c = mid(sky(palmCenter(a)), sky(palmCenter(b)))
          this.lift(out)
          // The hands are at chest height, but the heart belongs up in the sky where everyone can see it.
          out.push({ type: 'heart', x: c.x, y: clamp(c.y + 0.5, -0.05, 0.55) })
        }
        this.setPose('other')
        return out
      }
      this.heartSince = 0
      // Two hands that are not pointing hold a ball of stars between them.
      if (classify(a) !== 'point' && classify(b) !== 'point') {
        const pa = sky(palmCenter(a)), pb = sky(palmCenter(b))
        const size = (handSize(a) + handSize(b)) / 2
        // Distance is measured against the hands' own size, so standing closer to the camera does not inflate the ball.
        const d = dist(palmCenter(a), palmCenter(b)) / Math.max(0.05, size)
        this.lift(out)
        this.gatherStart = 0
        this.setPose('open')
        const radius = clamp((d - 1.2) * 0.17 + 0.1, ORB_MIN, ORB_MAX)
        this.orbMemory = { size: orbSize(radius), t }
        out.push({ type: 'orb', ...mid(pa, pb), radius, size: orbSize(radius) })
        return out
      }
    } else this.heartSince = 0

    // One hand decides. If two are showing, the one that is pointing wins, otherwise the first.
    const h = usable.find((x) => classify(x) === 'point') ?? usable[0]!
    const raw = classify(h)
    if (raw === this.candidate) this.candidateFrames++
    else {
      this.candidate = raw
      this.candidateFrames = 1
    }
    const settled = this.candidateFrames >= STAR.settleFrames || this.pose === 'none'
    const before = this.pose
    if (settled && raw !== this.pose) this.setPose(raw)

    // Keep the filter in camera coordinates (0..1), where its cutoffs were tuned; map to the sky after.
    const anchor = raw === 'point' ? h.points[LM.indexTip]! : raw === 'pinch' ? pinchPoint(h) : palmCenter(h)
    const steady = raw === 'point' || raw === 'pinch'
    const p = steady ? sky(this.followSteady(this.steadyPoint(anchor), t)) : this.follow(sky(anchor))

    if (this.pose === 'point' || this.pose === 'pinch') {
      this.gatherStart = 0
      this.gatherLevel = 0
      this.drawing = true
      out.push({ type: 'draw', x: p.x, y: p.y })
      return out
    }

    this.lift(out)

    if (this.pose === 'fist') {
      if (!this.gatherStart) {
        this.gatherStart = t
        this.path = []
      }
      this.path.push({ x: p.x, y: p.y, t })
      while (this.path.length > 2 && t - this.path[0]!.t > 260) this.path.shift()
      this.gatherLevel = clamp((t - this.gatherStart) / STAR.fullGatherMs, 0, 1)
      out.push({ type: 'gather', x: p.x, y: p.y, level: this.gatherLevel })
      return out
    }

    if (this.pose === 'open' && before === 'fist' && this.gatherStart && t - this.gatherStart >= STAR.minGatherMs) {
      const power = clamp(0.25 + this.gatherLevel * 0.75, 0.25, 1)
      const aim = this.velocity()
      // A still fist lets the light rise; a flick throws it where the hand was going.
      const speed = Math.hypot(aim.x, aim.y)
      const throwLen = speed < 0.25 ? 0.3 : clamp(speed * 0.3, 0.2, STAR.maxThrow)
      const dx = speed < 0.25 ? 0 : aim.x / speed
      const dy = speed < 0.25 ? 1 : aim.y / speed
      // The ball of stars held a moment ago sets how big this one is; with no ball, the size is the owner's setting.
      const orb = this.orbMemory && t - this.orbMemory.t <= STAR.orbMemoryMs ? this.orbMemory.size : undefined
      this.orbMemory = null
      out.push({ type: 'launch', x: p.x, y: p.y, tx: clamp(p.x + dx * throwLen, -0.92, 0.92), ty: clamp(p.y + dy * throwLen, -0.5, 0.92), power, ...(orb === undefined ? {} : { size: orb }) })
      this.gatherStart = 0
      this.gatherLevel = 0
      this.path = []
      return out
    }

    this.gatherStart = 0
    this.gatherLevel = 0
    return out
  }

  private setPose(p: StarPose) {
    const wasDrawing = this.pose === 'point' || this.pose === 'pinch'
    const isDrawing = p === 'point' || p === 'pinch'
    // A new stroke starts with a fresh filter; it must not be pulled back toward the previous one.
    if (wasDrawing !== isDrawing) {
      this.smooth = null
      this.recent = []
      this.euro = null
    }
    this.pose = p
  }

  private lift(out: SkyCommand[]) {
    if (this.drawing) {
      out.push({ type: 'lift' })
      this.drawing = false
      this.recent = []
    }
  }

  /** The middle of the last three raw fingertip samples: a single jump is outvoted instead of drawn. */
  private steadyPoint(p: { x: number; y: number }) {
    this.recent.push(p)
    if (this.recent.length > 3) this.recent.shift()
    if (this.recent.length < 3) return p
    const xs = this.recent.map((q) => q.x).sort((a, b) => a - b)
    const ys = this.recent.map((q) => q.y).sort((a, b) => a - b)
    return { x: xs[1]!, y: ys[1]! }
  }

  /** Pointer path: light smoothing that relaxes when the pointer moves fast. */
  private follow(p: { x: number; y: number }) {
    const s = this.smooth
    if (!s) return (this.smooth = { ...p })
    const jump = Math.hypot(p.x - s.x, p.y - s.y)
    const a = clamp(0.35 + jump * 3, 0.35, 0.95)
    s.x += (p.x - s.x) * a
    s.y += (p.y - s.y) * a
    return { x: s.x, y: s.y }
  }

  /**
   * Camera path: One Euro. At rest it filters landmark jitter hard; as the finger speeds up the cutoff
   * opens, so the line stays under the fingertip instead of feeling like it is on a rubber band.
   */
  private followSteady(p: { x: number; y: number }, t: number) {
    if (!this.euro) {
      this.euro = new OneEuroFilter2D(DRAW_FILTER)
      this.euro.snap(p.x, p.y, t / 1000)
      return p
    }
    return this.euro.filter(p.x, p.y, t / 1000)
  }

  /** Sky units per second over the last moments of the fist's path. */
  private velocity() {
    const a = this.path[0], b = this.path[this.path.length - 1]
    if (!a || !b || b.t - a.t < 60) return { x: 0, y: 0 }
    const dt = (b.t - a.t) / 1000
    return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt }
  }
}

/** Tracker image space (0..1, y down, not mirrored) to sky space (-1..1, y up, mirrored). */
export function sky(p: Pt): { x: number; y: number } {
  return { x: (1 - p.x) * 2 - 1, y: -(p.y * 2 - 1) }
}

const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
