import type { HandTracker } from './tracker.ts'
import type { Hand } from './types.ts'

/**
 * The hand tracker as the camera loop sees it when inference may happen elsewhere (a worker) or here.
 * `detect` answers with the hands, or `null` when this frame was skipped on purpose (the worker was still busy with the
 * previous one: latest frame wins, nothing is queued). It REJECTS only when the tracker is broken for good (worker crashed,
 * hung or could not start); the caller then switches to the main-thread tracker and keeps the camera running.
 */
export type AsyncHandTracker = {
  readonly kind: 'main' | 'worker'
  readonly delegate: 'GPU' | 'CPU'
  /** A frame is in flight (always false for the main-thread tracker, which answers at once). */
  readonly busy: boolean
  detect(video: HTMLVideoElement, timestampMs: number): Promise<Hand[] | null>
  /** Give it back (a pooled tracker stays warm for a while). */
  close(): void
  /** It failed: do not hand it to anyone else. */
  discard(): void
}

/** The existing synchronous tracker behind the async interface. Same work, same thread, same result. */
export function mainAsyncTracker(t: HandTracker): AsyncHandTracker {
  return {
    kind: 'main',
    delegate: t.delegate,
    busy: false,
    detect: (video, ts) => {
      try {
        return Promise.resolve(t.detect(video, ts))
      } catch (e) {
        return Promise.reject(e)
      }
    },
    close: () => t.close(),
    discard: () => t.close(),
  }
}
