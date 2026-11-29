import { approachOffset, assetForDecor, facingOf, INDOOR_K, seatOffset } from './assets.ts'
import type { DecorKind } from '../core/room.ts'

/**
 * Sitting down at home: the owner taps an armchair or a stool, walks to it, steps onto the seat, turns round the way the
 * furniture faces, and sits. Tapping the floor (or anything else that moves them) gets them up first.
 *
 * This file is only the order of events. It does not know about Three.js: the room gives it a `Body` to command, so the same
 * steps are tested without a GPU. Where the seat and the approach are comes from the asset registry (assets.ts), so a model
 * swapped in there changes where people sit and nothing here.
 */

export type SeatItem = { id: string; kind: DecorKind; x: number; z: number; rot: number }

export type Body = {
  moving(): boolean
  /** A route of cells is still being followed. */
  routing(): boolean
  goTo(x: number, z: number): void
  place(x: number, z: number): void
  /** Turn toward a heading by up to what `dt` allows. True once there. */
  turnToward(h: number, dt: number): boolean
  setPose(p: 'stand' | 'sit' | 'getup'): void
  /** Raise the body above the floor, easing there (a seat higher than the floor the clip was made for). */
  setLift(y: number): void
  /** How long a clip plays, in seconds, or undefined while the people have not loaded. */
  clipLength(name: string): number | undefined
  /** Start walking along cells to this one. False if there is no way there. */
  walkToCell(cx: number, cz: number): boolean
}

export type Phase = 'idle' | 'route' | 'slide' | 'step' | 'turn' | 'seated' | 'getup' | 'leave'

/** How long standing up takes when the clip is not there to ask (people not loaded, or reduced motion). */
const GETUP_FALLBACK = 0.9

/** The four neighbours of a cell, the one the furniture faces first. */
function neighbours(it: SeatItem): { x: number; z: number; front: boolean }[] {
  const a = (it.rot * Math.PI) / 2
  const fx = Math.round(Math.sin(a)), fz = Math.round(Math.cos(a))
  const rest = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, z]) => !(x === fx && z === fz))
  return [{ x: it.x + fx, z: it.z + fz, front: true }, ...rest.map(([x, z]) => ({ x: it.x + x!, z: it.z + z!, front: false }))]
}

/** The cell to walk to before sitting: in front of the furniture if that is free, otherwise the next free neighbour. */
export function approachCell(it: SeatItem, free: (x: number, z: number) => boolean): { x: number; z: number; front: boolean } | null {
  return neighbours(it).find((n) => free(n.x, n.z)) ?? null
}

/** Can anyone sit on this? Only what the registry gives a seat to. */
export const isSeat = (kind: DecorKind): boolean => !!assetForDecor(kind)?.seat

/**
 * Everything the controller needs to seat someone: where the seat is, how high, which way to face, and which cells to
 * come from (in order of preference). Furniture a player placed gets one from the registry; the desk chair, which is part
 * of the room, has its own.
 */
export type SeatSpec = {
  /** Changes when the furniture is moved, turned or replaced, so a seated person can tell it is not the same seat. */
  key: string
  seat: { x: number; z: number; y: number }
  heading: number
  /** The cell the furniture itself stands in. A route may cross it (the strip beside a narrow chair), though nobody could stand there. */
  own: { x: number; z: number }
  /**
   * `path` is what to walk after reaching the cell and before stepping onto the seat: the spot in front of it, or the way
   * round the furniture. The last point is also where they stand after getting up. Without one, the cell's middle is used.
   */
  approaches: { x: number; z: number; path?: { x: number; z: number }[] }[]
}

export function specForDecor(it: SeatItem): SeatSpec | null {
  const asset = assetForDecor(it.kind)
  const seat = asset ? seatOffset(asset, it.rot) : null
  const appr = asset ? approachOffset(asset, it.rot) : null
  if (!asset?.seat || !seat || !appr) return null
  return {
    key: `${it.kind}:${it.id}@${it.x},${it.z}r${it.rot}`,
    seat: { x: it.x + 0.5 + seat.x, z: it.z + 0.5 + seat.z, y: asset.seat.y * INDOOR_K },
    heading: facingOf(it.rot),
    own: { x: it.x, z: it.z },
    approaches: neighbours(it).map((n) => ({ x: n.x, z: n.z, path: n.front ? [{ x: it.x + 0.5 + appr.x, z: it.z + 0.5 + appr.z }] : undefined })),
  }
}

/**
 * The chair at the desk (a built-in: cell 1,1, centre 1.5,1.55, turned 0.25 from facing the desk). Its seat top is 0.54 m
 * (measured on the model); the sit clip puts the hips about 0.22 m up, so the body is lifted the difference. The backrest is
 * on the south side. The chair is 0.5 m wide in a 1 m cell, so there is a strip about 0.25 m wide on its east side, inside
 * cell 1,1 where a player cannot put furniture; the owner comes up that strip from cell 1,2 and steps in from the side.
 * Cell 2,1 beside it is also offered first, but players can put a lamp or a plant there, so the strip is the way that always
 * works. Cell 0,1 is walled in by the desk and the answering table, so it is not offered.
 */
