import { palmCenter, pinchPoint } from './gestures.ts'
import { classify, sky } from './starlight.ts'
import type { Hand } from './types.ts'

/**
 * Catching fireflies. Close your hand (or press) on one to pick it up, carry it, and open your hand over the jar to keep
 * it. Open it anywhere else and it flies off again.
 *
 * Same input as the starlight: hands in (or a pointer), events out. No camera, no DOM, no clock except the time it is
 * given. Coordinates are the sky's, -1..1, x to the right, y up and mirrored (see `sky` in starlight.ts).
 *
 * There is no score, no timer and no running out: fireflies drift back in on their own, so nothing is lost by not playing.
 */

export type Fly = { id: number; x: number; y: number; ph: number; sp: number }

export type FlyEvent =
  | { type: 'catch'; id: number }
  /** A grab that found nothing within reach. Only so the UI can answer softly. */
  | { type: 'miss' }
  | { type: 'keep'; id: number }
  | { type: 'free'; id: number; x: number; y: number }

export const FLY = {
  /** How close the closing hand has to be, as a fraction of half the screen height (a circle on screen, whatever the shape of the screen). */
  reach: 0.14,
  /** The jar's mouth, as a fraction of half the screen height. Where it sits depends on the screen: see `jarFor`. */
  jarR: 0.22,
  /** Fireflies roam inside this box. */
  box: { x0: -0.88, x1: 0.88, y0: -0.3, y1: 0.7 },
  count: 9,
  /** A new one drifts in after this long when some are missing. */
  refillMs: 2200,
  /** Frames a hand has to hold a shape before it counts (one noisy frame is not a grab). */
  settle: 2,
} as const

/**
 * The jar, in sky coordinates, for a screen `aspect` (width / height). It is a circle on the screen: sky x covers half the
 * width and sky y half the height, so a circle is narrower in x on a wide screen. The jar sits in the lower right, far
 * enough in from the edge to be whole on a phone. Whether it clears the buttons is checked on the real layout in
 * scripts (bounding boxes), not here.
 */
export function jarFor(aspect: number): { x: number; y: number; r: number; rx: number } {
  const a = Math.max(0.2, aspect)
  const rx = FLY.jarR / a
  // On a tall narrow screen the action buttons stack in a column in the lower middle, so the jar goes higher, at the right.
  return { x: Math.min(0.78, 1 - rx - 0.05), y: a < 0.8 ? 0.02 : -0.5, r: FLY.jarR, rx }
}

/** Distance between two sky points measured on the screen (a circle stays a circle). */
const screenDist = (ax: number, ay: number, bx: number, by: number, aspect: number) => Math.hypot((ax - bx) * aspect, ay - by)

export const inJar = (x: number, y: number, aspect = 1) => {
  const j = jarFor(aspect)
  return screenDist(x, y, j.x, j.y, aspect) <= j.r
}

export class FireflyGame {
  flies: Fly[] = []
  held: Fly | null = null
  /** Where the hand or pointer is, and whether it is closed. Null when there is none. */
  cursor: { x: number; y: number; closed: boolean } | null = null
  /** Screen width / height. The UI sets it on resize; 1 until then. */
  aspect = 1
  private next = 1
  private missingSince: number | null = null
  private armed = false
  private closedFrames = 0
  private openFrames = 0
  private closed = false
  private t = 0

  private rand: () => number

  constructor(rand: () => number = Math.random, n: number = FLY.count) {
    this.rand = rand
    for (let i = 0; i < n; i++) this.spawn()
  }

  private spawn() {
    const b = FLY.box
    this.flies.push({ id: this.next++, x: b.x0 + this.rand() * (b.x1 - b.x0), y: b.y0 + this.rand() * (b.y1 - b.y0), ph: this.rand() * 6.28, sp: 0.7 + this.rand() * 0.6 })
  }

