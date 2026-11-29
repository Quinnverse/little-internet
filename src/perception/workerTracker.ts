import type { AsyncHandTracker } from './asyncTracker.ts'
import { FrameGate } from './frameGate.ts'
import { perfCount, perfEvent, perfSample } from './perfLog.ts'
import { Pool } from './pool.ts'
import type { Hand } from './types.ts'
import type { FromWorker, ToWorker, WorkerLike } from './workerProtocol.ts'

/** The worker's whole start (engine, model, graph, warm-up). A hung start must not leave the camera on "getting ready" forever. */
export const WORKER_INIT_TIMEOUT_MS = 90_000
/** One frame that has been out this long means the worker is hung. Generous: a software-GL sandbox needed up to 13 s per frame. */
export const WORKER_FRAME_TIMEOUT_MS = 20_000
/** Frames that failed one by one (not a crash) before the worker is given up on. */
const MAX_FRAME_ERRORS = 3

export type WorkerDeps = {
  makeWorker: () => WorkerLike
  loadModel: () => Promise<Uint8Array>
  wasmBase: () => string
  capture: (video: HTMLVideoElement) => Promise<ImageBitmap>
  now: () => number
  initTimeoutMs?: number
  frameTimeoutMs?: number
}

type Waiter = { seq: number; resolve: (h: Hand[] | null) => void; reject: (e: Error) => void; sentAt: number; timer: ReturnType<typeof setTimeout> }

/**
 * One hand model living in one Worker. Talks to it with a one-frame-in-flight gate (see FrameGate).
 * Every failure (crash, bad message, hang, start-up time-out) ends in `fail()`: the worker is terminated, the pending
 * `detect` rejects, and later calls reject too. It never retries by itself; the camera loop falls back to the main thread.
 */
export class WorkerHandTracker {
  readonly kind = 'worker' as const
  delegate: 'GPU' | 'CPU' = 'CPU'
  lastRoundTripMs = 0
  private worker: WorkerLike | null
  private readonly gate: FrameGate
  private waiter: Waiter | null = null
  private dead: Error | null = null
  private closed = false
  private frameErrors = 0
  private onReady: ((m: Extract<FromWorker, { type: 'ready' }>) => void) | null = null
  private onInitFail: ((e: Error) => void) | null = null

  private readonly deps: WorkerDeps

  constructor(deps: WorkerDeps) {
    this.deps = deps
    this.worker = deps.makeWorker()
    this.gate = new FrameGate(deps.now, deps.frameTimeoutMs ?? WORKER_FRAME_TIMEOUT_MS)
    this.worker.onmessage = (e) => this.onMessage(e.data)
    this.worker.onerror = (e) => this.fail(new Error(e.message || 'The hand worker crashed.'))
    this.worker.onmessageerror = () => this.fail(new Error('The hand worker sent a message that could not be read.'))
  }

  get busy(): boolean {
    return this.gate.busy
  }

  get failure(): Error | null {
    return this.dead
  }

  /** Sends the model and waits until the worker says it is ready. Rejects (and terminates the worker) on any failure. */
  async start(preferCPU: boolean): Promise<void> {
    const t0 = this.deps.now()
    const timeoutMs = this.deps.initTimeoutMs ?? WORKER_INIT_TIMEOUT_MS
    const ready = new Promise<Extract<FromWorker, { type: 'ready' }>>((resolve, reject) => {
      const timer = setTimeout(() => this.fail(new Error('The hand worker did not start in time.')), timeoutMs)
      this.onReady = (m) => (clearTimeout(timer), resolve(m))
      this.onInitFail = (e) => (clearTimeout(timer), reject(e))
    })
    ready.catch(() => undefined)
    try {
      const bytes = await this.deps.loadModel()
      if (this.dead) throw this.dead
      // A copy, so the page's cached bytes stay intact for a later main-thread fallback (no second download).
      const copy = bytes.slice().buffer
      perfEvent('worker-model-copy', { bytes: copy.byteLength })
      this.post({ type: 'init', wasmBase: this.deps.wasmBase(), model: copy, preferCPU }, [copy])
    } catch (e) {
      this.fail(e instanceof Error ? e : new Error(String(e)))
    }
    const m = await ready
    this.delegate = m.delegate
    perfEvent('worker-ready', { delegate: m.delegate, graphMs: m.graphMs, warmFirstMs: m.warmFirstMs, warmSecondMs: m.warmSecondMs, totalMs: Math.round(this.deps.now() - t0) })
  }

