import { cellsOf, footprintCentre, type DecorKind } from '../core/room.ts'
import { approachOffset, assetForDecor, facingOf, INDOOR_K, seatOffset } from './assets.ts'
import type { Pose } from './people.ts'

/**
 * Using a piece of furniture: the owner walks to it, takes up the position it wants (sitting, lying down, standing at it),
 * does the thing, and gets out again. One flow for every piece, so a new piece is a new `Spot` and no new logic:
 *
 *   choose → route (cells) → walk to the anchor → step on → turn to face → get in → active → get out → leave → free
 *
 * It does not know about Three.js. The room gives it a `Body` to command and a function that says which cells can be stood
 * in, so the order of events is tested without a GPU. Where a spot is, how high, which way it faces and where to come from
 * is data (the asset registry for placed furniture, `DESK_SPOT` and friends for the room's own).
 */

/** What a spot asks of the body. `sit`, `lie` and `floor` hold until released; `use`, `pickup` and `interact` end on their own. */
export type Doing = 'sit' | 'lie' | 'floor' | 'use' | 'pickup' | 'interact'

/** The pose while holding, and the pose while getting out (undefined: nothing to wait for). */
const HOLD: Record<Doing, Pose> = { sit: 'sit', lie: 'lie', floor: 'floor', use: 'use', pickup: 'pickup', interact: 'interact' }
const OUT: Partial<Record<Doing, Pose>> = { sit: 'getup', lie: 'lieup', floor: 'floorup' }
/** Long-held poses stay until the player moves; the rest play once and finish. */
export const holds = (d: Doing): boolean => d === 'sit' || d === 'lie' || d === 'floor'

export type Body = {
  moving(): boolean
  /** A route of cells is still being followed. */
  routing(): boolean
  goTo(x: number, z: number): void
  place(x: number, z: number): void
  /** Turn toward a heading by up to what `dt` allows. True once there. */
  turnToward(h: number, dt: number): boolean
  setPose(p: Pose): void
  /** The one-shot pose has finished playing (true at once when there is nothing to wait for, or motion is reduced). */
  poseDone(): boolean
  /** Raise the body above the floor, easing there (a seat higher than the floor the clip was made for). */
  setLift(y: number): void
  /** How long a clip plays, in seconds, or undefined while the people have not loaded. */
  clipLength(name: string): number | undefined
  /** Start walking along cells to this one. False if there is no way there. */
  walkToCell(cx: number, cz: number): boolean
}

export type Approach = {
  x: number
  z: number
  /**
   * What to walk after reaching the cell and before stepping onto the spot: the spot in front of it, or the way round the
   * furniture. The last point is also where they stand after getting out. Without one, the cell's middle is used.
   */
  path?: { x: number; z: number }[]
}

export type Spot = {
  /** Changes when the furniture is moved, turned or replaced, so a person can tell it is not the same spot. */
  key: string
  doing: Doing
  at: { x: number; z: number; y: number }
  heading: number
  /** The cell the furniture itself stands in. A route may cross it (the strip beside a narrow chair), though nobody could stand there. */
  own: { x: number; z: number }
  /** Every cell the furniture covers, when it covers more than one. The walk may cross them (a bed has a free side to step in from). */
  cells?: { x: number; z: number }[]
  approaches: Approach[]
}

export type Phase = 'idle' | 'route' | 'walk' | 'step' | 'turn' | 'entering' | 'active' | 'leaving' | 'leave'

/** How long getting out takes when the clip is not there to ask (people not loaded, or reduced motion). */
const OUT_FALLBACK = 0.9
const IN_FALLBACK = 0.8

export type GoResult = { ok: true } | { ok: false; why: 'nowhere' | 'blocked' }

