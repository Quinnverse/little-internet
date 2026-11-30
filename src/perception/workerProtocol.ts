import type { Hand } from './types.ts'

/** Messages between the page and the hand worker. Frames and landmarks only; nothing is stored in the worker. */
export type ToWorker =
  | { type: 'init'; wasmBase: string; model: ArrayBuffer; preferCPU: boolean }
  | { type: 'frame'; seq: number; bitmap: ImageBitmap; ts: number }
  | { type: 'close' }

export type FromWorker =
  | { type: 'ready'; delegate: 'GPU' | 'CPU'; graphMs: number; warmFirstMs: number | undefined; warmSecondMs: number | undefined }
  | { type: 'result'; seq: number; hands: Hand[]; inferMs: number }
  | { type: 'error'; seq?: number; message: string; fatal: boolean }

/** The few members of `Worker` the tracker uses, so tests can pass a fake. */
export type WorkerLike = {
  postMessage(message: unknown, transfer?: Transferable[]): void
  terminate(): void
  onmessage: ((e: { data: FromWorker }) => void) | null
  onerror: ((e: { message?: string }) => void) | null
  onmessageerror: ((e: unknown) => void) | null
}
