import { percentile } from './perfLog.ts'

/**
 * How often the hand model should look at the camera, decided from what is measured while it runs.
 *
 * Levels are inference intervals (50 ms is about 20 per second, 400 ms about 2.5). Two signals push the level up (slower):
 *  - the worker's round trip for a frame (send, infer, answer) is longer than `budgetRatio` of the current interval, so
 *    asking more often cannot be answered anyway and only burns battery;
 *  - the page itself is not keeping up: the 95th percentile gap between animation frames is above `busyGapMs`.
 * It only goes back down (faster) after a long calm stretch, one level at a time, and each time it has to go slower again
 * soon after going faster, the next wait is doubled (up to 8x), so it cannot flap.
 * "Low power" is a floor chosen by the person: the level never goes below `lowPowerLevel`.
 *
 * The numbers are defaults chosen by reasoning and by the sandbox runs in docs/v8/PERF.md. They are NOT tuned on a phone.
 * Pure: no timers, no DOM; the clock is injected.
 */
export type RateConfig = {
  levelsMs: readonly number[]
  lowPowerLevel: number
  /** Round-trip samples needed before a decision. */
  minRtt: number
  rttWindow: number
  budgetRatio: number
  /** To go faster, p95 round trip must be under this share of the faster level's interval. */
  upgradeRatio: number
  /** Calm samples needed before going faster (times the back-off). */
  upgradeStreak: number
  cooldownMs: number
  gapWindow: number
  minGaps: number
  busyGapMs: number
  /** Going slower within this time of going faster counts as flapping. */
  flapMs: number
}

export const DEFAULT_RATE: RateConfig = {
  /** 33 ms is about 30 looks a second; slow devices back off from here. */
  levelsMs: [33, 50, 80, 130, 200, 400],
  lowPowerLevel: 3,
  minRtt: 8,
  rttWindow: 12,
  budgetRatio: 0.8,
  upgradeRatio: 0.5,
  upgradeStreak: 30,
  cooldownMs: 5000,
  gapWindow: 30,
  minGaps: 20,
  busyGapMs: 50,
  flapMs: 10_000,
}

export class RateController {
  private lvl = 0
  private rtts: number[] = []
  private gaps: number[] = []
  private lastChange = 0
  private calm = 0
  private backoff = 1
  private lastUp = Number.NEGATIVE_INFINITY
  private low = false
  readonly changes: { at: number; from: number; to: number; why: string }[] = []

  private readonly now: () => number
  private readonly cfg: RateConfig

  constructor(now: () => number, cfg: RateConfig = DEFAULT_RATE, lowPower = false) {
    this.now = now
    this.cfg = cfg
    this.lastChange = now()
    this.setLowPower(lowPower)
  }

  get level(): number {
    return this.lvl
  }

  get intervalMs(): number {
    return this.cfg.levelsMs[this.lvl]!
  }

  get lowPower(): boolean {
    return this.low
  }

  setLowPower(on: boolean): void {
    this.low = on
    if (on && this.lvl < this.cfg.lowPowerLevel) this.move(this.cfg.lowPowerLevel, 'low-power on')
    // Turning it off does not speed up at once: the normal calm-stretch rule brings it back.
  }

  /** The gap in ms between two animation frames of the page (main-thread health). */
  recordMainFrame(gapMs: number): void {
    this.gaps.push(gapMs)
    if (this.gaps.length > this.cfg.gapWindow) this.gaps.shift()
  }

  /** A frame came back from the worker after `roundTripMs`. */
  recordRoundTrip(roundTripMs: number): void {
    this.rtts.push(roundTripMs)
    if (this.rtts.length > this.cfg.rttWindow) this.rtts.shift()
    this.calm++
    this.decide()
  }

  /** Forget measurements (a new session or a new worker). The level is kept. */
  resetMeasurements(): void {
    this.rtts = []
    this.gaps = []
    this.calm = 0
  }

  private pageBusy(): boolean {
    return this.gaps.length >= this.cfg.minGaps && percentile(this.gaps, 95) > this.cfg.busyGapMs
  }

  private decide(): void {
    const c = this.cfg
    const t = this.now()
    const last = c.levelsMs.length - 1
    const p95 = this.rtts.length >= c.minRtt ? percentile(this.rtts, 95) : Number.NaN
    const slow = p95 > c.budgetRatio * this.intervalMs
    const busy = this.pageBusy()
    if ((slow || busy) && this.lvl < last && t - this.lastChange >= c.cooldownMs / 5) {
      if (t - this.lastUp < c.flapMs) this.backoff = Math.min(8, this.backoff * 2)
      // Over budget: jump straight to the first level that fits the measured round trip (at least one step).
      let to = this.lvl + 1
      if (slow) while (to < last && p95 > c.budgetRatio * c.levelsMs[to]!) to++
      this.move(to, slow ? 'round trip over budget' : 'page busy')
      return
    }
    if (slow || busy) {
      this.calm = 0
      return
    }
    const floor = this.low ? c.lowPowerLevel : 0
    if (this.lvl > floor && this.rtts.length >= c.minRtt && this.calm >= c.upgradeStreak * this.backoff && t - this.lastChange >= c.cooldownMs) {
      const faster = c.levelsMs[this.lvl - 1]!
      if (p95 < c.upgradeRatio * faster) {
        this.lastUp = t
        this.move(this.lvl - 1, 'calm')
        return
      }
    }
    if (this.backoff > 1 && t - this.lastUp > 6 * c.flapMs) this.backoff = 1
  }

  private move(to: number, why: string): void {
    this.changes.push({ at: this.now(), from: this.lvl, to, why })
    this.lvl = to
    this.lastChange = this.now()
    this.rtts = []
    this.calm = 0
  }
}