/** The four neighbours of a cell, the one the furniture faces first. */
export function neighbours(it: { x: number; z: number; rot: number }): { x: number; z: number; front: boolean }[] {
  const a = (it.rot * Math.PI) / 2
  const fx = Math.round(Math.sin(a)), fz = Math.round(Math.cos(a))
  const rest = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, z]) => !(x === fx && z === fz))
  return [{ x: it.x + fx, z: it.z + fz, front: true }, ...rest.map(([x, z]) => ({ x: it.x + x!, z: it.z + z!, front: false }))]
}

export type PlacedItem = { id: string; kind: DecorKind; x: number; z: number; rot: number }

/** The spot for a placed piece of furniture, from the registry. Null if nobody can use it. */
export function spotForDecor(it: PlacedItem): Spot | null {
  const asset = assetForDecor(it.kind)
  const seat = asset ? seatOffset(asset, it.rot) : null
  const appr = asset ? approachOffset(asset, it.rot) : null
  if (!asset?.seat || !seat || !appr) return null
  const doing: Doing = asset.use ?? 'sit'
  // The model stands on the middle of what it covers, so its anchors are measured from there.
  const c = footprintCentre(it)
  const own = cellsOf(it)
  const covered = new Set(own.map((k) => `${k.x},${k.z}`))
  // Ways in: every free cell next to any cell the piece covers, the front one of the anchor first for single cells. The walk
  // ends at the model's own approach point for the first of them, and at the cell's middle for the rest.
  const ring = new Map<string, { x: number; z: number; front: boolean }>()
  for (const k of own) for (const n of neighbours({ x: k.x, z: k.z, rot: it.rot })) if (!covered.has(`${n.x},${n.z}`)) {
    const key = `${n.x},${n.z}`
    const prev = ring.get(key)
    if (!prev || n.front) ring.set(key, n)
  }
  const ax = c.x + appr.x, az = c.z + appr.z
  const approaches = [...ring.values()]
    .sort((a, b) => Number(b.front) - Number(a.front) || Math.hypot(a.x + 0.5 - ax, a.z + 0.5 - az) - Math.hypot(b.x + 0.5 - ax, b.z + 0.5 - az))
    .map((n) => ({ x: n.x, z: n.z, path: n.front && Math.floor(ax) === n.x && Math.floor(az) === n.z ? [{ x: ax, z: az }] : undefined }))
  return {
    key: `${it.kind}:${it.id}@${it.x},${it.z}r${it.rot}`,
    doing,
    at: { x: c.x + seat.x, z: c.z + seat.z, y: asset.seat.y * INDOOR_K },
    heading: facingOf(it.rot),
    own: { x: it.x, z: it.z },
    cells: own,
    approaches,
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
export const DESK_SPOT: Spot = {
  key: 'builtin:desk-chair',
  doing: 'sit',
  at: { x: 1.5, z: 1.55, y: 0.32 },
  heading: Math.PI + 0.25,
  own: { x: 1, z: 1 },
  approaches: [
    { x: 2, z: 1, path: [{ x: 2.05, z: 1.55 }] },
    { x: 1, z: 2, path: [{ x: 1.9, z: 2.15 }, { x: 1.9, z: 1.55 }] },
  ],
}

/** The keys of every spot that exists in a room right now, so a person can be stood up if theirs is gone. */
export function spotKeys(items: PlacedItem[], builtin: Spot[] = BUILTIN_SPOTS): Set<string> {
  const keys = new Set<string>(builtin.map((s) => s.key))
  for (const it of items) {
    const s = spotForDecor(it)
    if (s) keys.add(s.key)
  }
  return keys
}

/** The room's own furniture that can be used. Grows as pieces are given spots (bed, sofa, wardrobe, ...). */
/**
 * Where the owner stands to use the room's own furniture. The cells are the built-ins in `RESERVED_CELLS`; north is -z, so a
 * heading of π faces the back wall. Each is a one-shot: the clip plays, then the thing opens.
 */
export const SHELF_SPOT: Spot = {
  key: 'builtin:shelf',
  doing: 'pickup',
  at: { x: 4.95, z: 1.2, y: 0 },
  heading: Math.PI,
  own: { x: 5, z: 0 },
  approaches: [{ x: 5, z: 1 }, { x: 4, z: 1 }],
}
export const RECORDS_SPOT: Spot = {
  key: 'builtin:records',
  doing: 'interact',
  at: { x: 2.95, z: 1.2, y: 0 },
  heading: Math.PI,
  own: { x: 3, z: 0 },
  approaches: [{ x: 3, z: 1 }, { x: 2, z: 1 }],
}
/** The answering machine is on the little table in cell 0,2: stand east of it and face it (heading -π/2 is west). */
export const VOICE_SPOT: Spot = {
  key: 'builtin:voice',
  doing: 'interact',
  at: { x: 1.3, z: 2.45, y: 0 },
  heading: -Math.PI / 2,
  own: { x: 0, z: 2 },
  approaches: [{ x: 1, z: 2 }, { x: 1, z: 3 }],
}

/** Which of the room's own pieces send the owner somewhere before they open. The desk serves the computer and the diary. */
export const HOTSPOT_SPOTS: Record<string, Spot> = { computer: DESK_SPOT, diary: DESK_SPOT, shelf: SHELF_SPOT, records: RECORDS_SPOT, voice: VOICE_SPOT }

export const BUILTIN_SPOTS: Spot[] = [DESK_SPOT, SHELF_SPOT, RECORDS_SPOT, VOICE_SPOT]

export class Interaction {
  phase: Phase = 'idle'
  spot: Spot | null = null
  private stand = { x: 0, z: 0 }
  private path: { x: number; z: number }[] = []
  private timer = 0
  private after: (() => void) | null = null
  private onActive: (() => void) | null = null
  /** For a one-shot (take a book, press play): runs once the clip has played, and keeps them standing there instead of walking off. */
  private onDone: (() => void) | null = null
  private played = false
  private body: Body
  /** When true (reduced motion) nothing waits for an animation: steps happen one after another straight away. */
  private instant: boolean

  constructor(body: Body, reduceMotion: boolean) {
    this.body = body
    this.instant = reduceMotion
  }

  get busy(): boolean {
    return this.phase !== 'idle'
  }
  /** In position and doing it (sitting, lying, or in the middle of a one-shot). */
  get active(): boolean {
    return this.phase === 'active'
  }

  /**
   * Walk to this spot and take it up. `free` says which cells a person can stand in. `then` runs once they are in position
   * (and never if they are stopped before that). If there is no way to reach it the result says why, so the room can answer
   * the tap instead of ignoring it.
   */
  go(spot: Spot, free: (x: number, z: number) => boolean, then?: () => void): GoResult {
    if (this.spot?.key === spot.key && this.busy) {
      if (this.active && then) then()
      else if (then) this.hook(spot, then)
      return { ok: true }
    }
    const mine = (cx: number, cz: number) => (cx === spot.own.x && cz === spot.own.z) || !!spot.cells?.some((c) => c.x === cx && c.z === cz)
    const clear = (a: Approach) => free(a.x, a.z) && (a.path ?? []).every((p) => { const cx = Math.floor(p.x), cz = Math.floor(p.z); return mine(cx, cz) || free(cx, cz) })
    const open = spot.approaches.filter(clear)
    if (!open.length) return { ok: false, why: 'blocked' }
    const way = open.find((a) => this.body.walkToCell(a.x, a.z))
    if (!way) return { ok: false, why: 'nowhere' }
    this.spot = spot
    this.path = [...(way.path ?? [{ x: way.x + 0.5, z: way.z + 0.5 }])]
    this.stand = this.path[this.path.length - 1]!
    this.after = null
    this.onActive = null
    this.onDone = null
    this.played = false
    if (then) this.hook(spot, then)
    this.body.setPose('stand')
    this.phase = 'route'
    return { ok: true }
  }

  /** A long-held spot calls back once they are in it; a one-shot calls back once its clip has finished. */
  private hook(spot: Spot, then: () => void): void {
    if (holds(spot.doing)) this.onActive = then
    else this.onDone = then
  }

  /**
   * Get out, then (optionally) carry on with something else. Not in position yet: just stop. Works from any phase, so
   * "the player tapped somewhere else" and "the furniture was taken away" are the same path.
   */
  release(then?: () => void): void {
    if (this.phase === 'idle') {
      then?.()
      return
    }
    const sp = this.spot
    const out = sp ? OUT[sp.doing] : undefined
    if (this.phase === 'active' && sp && out) {
      this.after = then ?? null
      this.timer = this.instant ? 0 : (this.body.clipLength(CLIP_OUT[out] ?? '') ?? OUT_FALLBACK)
      this.body.setPose(this.instant ? 'stand' : out)
      this.body.setLift(0)
      this.phase = 'leaving'
      return
    }
    // Still on the way, or a one-shot that is not worth waiting for: nothing to get out of.
    this.stopNow()
    then?.()
  }

  /** Forget everything and stand where they are (the room is about to change). No animation, no callback. */
  stopNow(): void {
    this.body.setPose('stand')
    this.body.setLift(0)
    this.phase = 'idle'
    this.spot = null
    this.after = null
    this.onActive = null
    this.onDone = null
    this.played = false
  }

  /** The furniture was moved or taken away: stand them up at once. Returns the spot that went, if one did. */
  dropIf(exists: Set<string>): Spot | null {
    const was = this.spot
    if (!was || this.phase === 'idle' || exists.has(was.key)) return null
    this.stopNow()
    return was
  }

  /** Where they stand after getting out. */
  get approachPoint(): { x: number; z: number } {
    return this.stand
  }

  tick(dt: number): void {
    const b = this.body
    const sp = this.spot
    switch (this.phase) {
      case 'route':
        if (!b.moving() && !b.routing()) this.phase = 'walk'
        break
      case 'walk':
        if (b.moving()) break
        if (this.path.length) {
          const next = this.path.shift()!
          b.goTo(next.x, next.z)
        } else if (sp) {
          b.goTo(sp.at.x, sp.at.z)
          this.phase = 'step'
        }
        break
      case 'step':
        if (!b.moving()) this.phase = 'turn'
        break
      case 'turn':
        if (sp && b.turnToward(sp.heading, dt)) {
          b.setPose(HOLD[sp.doing])
          b.setLift(sp.doing === 'sit' || sp.doing === 'lie' || sp.doing === 'floor' ? sp.at.y : 0)
          // Sitting, lying and getting down have a way in to wait for. A one-shot is itself the action: it is waited for while active.
          this.timer = this.instant || !holds(sp.doing) ? 0 : (b.clipLength(CLIP_IN[sp.doing] ?? '') ?? IN_FALLBACK)
          this.phase = 'entering'
        }
        break
      case 'entering':
        // The way in plays before the thing is "on": a person who has not finished sitting is not yet seated.
        this.timer -= dt
        if (this.timer <= 0) {
          this.phase = 'active'
          const next = this.onActive
          this.onActive = null
          next?.()
        }
        break
      case 'active':
        // A one-shot (use, pick up, interact) ends once its clip has played. If something is waiting for it (a panel to open),
        // they stay standing there until that is put away; otherwise they are free at once.
        if (sp && !holds(sp.doing) && !this.played && b.poseDone()) {
          this.played = true
          b.setPose('stand')
          const next = this.onDone
          this.onDone = null
          if (next) next()
          else this.release()
        }
        break
      case 'leaving':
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
          this.spot = null
          const next = this.after
          this.after = null
          next?.()
        }
        break
      default:
        break
    }
  }
}

/** The clip that plays on the way in and the way out of each long-held pose, for timing. */
const CLIP_IN: Partial<Record<Doing, string>> = { sit: 'sit-down', lie: 'lie-down', floor: 'floor-down' }
const CLIP_OUT: Partial<Record<Pose, string>> = { getup: 'sit-up', lieup: 'lie-up', floorup: 'floor-up' }
