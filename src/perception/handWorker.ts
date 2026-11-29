/**
 * The hand model in a classic worker (experiment, behind the `li-hand-worker` flag).
 *
 * The page sends the model bytes it already downloaded (so nothing is fetched twice), then ImageBitmap frames; this answers
 * with landmarks. It keeps no frame: each bitmap is closed as soon as it has been looked at. It never talks to the network
 * except for the WebAssembly files the page told it to use (same origin, normally already in the HTTP / service-worker cache).
 */
import type { FromWorker, ToWorker } from './workerProtocol.ts'
import { toHands, type RawHands } from './handResult.ts'

type Kit = typeof import('@mediapipe/tasks-vision')
type Landmarker = Awaited<ReturnType<Kit['HandLandmarker']['createFromOptions']>>

const scope = self as unknown as { postMessage(m: FromWorker): void; onmessage: ((e: MessageEvent<ToWorker>) => void) | null; close(): void }
const send = (m: FromWorker) => scope.postMessage(m)

let lm: Landmarker | null = null
let lastTs = -1

async function init(msg: Extract<ToWorker, { type: 'init' }>) {
  const kit = await import('@mediapipe/tasks-vision')
  const fileset = await kit.FilesetResolver.forVisionTasks(msg.wasmBase)
  const bytes = new Uint8Array(msg.model)
  const make = (delegate: 'GPU' | 'CPU') =>
    kit.HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: new Uint8Array(bytes), delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    })
  const t0 = performance.now()
  let delegate: 'GPU' | 'CPU' = msg.preferCPU ? 'CPU' : 'GPU'
  try {
    lm = await make(delegate)
  } catch (e) {
    if (msg.preferCPU) throw e
    delegate = 'CPU'
    lm = await make('CPU')
  }
  const graphMs = Math.round(performance.now() - t0)
  // Same warm-up as the main-thread tracker: two passes on a blank 64x64 frame, timed separately.
  const timings: number[] = []
  try {
    const blank = new OffscreenCanvas(64, 64)
    for (const ts of [1, 2]) {
      const t = performance.now()
      lm.detectForVideo(blank, (lastTs = ts))
      timings.push(Math.round(performance.now() - t))
    }
  } catch {
    /* a failed warm-up only means the first frame is slower */
  }
  send({ type: 'ready', delegate, graphMs, warmFirstMs: timings[0], warmSecondMs: timings[1] })
}

scope.onmessage = (e) => {
  const msg = e.data
  if (msg.type === 'init') {
    init(msg).catch((err) => send({ type: 'error', message: err instanceof Error ? err.message : String(err), fatal: true }))
  } else if (msg.type === 'frame') {
    const { seq, bitmap, ts } = msg
    try {
      if (!lm) throw new Error('hand model is not ready')
      const t0 = performance.now()
      const r = lm.detectForVideo(bitmap, (lastTs = Math.max(lastTs + 1, Math.round(ts))))
      send({ type: 'result', seq, hands: toHands(r as unknown as RawHands), inferMs: performance.now() - t0 })
    } catch (err) {
      send({ type: 'error', seq, message: err instanceof Error ? err.message : String(err), fatal: false })
    } finally {
      bitmap.close()
    }
  } else if (msg.type === 'close') {
    try {
      lm?.close()
    } catch {
      /* already closed */
    }
    lm = null
    scope.close()
  }
}
