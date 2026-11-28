import { loadFileset, loadKit, loadModel } from './assets.ts'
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

export async function createHandTracker(mode: 'VIDEO' | 'IMAGE' = 'VIDEO', preferCPU = false): Promise<HandTracker> {
  const kit = await loadKit()
  performance.mark('li-hand-resolver-start')
  // Engine files and model bytes download in parallel and are shared with anything else that asked first.
  const [fileset, modelBytes] = await Promise.all([loadFileset(), loadModel('hand_landmarker.task')])
  performance.mark('li-hand-resolver-ready')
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
  }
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
