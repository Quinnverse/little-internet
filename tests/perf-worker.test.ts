import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWorkerHandTracker, dropIdleWorkerTrackers, WorkerHandTracker, type WorkerDeps } from '../src/perception/workerTracker.ts'
import type { FromWorker, ToWorker, WorkerLike } from '../src/perception/workerProtocol.ts'
import type { Hand } from '../src/perception/types.ts'

class FakeWorker implements WorkerLike {
  onmessage: WorkerLike['onmessage'] = null
  onerror: WorkerLike['onerror'] = null
  onmessageerror: WorkerLike['onmessageerror'] = null
  sent: ToWorker[] = []
  terminated = 0
  postMessage(m: unknown) {
    this.sent.push(m as ToWorker)
  }
  terminate() {
    this.terminated++
  }
  say(m: FromWorker) {
    this.onmessage?.({ data: m })
  }
  frames() {
    return this.sent.filter((m): m is Extract<ToWorker, { type: 'frame' }> => m.type === 'frame')
  }
}

const hand: Hand = { points: [{ x: 0.5, y: 0.5, z: 0 }], score: 0.9, handedness: 'Right' }
const ready: FromWorker = { type: 'ready', delegate: 'CPU', graphMs: 5, warmFirstMs: 3, warmSecondMs: 1 }

function rig(over: Partial<WorkerDeps> = {}) {
  const workers: FakeWorker[] = []
  const bitmaps: { close: ReturnType<typeof vi.fn> }[] = []
  const model = new Uint8Array([1, 2, 3, 4])
  const loadModel = vi.fn(async () => model)
  const capture = vi.fn(async () => {
    const b = { close: vi.fn() }
    bitmaps.push(b)
    return b as unknown as ImageBitmap
  })
  const deps: WorkerDeps = {
    makeWorker: () => {
      const w = new FakeWorker()
      workers.push(w)
      return w
    },
    loadModel,
    wasmBase: () => 'http://x/vision/wasm',
    capture,
    now: () => performance.now(),
    ...over,
  }
  return { deps, workers, bitmaps, model, loadModel, capture }
}
const video = {} as HTMLVideoElement
const tick = () => new Promise((r) => setTimeout(r, 0))
async function started(r = rig()) {
  const t = new WorkerHandTracker(r.deps)
  const p = t.start(false)
  await tick()
  r.workers[0]!.say(ready)
  await p
  return { ...r, t, w: r.workers[0]! }
}

