/**
 * "Latest frame wins" for a single consumer that is slower than the camera.
 *
 * At most ONE frame is ever in flight and none is ever queued. While the consumer is busy the caller does not
 * capture anything (it asks `tryBegin()`, gets `null`, and counts a skipped frame); the next frame it captures after
 * the consumer is free is therefore the newest one there is, never an older one that waited in line. A result that
 * comes back for any frame other than the one in flight (a late answer after a reset or a timeout) is ignored.
 *
 * Pure: the clock is injected so the time-out can be tested without waiting.
 */
export class FrameGate {
  private seq = 0
  private inFlight = 0
  private startedAt = 0
  readonly stats = { begun: 0, skippedBusy: 0, completed: 0, stale: 0, timedOut: 0 }

  private readonly now: () => number
  /** A frame in flight for longer than this is treated as lost (the worker is hung). */
  readonly timeoutMs: number

  constructor(now: () => number, timeoutMs: number) {
    this.now = now
    this.timeoutMs = timeoutMs
  }

  get busy(): boolean {
    return this.inFlight !== 0
  }

  /** The sequence number of the frame now allowed to go, or `null` when one is already in flight (the caller skips). */
  tryBegin(): number | null {
    if (this.inFlight) {
      this.stats.skippedBusy++
      return null
    }
    this.inFlight = ++this.seq
    this.startedAt = this.now()
    this.stats.begun++
    return this.inFlight
  }

  /** The consumer answered for `seq`. True when that was the frame in flight; false (and counted) when it was stale. */
  end(seq: number): boolean {
    if (seq !== this.inFlight) {
      this.stats.stale++
      return false
    }
    this.inFlight = 0
    this.stats.completed++
    return true
  }

  /** Whether the frame in flight has been out longer than `timeoutMs`. */
  expired(): boolean {
    return this.inFlight !== 0 && this.now() - this.startedAt > this.timeoutMs
  }

  /** How long the frame in flight has been out (0 when idle). */
  age(): number {
    return this.inFlight ? this.now() - this.startedAt : 0
  }

  /** Gives up on the frame in flight (timeout, crash). Its late answer, if any, will count as stale. */
  abandon(): void {
    if (this.inFlight) this.stats.timedOut++
    this.inFlight = 0
  }
}