export const DESK_SEAT: SeatSpec = {
  key: 'builtin:desk-chair',
  seat: { x: 1.5, z: 1.55, y: 0.32 },
  heading: Math.PI + 0.25,
  own: { x: 1, z: 1 },
  approaches: [
    { x: 2, z: 1, path: [{ x: 2.05, z: 1.55 }] },
    { x: 1, z: 2, path: [{ x: 1.9, z: 2.15 }, { x: 1.9, z: 1.55 }] },
  ],
}

/** The keys of every seat that exists in a room right now, so a person can be stood up if theirs is gone. */
export function seatKeys(items: SeatItem[]): Set<string> {
  const keys = new Set<string>([DESK_SEAT.key])
  for (const it of items) {
    const s = specForDecor(it)
    if (s) keys.add(s.key)
  }
  return keys
}

export class Seating {
  phase: Phase = 'idle'
  spec: SeatSpec | null = null
  private stand = { x: 0, z: 0 }
  private path: { x: number; z: number }[] = []
  private timer = 0
  private afterGetUp: (() => void) | null = null
  private onSeated: (() => void) | null = null
  private body: Body
  /** When true (reduced motion) nothing waits for an animation: steps happen one after another straight away. */
  private instant: boolean

  constructor(body: Body, reduceMotion: boolean) {
    this.body = body
    this.instant = reduceMotion
  }

  get active(): boolean {
    return this.phase !== 'idle'
  }
  get seated(): boolean {
    return this.phase === 'seated'
  }

  /**
   * Walk to this seat and sit on it. False if there is no way to reach it. `free` says which cells a person can stand in.
   * `then` runs once they are sitting (and never if they are stopped before that).
   */
  sit(spec: SeatSpec, free: (x: number, z: number) => boolean, then?: () => void): boolean {
    if (this.spec?.key === spec.key && this.active) {
      if (then) this.onSeated = this.seated ? (then(), null) : then
      return true
    }
    const clear = (a: SeatSpec['approaches'][number]) => free(a.x, a.z) && (a.path ?? []).every((p) => { const cx = Math.floor(p.x), cz = Math.floor(p.z); return (cx === spec.own.x && cz === spec.own.z) || free(cx, cz) })
    const way = spec.approaches.find((a) => clear(a) && this.body.walkToCell(a.x, a.z))
    if (!way) return false
    this.spec = spec
    this.path = [...(way.path ?? [{ x: way.x + 0.5, z: way.z + 0.5 }])]
    this.stand = this.path[this.path.length - 1]!
    this.afterGetUp = null
    this.onSeated = then ?? null
    this.body.setPose('stand')
    this.phase = 'route'
    return true
  }

  /** Stand up, then (optionally) carry on with something else. If not sitting yet, just stop. */
  release(then?: () => void): void {
    if (this.phase === 'idle') {
      then?.()
      return
    }
    if (this.phase === 'seated') {
      this.afterGetUp = then ?? null
      this.timer = this.instant ? 0 : (this.body.clipLength('sit-up') ?? GETUP_FALLBACK)
      this.body.setPose(this.instant ? 'stand' : 'getup')
      this.body.setLift(0)
      this.phase = 'getup'
      return
    }
    // Still walking to it, or standing on the seat before turning: nothing to get up from.
    this.stopNow()
    then?.()
  }

  /** Forget everything and stand where they are (the room is about to change). No animation, no callback. */
  stopNow(): void {
    this.body.setPose('stand')
    this.body.setLift(0)
    this.phase = 'idle'
    this.spec = null
    this.afterGetUp = null
    this.onSeated = null
  }

  /** The furniture was moved or taken away: stand them up at once. Returns the seat that went, if one did. */
  dropIf(exists: Set<string>): SeatSpec | null {
    const was = this.spec
    if (!was || this.phase === 'idle' || exists.has(was.key)) return null
    this.stopNow()
    return was
  }

  /** Where they stand after getting up. */
  get approachPoint(): { x: number; z: number } {
    return this.stand
  }

  tick(dt: number): void {
    const b = this.body
    const sp = this.spec
    switch (this.phase) {
      case 'route':
        if (!b.moving() && !b.routing()) this.phase = 'slide'
        break
      case 'slide':
        if (b.moving()) break
        if (this.path.length) {
          const next = this.path.shift()!
          b.goTo(next.x, next.z)
        } else if (sp) {
          b.goTo(sp.seat.x, sp.seat.z)
          this.phase = 'step'
        }
        break
      case 'step':
        if (!b.moving()) this.phase = 'turn'
        break
      case 'turn':
        if (sp && b.turnToward(sp.heading, dt)) {
          b.setPose('sit')
          b.setLift(sp.seat.y)
          this.phase = 'seated'
          const next = this.onSeated
          this.onSeated = null
          next?.()
        }
        break
      case 'getup':
        this.timer -= dt
        if (this.timer <= 0) {
          b.setPose('stand')
          b.goTo(this.stand.x, this.stand.z)
          this.phase = 'leave'
        }
        break
      case 'leave':
        if (!b.moving()) {
          this.phase = 'idle'
          this.spec = null
          const next = this.afterGetUp
          this.afterGetUp = null
          next?.()
        }
        break
      default:
        break
    }
  }
}
