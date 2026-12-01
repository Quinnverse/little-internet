// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AsyncHandTracker } from '../src/perception/asyncTracker.ts'
import type { HandTracker } from '../src/perception/tracker.ts'
import type { Hand } from '../src/perception/types.ts'

const hand: Hand = { points: Array.from({ length: 21 }, (_, i) => ({ x: 0.4 + i * 0.005, y: 0.5, z: 0 })), score: 0.9, handedness: 'Right' }

function fakeVideo() {
  let t = 0
  const v: Record<string, unknown> = {
    srcObject: null,
    muted: false,
    playsInline: false,
    readyState: 4,
    videoWidth: 640,
    videoHeight: 480,
    paused: true,
    get currentTime() {
      return t
    },
    play: vi.fn(async () => {}),
    pause: vi.fn(),
    // A camera frame every 5 ms.
    requestVideoFrameCallback: vi.fn((cb: () => void) => setTimeout(() => ((t += 0.033), cb()), 5) as unknown as number),
    cancelVideoFrameCallback: vi.fn(),
    getVideoPlaybackQuality: () => ({ totalVideoFrames: Math.round(t * 30) }),
  }
  // The sync loop polls currentTime; make it move whenever it is read after a while.
  const start = performance.now()
  Object.defineProperty(v, 'currentTime', { get: () => Math.floor((performance.now() - start) / 20) / 50 })
  return v as unknown as HTMLVideoElement
}

function fakeStream() {
  const track = { readyState: 'live', stop: vi.fn(() => void (track.readyState = 'ended')) }
  return { track, stream: { getTracks: () => [track] } as unknown as MediaStream }
}

async function rig(opts: { worker?: 'ok' | 'start-fails' | 'detect-fails' | 'hangs-until-stop'; flag?: boolean } = {}) {
  vi.resetModules()
  localStorage.clear()
  if (opts.flag) localStorage.setItem('li-hand-worker', '1')
  const s = fakeStream()
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn(async () => s.stream) }, configurable: true })
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
  const syncTracker: HandTracker = { delegate: 'CPU', detect: vi.fn(() => [hand]), close: vi.fn() }
  const createHandTracker = vi.fn(async () => syncTracker)
  let lateResolve: ((h: Hand[] | null) => void) | null = null
  let calls = 0
  const asyncTracker: AsyncHandTracker = {
    kind: 'worker',
    delegate: 'CPU',
    busy: false,
    detect: vi.fn(async () => {
      calls++
      if (opts.worker === 'detect-fails' && calls > 2) throw new Error('worker exploded')
      if (opts.worker === 'hangs-until-stop' && calls === 2) return new Promise<Hand[] | null>((r) => (lateResolve = r))
      return [hand]
    }),
    close: vi.fn(),
    discard: vi.fn(),
  }
  const createWorkerHandTracker = vi.fn(async () => {
    if (opts.worker === 'start-fails') throw new Error('no worker here')
    return asyncTracker
  })
  vi.doMock('../src/perception/assets.ts', () => ({ preloadVision: async () => undefined }))
  vi.doMock('../src/perception/tracker.ts', () => ({ createHandTracker }))
  vi.doMock('../src/perception/workerTracker.ts', () => ({ createWorkerHandTracker }))
  const { CameraSession } = await import('../src/perception/camera.ts')
  const flag = await import('../src/perception/workerFlag.ts')
  const states: string[] = []
  const frames: Hand[][] = []
  const video = fakeVideo()
  const session = new CameraSession(video, { onEvent: () => {}, onState: (st) => states.push(st), onFrame: (h) => frames.push([...h]), preferCPU: true }, 'test')
  return { session, video, states, frames, ...s, syncTracker, createHandTracker, asyncTracker, createWorkerHandTracker, flag, resolveLate: (h: Hand[] | null) => lateResolve?.(h) }
}

