import { approachOffset, assetForDecor, facingOf, seatOffset } from './assets.ts'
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

export class Seating {
  phase: Phase = 'idle'
  item: SeatItem | null = null
  private seat = { x: 0, z: 0 }
  private approach = { x: 0, z: 0 }
  private heading = 0
  private timer = 0
  private afterGetUp: (() => void) | null = null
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
   * Walk to this piece of furniture and sit on it. False if it cannot be sat on or there is no way to reach it.
   * `free` says which cells a person can stand in.
   */
  sit(it: SeatItem, free: (x: number, z: number) => boolean): boolean {
    const asset = assetForDecor(it.kind)
    const seat = asset ? seatOffset(asset, it.rot) : null
    const appr = asset ? approachOffset(asset, it.rot) : null
    if (!asset || !seat || !appr) return false
    if (this.item?.id === it.id && this.active) return true
    const cell = approachCell(it, free)
    if (!cell || !this.body.walkToCell(cell.x, cell.z)) return false
    this.item = it
    this.seat = { x: it.x + 0.5 + seat.x, z: it.z + 0.5 + seat.z }
    // Coming from the side there is no front to stand in: go straight to the seat from where the walk ends.
    this.approach = cell.front ? { x: it.x + 0.5 + appr.x, z: it.z + 0.5 + appr.z } : { x: cell.x + 0.5, z: cell.z + 0.5 }
    this.heading = facingOf(it.rot)
    this.afterGetUp = null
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
      this.phase = 'getup'
      return
    }
    // Still walking to it, or standing on the seat before turning: nothing to get up from.
    this.body.setPose('stand')
    this.phase = 'idle'
    this.item = null
    then?.()
  }

  /** Forget everything and stand where they are (the room is about to change). No animation, no callback. */
  stopNow(): void {
    this.body.setPose('stand')
    this.phase = 'idle'
    this.item = null
    this.afterGetUp = null
  }

  /** The furniture was moved or taken away while someone sat on it: stand them up at once. */
  dropIf(items: SeatItem[]): SeatItem | null {
    const was = this.item
    if (!was || this.phase === 'idle') return null
    const still = items.find((i) => i.id === was.id && i.x === was.x && i.z === was.z && i.rot === was.rot && i.kind === was.kind)
    if (still) return null
    this.stopNow()
    return was
  }

  /** Where they stand after getting up: the approach point. */
  get approachPoint(): { x: number; z: number } {
    return this.approach
  }

  tick(dt: number): void {
    const b = this.body
    switch (this.phase) {
      case 'route':
        if (!b.moving() && !b.routing()) {
          b.goTo(this.approach.x, this.approach.z)
          this.phase = 'slide'
        }
        break
      case 'slide':
        if (!b.moving()) {
          b.goTo(this.seat.x, this.seat.z)
          this.phase = 'step'
        }
        break
      case 'step':
        if (!b.moving()) this.phase = 'turn'
        break
      case 'turn':
        if (b.turnToward(this.heading, dt)) {
          b.setPose('sit')
          this.phase = 'seated'
        }
        break
      case 'getup':
        this.timer -= dt
        if (this.timer <= 0) {
          b.setPose('stand')
          b.goTo(this.approach.x, this.approach.z)
          this.phase = 'leave'
        }
        break
      case 'leave':
        if (!b.moving()) {
          this.phase = 'idle'
          this.item = null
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