describe('WorkerHandTracker', () => {
  it('sends the page\'s model bytes as a COPY (the cache stays intact) plus the wasm location, and waits for ready', async () => {
    const { t, w, model } = await started()
    const init = w.sent[0] as Extract<ToWorker, { type: 'init' }>
    expect(init.type).toBe('init')
    expect(init.wasmBase).toBe('http://x/vision/wasm')
    expect(Array.from(new Uint8Array(init.model))).toEqual([1, 2, 3, 4])
    expect(init.model).not.toBe(model.buffer)
    expect(model.byteLength).toBe(4)
    expect(t.delegate).toBe('CPU')
  })

  it('does not download the model itself: it asks the page\'s cached loader once', async () => {
    const r = rig()
    await started(r)
    expect(r.loadModel).toHaveBeenCalledTimes(1)
  })

  it('answers a frame with the hands and hands the bitmap over to the worker', async () => {
    const { t, w, bitmaps } = await started()
    const p = t.detect(video, 123)
    await tick()
    const f = w.frames()[0]!
    expect(f.ts).toBe(123)
    expect(t.busy).toBe(true)
    w.say({ type: 'result', seq: f.seq, hands: [hand], inferMs: 4 })
    expect(await p).toEqual([hand])
    expect(t.busy).toBe(false)
    expect(bitmaps[0]!.close).not.toHaveBeenCalled() // the worker owns and closes it
  })

  it('latest frame wins: while a frame is out, a new one is skipped without even capturing it', async () => {
    const { t, w, capture } = await started()
    const first = t.detect(video, 1)
    await tick()
    expect(await t.detect(video, 2)).toBeNull()
    expect(await t.detect(video, 3)).toBeNull()
    expect(capture).toHaveBeenCalledTimes(1)
    expect(w.frames()).toHaveLength(1)
    w.say({ type: 'result', seq: w.frames()[0]!.seq, hands: [], inferMs: 1 })
    await first
    const next = t.detect(video, 4)
    await tick()
    expect(w.frames()).toHaveLength(2)
    expect(w.frames()[1]!.ts).toBe(4)
    w.say({ type: 'result', seq: w.frames()[1]!.seq, hands: [hand], inferMs: 1 })
    expect(await next).toEqual([hand])
  })

  it('ignores an answer for a frame it no longer waits for', async () => {
    const { t, w } = await started()
    const p = t.detect(video, 1)
    await tick()
    w.say({ type: 'result', seq: 999, hands: [hand], inferMs: 1 })
    expect(t.busy).toBe(true)
    w.say({ type: 'result', seq: w.frames()[0]!.seq, hands: [], inferMs: 1 })
    expect(await p).toEqual([])
  })

  it('a crash (worker onerror) rejects the pending frame, terminates the worker and rejects later calls too', async () => {
    const { t, w } = await started()
    const p = t.detect(video, 1)
    await tick()
    w.onerror?.({ message: 'boom' })
    await expect(p).rejects.toThrow('boom')
    expect(w.terminated).toBe(1)
    await expect(t.detect(video, 2)).rejects.toThrow('boom')
  })

  it('a fatal error message from the worker is a failure too', async () => {
    const { t, w } = await started()
    const p = t.detect(video, 1)
    await tick()
    w.say({ type: 'error', message: 'wasm aborted', fatal: true })
    await expect(p).rejects.toThrow('wasm aborted')
    expect(w.terminated).toBe(1)
  })

  it('single frame errors skip the frame; three in a row give the worker up', async () => {
    const { t, w } = await started()
    for (let i = 0; i < 2; i++) {
      const p = t.detect(video, i)
      await tick()
      w.say({ type: 'error', seq: w.frames()[i]!.seq, message: 'bad frame', fatal: false })
      expect(await p).toBeNull()
    }
    const p = t.detect(video, 9)
    await tick()
    w.say({ type: 'error', seq: w.frames()[2]!.seq, message: 'bad frame', fatal: false })
    expect(await p).toBeNull()
    await expect(t.detect(video, 10)).rejects.toThrow(/3 frames in a row/)
    expect(w.terminated).toBe(1)
  })

  it('a hung worker is given up on after the frame time-out', async () => {
    vi.useFakeTimers()
    try {
      const r = rig({ now: () => Date.now(), frameTimeoutMs: 1000 })
      const t = new WorkerHandTracker(r.deps)
      const s = t.start(false)
      await vi.advanceTimersByTimeAsync(0)
      r.workers[0]!.say(ready)
      await s
      const p = t.detect(video, 1)
      const caught = p.catch((e: Error) => e)
      await vi.advanceTimersByTimeAsync(1200)
      expect(((await caught) as Error).message).toMatch(/did not answer/)
      expect(r.workers[0]!.terminated).toBe(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a worker that never gets ready fails start() and is terminated', async () => {
    vi.useFakeTimers()
    try {
      const r = rig({ initTimeoutMs: 500 })
      const t = new WorkerHandTracker(r.deps)
      const s = t.start(false).catch((e: Error) => e)
      await vi.advanceTimersByTimeAsync(600)
      expect(((await s) as Error)?.message).toMatch(/did not start in time/)
      expect(r.workers[0]!.terminated).toBe(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('an error while starting (the model cannot be loaded) fails start() and terminates the worker', async () => {
    const r = rig({ loadModel: async () => Promise.reject(new Error('offline')) })
    const t = new WorkerHandTracker(r.deps)
    await expect(t.start(false)).rejects.toThrow('offline')
    expect(r.workers[0]!.terminated).toBe(1)
  })

  it('a frame that cannot be captured is skipped and the worker stays usable', async () => {
    let fail = true
    const r = rig({
      capture: async () => {
        if (fail) throw new Error('video not ready')
        return { close: vi.fn() } as unknown as ImageBitmap
      },
    })
    const { t, w } = await started(r)
    expect(await t.detect(video, 1)).toBeNull()
    expect(t.busy).toBe(false)
    fail = false
    const p = t.detect(video, 2)
    await tick()
    w.say({ type: 'result', seq: w.frames()[0]!.seq, hands: [hand], inferMs: 1 })
    expect(await p).toEqual([hand])
  })

  it('close() terminates the worker, resolves a frame in flight as skipped, and a later capture is closed, not leaked', async () => {
    const { t, w } = await started()
    const p = t.detect(video, 1)
    await tick()
    t.close()
    expect(await p).toBeNull()
    expect(w.terminated).toBe(1)
    const bmp = { close: vi.fn() }
    const late = new WorkerHandTracker({ ...rig().deps, capture: async () => bmp as unknown as ImageBitmap })
    late.close()
    expect(await late.detect(video, 1)).toBeNull()
  })
})

describe('pooled worker tracker', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    dropIdleWorkerTrackers()
    vi.useRealTimers()
  })

  async function open(r: ReturnType<typeof rig>, n = 0) {
    const p = createWorkerHandTracker(true, r.deps)
    await vi.advanceTimersByTimeAsync(0)
    r.workers[n]?.say(ready)
    return p
  }

  it('a second camera session inside the idle window reuses the same worker; one model load, one worker', async () => {
    const r = rig()
    const a = await open(r)
    a.close()
    const b = await createWorkerHandTracker(true, r.deps)
    expect(r.workers).toHaveLength(1)
    expect(r.loadModel).toHaveBeenCalledTimes(1)
    expect(b.kind).toBe('worker')
    b.close()
    // release does not terminate at once ...
    expect(r.workers[0]!.terminated).toBe(0)
    // ... only after the idle time
    await vi.advanceTimersByTimeAsync(61_000)
    expect(r.workers[0]!.terminated).toBe(1)
  })

  it('discard() evicts a broken worker so the next session builds a fresh one', async () => {
    const r = rig()
    const a = await open(r)
    a.discard()
    expect(r.workers[0]!.terminated).toBe(1)
    const second = createWorkerHandTracker(true, r.deps)
    await vi.advanceTimersByTimeAsync(0)
    expect(r.workers).toHaveLength(2)
    r.workers[1]!.say(ready)
    ;(await second).close()
  })

  it('a worker that fails to start leaves nothing in the pool', async () => {
    const r = rig({ loadModel: async () => Promise.reject(new Error('offline')) })
    await expect(createWorkerHandTracker(true, r.deps)).rejects.toThrow('offline')
    await expect(createWorkerHandTracker(true, r.deps)).rejects.toThrow('offline')
    expect(r.workers).toHaveLength(2)
  })
})

describe('mainAsyncTracker (the main-thread tracker behind the async interface)', () => {
  it('returns the same hands the sync tracker would, turns a thrown error into a rejection, and closes it', async () => {
    const { mainAsyncTracker } = await import('../src/perception/asyncTracker.ts')
    let boom = false
    const sync = { delegate: 'CPU' as const, detect: vi.fn(() => (boom ? (() => { throw new Error('x') })() : [hand])), close: vi.fn() }
    const t = mainAsyncTracker(sync)
    expect(t.kind).toBe('main')
    expect(t.busy).toBe(false)
    expect(await t.detect(video, 5)).toEqual([hand])
    expect(sync.detect).toHaveBeenCalledWith(video, 5)
    boom = true
    await expect(t.detect(video, 6)).rejects.toThrow('x')
    t.close()
    expect(sync.close).toHaveBeenCalledTimes(1)
  })
})