  /** Moves the free fireflies and keeps the held one in the hand. Call every frame. */
  update(dt: number) {
    this.t += dt
    const b = FLY.box
    for (const f of this.flies) {
      // A slow wander, gentler near a hand: they are curious, not scared.
      const near = this.cursor && !this.held ? screenDist(f.x, f.y, this.cursor.x, this.cursor.y, this.aspect) < 0.3 : false
      const k = (near ? 0.35 : 1) * f.sp
      f.x += (Math.sin(this.t * 0.7 * f.sp + f.ph) * 0.12 + Math.cos(this.t * 0.31 + f.ph * 2) * 0.05) * k * dt
      f.y += Math.cos(this.t * 0.9 * f.sp + f.ph * 1.7) * 0.09 * k * dt
      f.x = Math.min(b.x1, Math.max(b.x0, f.x))
      f.y = Math.min(b.y1, Math.max(b.y0, f.y))
    }
    if (this.held && this.cursor) {
      this.held.x = this.cursor.x
      this.held.y = this.cursor.y
    }
    // When some are missing (kept, or one was never there), a new one drifts in from the side after a while.
    if (this.flies.length + (this.held ? 1 : 0) >= FLY.count) this.missingSince = null
    else {
      this.missingSince ??= this.t
      if (this.t - this.missingSince > FLY.refillMs / 1000) {
        this.missingSince = null
        this.spawn()
        this.flies[this.flies.length - 1]!.x = this.rand() < 0.5 ? b.x0 : b.x1
      }
    }
  }

  /** One camera frame of hands. */
  feed(hands: readonly Hand[]): FlyEvent[] {
    const h = hands.find((x) => x.points.length >= 21)
    if (!h) {
      // The hand went away. A held firefly flies off from where it was; nothing is kept by accident.
      const out = this.release(false)
      this.cursor = null
      this.closedFrames = this.openFrames = 0
      this.closed = false
      this.armed = false
      return out
    }
    const pose = classify(h)
    const closing = pose === 'fist' || pose === 'pinch'
    const p = sky(pose === 'pinch' ? pinchPoint(h) : palmCenter(h))
    return this.step(p.x, p.y, closing)
  }

  /** A mouse, finger or pen. Pressing is the same as closing a hand. */
  pointerDown(x: number, y: number): FlyEvent[] {
    // A press is its own arming: there is no "open hand" to wait for.
    this.armed = true
    this.closedFrames = FLY.settle
    this.openFrames = 0
    this.closed = false
    return this.step(x, y, true)
  }
  pointerMove(x: number, y: number): FlyEvent[] {
    return this.step(x, y, this.closed || this.held != null)
  }
  pointerUp(): FlyEvent[] {
    if (!this.cursor) return []
    this.openFrames = FLY.settle
    this.closedFrames = 0
    return this.step(this.cursor.x, this.cursor.y, false)
  }

  /** Lets go of whatever is held (camera stopped, place left). */
  reset(): FlyEvent[] {
    const out = this.release(false)
    this.cursor = null
    this.closedFrames = this.openFrames = 0
    this.closed = false
    this.armed = false
    return out
  }

  private step(x: number, y: number, closing: boolean): FlyEvent[] {
    const out: FlyEvent[] = []
    // What is held is where the hand is right now, so a release over the jar counts even if no frame was drawn in between.
    if (this.held) {
      this.held.x = x
      this.held.y = y
    }
    if (closing) {
      this.closedFrames++
      this.openFrames = 0
    } else {
      this.openFrames++
      this.closedFrames = 0
    }
    const wasClosed = this.closed
    if (!this.closed && this.closedFrames >= FLY.settle) this.closed = true
    if (this.closed && this.openFrames >= FLY.settle) this.closed = false
    this.cursor = { x, y, closed: this.closed }

    if (!this.closed && !closing) this.armed = true

    if (this.closed && !wasClosed) {
      // The moment of grabbing. Only a hand that was open a moment ago can grab, so a fist that wanders over a firefly does not.
      if (this.armed && !this.held) {
        let best: Fly | null = null
        let bd: number = FLY.reach
        for (const f of this.flies) {
          const d = screenDist(f.x, f.y, x, y, this.aspect)
          if (d <= bd) (best = f), (bd = d)
        }
        if (best) {
          this.flies = this.flies.filter((f) => f !== best)
          this.held = best
          out.push({ type: 'catch', id: best.id })
        } else out.push({ type: 'miss' })
      }
      this.armed = false
    } else if (!this.closed && wasClosed) {
      out.push(...this.release(true))
    }
    return out
  }

  /** Opens the hand: kept if it is over the jar, otherwise it flies off. */
  private release(allowKeep: boolean): FlyEvent[] {
    const f = this.held
    if (!f) return []
    this.held = null
    if (allowKeep && inJar(f.x, f.y, this.aspect)) return [{ type: 'keep', id: f.id }]
    this.flies.push(f)
    return [{ type: 'free', id: f.id, x: f.x, y: f.y }]
  }
}