const Worker0 = (globalThis as { Worker?: unknown }).Worker
beforeEach(() => {
  // Vite serves the real worker only in a production build. Exercise that gate with mocked trackers.
  vi.stubEnv('PROD', true)
  ;(globalThis as { Worker?: unknown }).Worker = class {}
  ;(globalThis as { createImageBitmap?: unknown }).createImageBitmap = async () => ({ close() {} })
})
afterEach(() => {
  vi.unstubAllEnvs()
  ;(globalThis as { Worker?: unknown }).Worker = Worker0
  vi.doUnmock('../src/perception/assets.ts')
  vi.doUnmock('../src/perception/tracker.ts')
  vi.doUnmock('../src/perception/workerTracker.ts')
})

describe('CameraSession with the worker flag OFF (the stable path)', () => {
  it('uses the main-thread tracker and never touches the worker code', async () => {
    const r = await rig()
    await r.session.start()
    await vi.waitFor(() => expect(r.frames.length).toBeGreaterThan(1), { timeout: 3000 })
    expect(r.createHandTracker).toHaveBeenCalledTimes(1)
    expect(r.createWorkerHandTracker).not.toHaveBeenCalled()
    expect(r.session.status()?.kind).toBe('main')
    expect(r.frames[0]).toHaveLength(1)
    r.session.stop()
  })

  it('stop() ends every track, clears the video and closes the tracker', async () => {
    const r = await rig()
    await r.session.start()
    await vi.waitFor(() => expect(r.frames.length).toBeGreaterThan(0), { timeout: 3000 })
    r.session.stop()
    expect(r.track.readyState).toBe('ended')
    expect((r.video as { srcObject: unknown }).srcObject).toBeNull()
    expect(r.syncTracker.close).toHaveBeenCalledTimes(1)
    expect(r.states.at(-1)).toBe('off')
    const n = r.frames.length
    await new Promise((res) => setTimeout(res, 300))
    expect(r.frames.length).toBe(n)
  })
})

describe('CameraSession with the worker flag ON', () => {
  it('runs inference through the worker tracker and reports it', async () => {
    const r = await rig({ flag: true })
    await r.session.start()
    await vi.waitFor(() => expect(r.frames.length).toBeGreaterThan(1), { timeout: 3000 })
    expect(r.createWorkerHandTracker).toHaveBeenCalledTimes(1)
    expect(r.createHandTracker).not.toHaveBeenCalled()
    expect(r.session.status()?.kind).toBe('worker')
    expect(r.frames[0]).toHaveLength(1)
    r.session.stop()
  })

  it('release on stop(): tracks ended, video cleared, worker tracker given back, and no frame arrives afterwards', async () => {
    const r = await rig({ flag: true })
    await r.session.start()
    await vi.waitFor(() => expect(r.frames.length).toBeGreaterThan(0), { timeout: 3000 })
    r.session.stop()
    expect(r.track.readyState).toBe('ended')
    expect((r.video as { srcObject: unknown }).srcObject).toBeNull()
    expect(r.asyncTracker.close).toHaveBeenCalledTimes(1)
    expect(r.session.status()).toBeNull()
    const n = r.frames.length
    await new Promise((res) => setTimeout(res, 300))
    expect(r.frames.length).toBe(n)
  })

  it('epoch guard: an answer that arrives after stop() is thrown away', async () => {
    const r = await rig({ flag: true, worker: 'hangs-until-stop' })
    await r.session.start()
    await vi.waitFor(() => expect(r.asyncTracker.detect).toHaveBeenCalledTimes(2), { timeout: 3000 })
    const before = r.frames.length
    r.session.stop()
    r.resolveLate([hand])
    await new Promise((res) => setTimeout(res, 100))
    expect(r.frames.length).toBe(before)
  })

  it('if the worker cannot start, the camera still comes on with the main-thread tracker, and the page stops trying', async () => {
    const r = await rig({ flag: true, worker: 'start-fails' })
    await r.session.start()
    await vi.waitFor(() => expect(r.frames.length).toBeGreaterThan(1), { timeout: 3000 })
    expect(r.states).toContain('on')
    expect(r.states).not.toContain('error')
    expect(r.createHandTracker).toHaveBeenCalledTimes(1)
    expect(r.session.status()?.kind).toBe('main')
    expect(r.flag.handWorkerEnabled()).toBe(false)
    expect(r.track.stop).not.toHaveBeenCalled()
    r.session.stop()
  })

  it('if the worker breaks while running, the same camera session carries on with the main-thread tracker', async () => {
    const r = await rig({ flag: true, worker: 'detect-fails' })
    await r.session.start()
    await vi.waitFor(() => expect(r.createHandTracker).toHaveBeenCalledTimes(1), { timeout: 5000 })
    const before = r.frames.length
    await vi.waitFor(() => expect(r.frames.length).toBeGreaterThan(before + 1), { timeout: 3000 })
    expect(r.asyncTracker.discard).toHaveBeenCalledTimes(1)
    expect(r.session.status()?.kind).toBe('main')
    expect(r.states).not.toContain('error')
    expect(r.track.stop).not.toHaveBeenCalled() // the camera was never released or reopened
    expect(r.createHandTracker).toHaveBeenCalledTimes(1)
    expect(r.flag.handWorkerEnabled()).toBe(false)
    r.session.stop()
    expect(r.syncTracker.close).toHaveBeenCalledTimes(1)
    expect(r.track.readyState).toBe('ended')
  })

  it('a stop() during start-up closes a tracker that arrives late', async () => {
    const r = await rig({ flag: true })
    let release!: (t: AsyncHandTracker) => void
    r.createWorkerHandTracker.mockImplementationOnce(() => new Promise<AsyncHandTracker>((ok) => (release = ok)))
    const started = r.session.start()
    await vi.waitFor(() => expect(r.createWorkerHandTracker).toHaveBeenCalled(), { timeout: 3000 })
    r.session.stop()
    release(r.asyncTracker)
    await started
    expect(r.asyncTracker.close).toHaveBeenCalled()
    expect(r.track.readyState).toBe('ended')
    expect(r.states).not.toContain('on')
  })
})