  /** `null` = skipped because the previous frame is still being analysed. Rejects when the worker is broken. */
  async detect(video: HTMLVideoElement, timestampMs: number): Promise<Hand[] | null> {
    if (this.dead) throw this.dead
    if (this.gate.expired()) {
      this.fail(new Error(`The hand worker did not answer for ${Math.round(this.gate.age())} ms.`))
      throw this.dead!
    }
    const seq = this.gate.tryBegin()
    if (seq === null) {
      perfCount('worker-frames-dropped-busy')
      return null
    }
    let bitmap: ImageBitmap
    const c0 = this.deps.now()
    try {
      bitmap = await this.deps.capture(video)
    } catch {
      this.gate.end(seq) // the frame could not be taken (video not ready): skip it, the worker is fine
      return null
    }
    perfSample('worker-capture-ms', this.deps.now() - c0)
    if (this.dead || this.closed) {
      bitmap.close()
      if (this.dead) throw this.dead
      return null
    }
    return new Promise<Hand[] | null>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.waiter?.seq === seq) this.fail(new Error(`The hand worker did not answer for ${Math.round(this.gate.age())} ms.`))
      }, this.gate.timeoutMs + 50)
      this.waiter = { seq, resolve, reject, sentAt: this.deps.now(), timer }
      try {
        this.post({ type: 'frame', seq, bitmap, ts: timestampMs }, [bitmap])
      } catch (e) {
        this.fail(e instanceof Error ? e : new Error(String(e)))
      }
    })
  }

  /** Terminates the worker. A frame still in flight resolves as skipped. */
  close(): void {
    if (this.closed) return
    this.closed = true
    this.clearWaiter()?.resolve(null)
    this.gate.abandon()
    this.terminate()
  }

  private post(m: ToWorker, transfer: Transferable[] = []) {
    if (!this.worker) throw this.dead ?? new Error('The hand worker is closed.')
    this.worker.postMessage(m, transfer)
  }

  private terminate() {
    const w = this.worker
    this.worker = null
    if (w) {
      w.onmessage = w.onerror = w.onmessageerror = null
      try {
        w.terminate()
      } catch {
        /* already gone */
      }
    }
  }

  private clearWaiter(): Waiter | null {
    const w = this.waiter
    this.waiter = null
    if (w) clearTimeout(w.timer)
    return w
  }

  private fail(e: Error) {
    if (this.dead || this.closed) return
    this.dead = e
    perfEvent('worker-failed', { message: e.message })
    this.gate.abandon()
    this.terminate()
    this.onInitFail?.(e)
    this.clearWaiter()?.reject(e)
  }

  private onMessage(m: FromWorker) {
    if (m.type === 'ready') {
      this.onReady?.(m)
      this.onReady = this.onInitFail = null
    } else if (m.type === 'result') {
      if (!this.gate.end(m.seq)) return // late answer for a frame we gave up on
      const w = this.clearWaiter()
      this.frameErrors = 0
      this.lastRoundTripMs = w ? this.deps.now() - w.sentAt : 0
      perfSample('worker-roundtrip-ms', this.lastRoundTripMs)
      perfSample('worker-infer-ms', m.inferMs)
      w?.resolve(m.hands)
    } else if (m.type === 'error') {
      if (m.fatal) return this.fail(new Error(m.message))
      if (m.seq !== undefined && this.gate.end(m.seq)) {
        this.clearWaiter()?.resolve(null)
        if (++this.frameErrors >= MAX_FRAME_ERRORS) this.fail(new Error(`The hand worker failed ${MAX_FRAME_ERRORS} frames in a row: ${m.message}`))
      }
    }
  }
}

// ---- pooled use, like the main-thread tracker (`tracker.ts`): kept warm for HAND_IDLE_MS after the last user ----

const HAND_WORKER_IDLE_MS = 60_000
const pool = new Pool<WorkerHandTracker>(HAND_WORKER_IDLE_MS)

/**
 * The real dependencies: a worker from this bundle, the page's cached model bytes, ImageBitmap frames.
 * It is a CLASSIC worker on purpose: MediaPipe loads its WebAssembly glue with `importScripts`, which a module worker does not
 * have (the fallback then fails with "ModuleFactory not set", measured). The production build bundles it as one IIFE file.
 * The Vite dev server serves workers as modules, so in dev the worker cannot start and the page falls back to the main thread.
 */
export async function realWorkerDeps(): Promise<WorkerDeps> {
  const assets = await import('./assets.ts')
  return {
    makeWorker: () => new Worker(new URL('./handWorker.ts', import.meta.url), { name: 'li-hand' }) as unknown as WorkerLike,
    loadModel: () => assets.loadModel('hand_landmarker.task'),
    wasmBase: () => assets.visionUrl('wasm'),
    capture: (video) => createImageBitmap(video),
    now: () => performance.now(),
  }
}

/** A hand tracker that runs in a worker. Rejects if the worker cannot start; the caller then uses the main thread. */
export async function createWorkerHandTracker(preferCPU = false, depsOverride?: WorkerDeps): Promise<AsyncHandTracker> {
  const key = `worker:${preferCPU}`
  const state = pool.state(key)
  const t0 = performance.now()
  const deps = depsOverride ?? (await realWorkerDeps())
  const h = await pool.acquire(key, async () => {
    const t = new WorkerHandTracker(deps)
    await t.start(preferCPU)
    return t
  })
  perfEvent('tracker-acquired', { reused: state, ms: Math.round(performance.now() - t0), kind: 'worker' })
  const t = h.value
  return {
    kind: 'worker',
    delegate: t.delegate,
    get busy() {
      return t.busy
    },
    detect: (video, ts) => t.detect(video, ts),
    close: h.release,
    discard: () => {
      h.release()
      pool.evict(key)
    },
  }
}

/** Closes the pooled worker if nobody is using it (the "free memory" counterpart of `dropIdleHandTrackers`). */
export const dropIdleWorkerTrackers = (): void => pool.drain()
