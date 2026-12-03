/**
 * The numbers behind how Star Hill feels, kept pure so they can be tested without WebGL.
 * NightSky draws; this file decides how much, how fast and how long.
 */
const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))
const smooth = (t: number) => t * t * (3 - 2 * t)

/** Distance covered in `dur` seconds by something launched at speed 1 and slowed by `drag` (the sky's exp(-6*drag*t) damping). */
export function rocketReach(dur: number, drag: number): number {
  const d = Math.max(0, Number.isFinite(dur) ? dur : 0)
  const k = 6 * Math.max(0, drag)
  return k < 1e-6 ? d : (1 - Math.exp(-k * d)) / k
}

/** The starting speed that makes a decelerating rocket arrive exactly `distance` away after `dur` seconds. */
export function rocketSpeedFor(distance: number, dur: number, drag: number): number {
  const r = rocketReach(Math.max(1e-3, dur), drag)
  return (Number.isFinite(distance) ? distance : 0) / r
}

export type Swirl = {
  /** Light pulled in per call. */
  inflow: number
  /** Radius the inflow starts from, in metres. */
  inflowRadius: number
  /** Sideways speed at the start of the inflow (it spirals in). */
  spin: number
  /** Pull toward the palm; bigger is faster. */
  pull: number
  /** The orbiting ring: how many motes and how big a circle. */
  ringCount: number
  ringRadius: number
  ringSpeed: number
  /** 0..1 how white the core is. */
  whiten: number
  /** Eased level 0..1. */
  eased: number
}

/** What a held fist looks like at a given charge. Monotonic in the level; smaller and calmer when motion is reduced. */
export function swirlFor(level: number, reduced: boolean): Swirl {
  const e = smooth(clamp01(level))
  return {
    inflow: reduced ? 2 : 2 + Math.round(e * 8),
    inflowRadius: 1.6 - e * 0.8,
    spin: 1.2 + e * 2.2,
    pull: 38 + e * 60,
    ringCount: reduced ? 0 : 5 + Math.round(e * 13),
    ringRadius: 0.38 + e * 0.55,
    ringSpeed: 2 + e * 4,
    whiten: e,
    eased: e,
  }
}

/** The outline of the heart (the classic parametric one), starting at the notch between the lobes and going once around. */
export function heartOutline(steps: number): { x: number; y: number }[] {
  const n = Math.max(8, Math.floor(steps))
  const out: { x: number; y: number }[] = []
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    out.push({ x: 16 * Math.sin(t) ** 3, y: 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) })
  }
  return out
}

/** When (seconds after the heart is made) each outline point appears, so the heart draws itself. */
export function heartSchedule(steps: number, reduced: boolean): number[] {
  const n = Math.max(8, Math.floor(steps))
  const total = reduced ? 0.2 : 0.8
  return Array.from({ length: n }, (_, i) => (i / n) * total)
}
