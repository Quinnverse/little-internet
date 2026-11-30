import type { Hand } from './types.ts'

/** The part of MediaPipe's HandLandmarkerResult that the app uses (also what a worker sends back). */
export type RawHands = {
  landmarks: readonly (readonly { x: number; y: number; z: number }[])[]
  handedness: readonly (readonly { score: number; categoryName: string }[])[]
}

/** MediaPipe result to the app's `Hand`. One place, so the main-thread and worker paths cannot drift apart. */
export function toHands(r: RawHands): Hand[] {
  return r.landmarks.map((pts, i) => ({
    points: pts.map((p) => ({ x: p.x, y: p.y, z: p.z })),
    score: r.handedness[i]?.[0]?.score ?? 0,
    handedness: (r.handedness[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right') as 'Left' | 'Right',
  }))
}