describe('CameraSession builds the hand tracker while the permission prompt is open', () => {
  it('starts the build before the camera is granted, and uses that same tracker (one build, not two)', async () => {
    const r = await rig()
    let grant!: (s: MediaStream) => void
    ;(navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockImplementationOnce(() => new Promise<MediaStream>((ok) => (grant = ok)))
    const started = r.session.start()
    await vi.waitFor(() => expect(r.createHandTracker).toHaveBeenCalledTimes(1), { timeout: 3000 })
    expect(r.states.at(-1)).toBe('asking') // still waiting for the person
    grant(r.stream)
    await started
    await vi.waitFor(() => expect(r.frames.length).toBeGreaterThan(0), { timeout: 3000 })
    expect(r.createHandTracker).toHaveBeenCalledTimes(1)
    r.session.stop()
    expect(r.syncTracker.close).toHaveBeenCalledTimes(1)
  })

  it('a refused permission gives the early tracker back and shows the refusal', async () => {
    const r = await rig()
    ;(navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })))
    await r.session.start()
    await vi.waitFor(() => expect(r.syncTracker.close).toHaveBeenCalledTimes(1), { timeout: 3000 })
    expect(r.states).toContain('error')
    expect(r.frames).toHaveLength(0)
  })

  it('stop() while the prompt is still open gives the early tracker back at once, and a late grant releases the camera', async () => {
    const r = await rig()
    let grant!: (s: MediaStream) => void
    ;(navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockImplementationOnce(() => new Promise<MediaStream>((ok) => (grant = ok)))
    const started = r.session.start()
    await vi.waitFor(() => expect(r.createHandTracker).toHaveBeenCalledTimes(1), { timeout: 3000 })
    await new Promise((res) => setTimeout(res, 10))
    r.session.stop()
    await vi.waitFor(() => expect(r.syncTracker.close).toHaveBeenCalled(), { timeout: 3000 })
    grant(r.stream)
    await started
    expect(r.track.readyState).toBe('ended')
    expect(r.frames).toHaveLength(0)
  })
})
