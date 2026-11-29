import { loadFileset, loadKit, loadModel } from './assets.ts'
import { perfEvent } from './perfLog.ts'
import { Pool } from './pool.ts'
import type { Hand } from './types.ts'

/**
 * MediaPipe HandLandmarker, loaded only when the owner turns the camera on. The model and WebAssembly files are served
 * from this site (public/vision), so no third party sees the video or even learns that it is used.
 */
export type HandTracker = {
  detect: (source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement, timestampMs: number) => Hand[]
  /** 'GPU' or 'CPU': whichever MediaPipe could start. */
  delegate: 'GPU' | 'CPU'
  close: () => void
}

/**
 * How long a hand model stays loaded after the last camera that used it stopped. Long enough to turn hands off and on, or
 * walk from one place to another and use them there, without paying the start-up cost again; short enough that the memory
 * is given back if nobody comes back.
 */
export const HAND_IDLE_MS = 60_000

const pool = new Pool<HandTracker>(HAND_IDLE_MS)

/**
 * A hand tracker. Live video ones are shared: the first call builds it, later calls (while it is in use or shortly after)
 * get the same one at once. `close()` gives it back; it is really closed after `HAND_IDLE_MS` with nobody using it.
 */
export async function createHandTracker(mode: 'VIDEO' | 'IMAGE' = 'VIDEO', preferCPU = false): Promise<HandTracker> {
  if (mode !== 'VIDEO') return buildHandTracker(mode, preferCPU)
  const before = pool.size
  const key = `${mode}:${preferCPU}`
  const found = pool.state(key)
  const t0 = performance.now()
  const h = await pool.acquire(key, () => buildHandTracker(mode, preferCPU))
  perfEvent('tracker-acquired', { reused: found, ms: Math.round(performance.now() - t0), poolSize: pool.size })
  if (before > 0) performance.mark('li-hand-reused')
  const t = h.value
  return { delegate: t.delegate, detect: t.detect, close: h.release }
}

/** Closes every shared tracker that nobody is using right now (for tests and a "free memory" control). */
export const dropIdleHandTrackers = () => pool.drain()

async function buildHandTracker(mode: 'VIDEO' | 'IMAGE', preferCPU: boolean): Promise<HandTracker> {
  const tBuild = performance.now()
  perfEvent('tracker-build-start')
  const kit = await loadKit()
  performance.mark('li-hand-resolver-start')
  // Engine files and model bytes download in parallel and are shared with anything else that asked first.
  const [fileset, modelBytes] = await Promise.all([loadFileset(), loadModel('hand_landmarker.task')])
  performance.mark('li-hand-resolver-ready')
  perfEvent('tracker-inputs-ready', { ms: Math.round(performance.now() - tBuild) })
  const tGraph = performance.now()
  const make = (delegate: 'GPU' | 'CPU') =>
    kit.HandLandmarker.createFromOptions(fileset, {
      // A fresh view each time: a failed GPU attempt must not leave the CPU fallback without its model.
      baseOptions: { modelAssetBuffer: new Uint8Array(modelBytes), delegate },
      runningMode: mode,
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    })
  let delegate: 'GPU' | 'CPU' = preferCPU ? 'CPU' : 'GPU'
  let lm: Awaited<ReturnType<typeof make>>
  try {
    lm = await make(delegate)
  } catch (error) {
    if (preferCPU) throw error
    delegate = 'CPU'
    lm = await make('CPU')
  }
  performance.mark('li-hand-graph-ready',{detail:{delegate}})
  perfEvent('tracker-graph-ready', { delegate, ms: Math.round(performance.now() - tGraph) })
  let lastTs = -1
  if (mode === 'VIDEO') {
    // The first real inference pays for shader compilation and buffer allocation. Pay it on a blank frame now,
    // while the owner is still looking at "getting ready", not on their first wave.
    // Two passes, timed separately: the first one is the cold cost (code generation, buffers), the second is
    // what a frame costs once warm. The gap between them is what a warm-up can and cannot hide.
    const timings: number[] = []
    try {
      const blank = document.createElement('canvas')
      blank.width = blank.height = 64
      for (const ts of [1, 2]) {
        const t = performance.now()
        lm.detectForVideo(blank, (lastTs = ts))
        timings.push(Math.round(performance.now() - t))
      }
    } catch {
      /* a failed warm-up only means the first frame is slower */
    }
    performance.mark('li-hand-warm', { detail: { firstMs: timings[0], secondMs: timings[1] } })
    perfEvent('tracker-warm', { firstMs: timings[0], secondMs: timings[1] })
  }
  perfEvent('tracker-built', { delegate, totalMs: Math.round(performance.now() - tBuild) })
  return {
    delegate,
    detect(source, ts) {
      const r = mode === 'VIDEO' ? lm.detectForVideo(source as HTMLVideoElement, (lastTs = Math.max(lastTs + 1, Math.round(ts)))) : lm.detect(source as HTMLImageElement)
      return r.landmarks.map((pts, i) => ({
        points: pts.map((p) => ({ x: p.x, y: p.y, z: p.z })),
        score: r.handedness[i]?.[0]?.score ?? 0,
        handedness: (r.handedness[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right') as 'Left' | 'Right',
      }))
    },
    close: () => lm.close(),
  }
}
