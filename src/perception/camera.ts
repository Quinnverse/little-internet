import { preloadVision } from './assets.ts'
import type { AsyncHandTracker } from './asyncTracker.ts'
import { PERF_ENABLED, perfCount, perfEvent, perfSample } from './perfLog.ts'
import { RateController } from './rateController.ts'
import { GestureRecognizer } from './recognizer.ts'
import { createHandTracker, type HandTracker } from './tracker.ts'
import { handLowPower, handWorkerEnabled, markHandWorkerBroken, setHandLowPower } from './workerFlag.ts'
import type { Hand, PerceptionEvent } from './types.ts'

export type CamState = 'off' | 'asking' | 'loading' | 'on' | 'error'
export type CamHint = 'ok' | 'dark' | 'no-hand'

export function describeCameraError(e: unknown): string {
  const name = (e as { name?: string })?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera access was refused. You can allow it in the browser settings, or keep drawing with the mouse or your finger.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found. Mouse, touch and pen work the same way.'
  if (name === 'NotReadableError') return 'The camera is busy in another app.'
  return e instanceof Error ? e.message : 'The camera is not available here.'
}

export const cameraSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && (typeof isSecureContext === 'undefined' || isSecureContext)

/**
 * One camera session. Off until `start()`. While on: tracks are live, frames are analysed in memory and dropped,
 * only small perception events go out. `stop()` releases the camera (the browser's recording light goes out).
 * The loop slows itself down when the device is slow and pauses while the tab is hidden.
 */
let activeCamera: CameraSession | null = null

export class CameraSession {
  private epoch=0
  private face: import('./face.ts').FaceTracker|null=null
  private firstFrame=true
  private firstAction=true
  private steadyN = 0
  private steadySum = 0
  private lastVideoTime = -1
  private lastFace=0
  private stream: MediaStream | null = null
  private tracker: HandTracker | null = null
  /** Set instead of `tracker` when the experiment flag put the hand model in a worker (see workerTracker.ts). */
  private atracker: AsyncHandTracker | null = null
  private rate: RateController | null = null
  /** Gives back the hand tracker that start() began building before the camera was granted (see start). */
  private dropEarly: (() => void) | null = null
  private lastSubmit = 0
  private vfc = 0
  private raf = 0
  private fpsEma = 0
  private lastResultAt = 0
  private timer = 0
  private running = false
  private ema = 20
  private lastDark = 0
  private canvas: HTMLCanvasElement | null = null
  private rec: GestureRecognizer
  private sawHandAt = 0
  private hint: CamHint = 'ok'
  private perf = { start: 0, firstInfer: false, firstHand: false, lastInferAt: 0, lastVideoFrames: -1 }
  private handsNow = 0
  private onVis = () => {
    if (document.hidden) window.clearTimeout(this.timer)
    else if (this.running) this.schedule(0)
  }

  readonly video: HTMLVideoElement
  private cb: {
    onEvent: (e: PerceptionEvent) => void
    onState: (s: CamState, message?: string) => void
    onHint?: (h: CamHint) => void
    preferCPU?: boolean
    mirror?:boolean
    onStage?:(s:string)=>void
    hands?: boolean
    onFace?: (cue:import('./face.ts').FaceCue)=>void
    onFrame?: (hands: readonly Hand[], facePresent:boolean) => void
  }

  constructor(video: HTMLVideoElement, cb: CameraSession['cb'], sessionId: string) {
    this.video = video
    this.cb = cb
    this.rec = new GestureRecognizer(sessionId,{mirror:cb.mirror??true})
  }

  get delegate() {
    return this.atracker?.delegate ?? this.tracker?.delegate
  }

  /** For the status line: where inference runs and roughly how often it answers. Null while the camera is not running. */
  status(): { kind: 'main' | 'worker'; fps: number; level: number; lowPower: boolean } | null {
    if (!this.running) return null
    return { kind: this.atracker ? 'worker' : 'main', fps: this.fpsEma, level: this.rate?.level ?? 0, lowPower: this.rate?.lowPower ?? false }
  }

  /** Worker path only: never look faster than about 8 times a second. Remembered on this device. */
  setLowPower(on: boolean) {
    setHandLowPower(on)
    this.rate?.setLowPower(on)
  }

  async start(): Promise<void> {
    if (activeCamera === this) return
    activeCamera?.stop()
    activeCamera = this
    const epoch=++this.epoch
    for(const key of ['start','permission-ready','play-ready','hand-resolver-start','hand-resolver-ready','hand-graph-ready','hand-warm','face-ready','first-frame','steady-state','first-action','feedback-frame'])performance.clearMarks('li-'+key)
    performance.mark('li-start')
    if (PERF_ENABLED) { this.perf = { start: performance.now(), firstInfer: false, firstHand: false, lastInferAt: 0, lastVideoFrames: -1 }; perfEvent('camera-start') }
    this.firstFrame=true;this.firstAction=true
    this.lastVideoTime = -1
    this.steadyN = 0
    this.steadySum = 0
    this.cb.onState('asking')
    this.cb.onStage?.('permission')
    // Model downloads do not need the camera, so they start now and run while the permission prompt is open.
    // If the owner says no, the files are simply cached for next time. The camera itself is not asked for until now.
    const preloading = preloadVision({ hands: this.cb.hands !== false, face: !!this.cb.onFace }).catch(() => undefined)
    // The hand model is built while the permission prompt is open, so a person who takes a few seconds to press "Allow" is not
    // then made to wait for the build as well. Building it does not touch the camera. If the session ends before the tracker is
    // used (refused, stopped, restarted) it is given back through `dropEarly`, so it only stays warm in the pool for its idle time.
    const early: Promise<HandTracker | AsyncHandTracker> | null =
      this.cb.hands === false ? null : preloading.then(() => (handWorkerEnabled() ? this.workerOrMain() : createHandTracker('VIDEO', this.cb.preferCPU)))
    early?.catch(() => undefined)
    const dropEarly = () => void early?.then((t) => t.close(), () => undefined)
    this.dropEarly = dropEarly
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false })
      if(epoch!==this.epoch){stream.getTracks().forEach(t=>t.stop());dropEarly();return}
      this.stream=stream
      performance.mark('li-permission-ready')
      perfEvent('camera-permission', { sinceStartMs: Math.round(performance.now() - this.perf.start) })
    } catch (e) {
      dropEarly()
      if(epoch!==this.epoch)return
      activeCamera = null
      this.cb.onState('error', describeCameraError(e))
      return
    }
    this.cb.onState('loading')
    try {
      this.video.srcObject = this.stream
      this.video.muted = true
      this.video.playsInline = true
      await this.video.play()
      performance.mark('li-play-ready')
      perfEvent('camera-playing', { sinceStartMs: Math.round(performance.now() - this.perf.start) })
      if(epoch!==this.epoch){dropEarly();return}
      this.cb.onStage?.('engine')
      await preloading
      perfEvent('camera-assets-ready', { sinceStartMs: Math.round(performance.now() - this.perf.start) })
      if(epoch!==this.epoch){dropEarly();return}
      // Hand and face graphs are built side by side; each closes itself if the session was stopped meanwhile.
      this.cb.onStage?.('model')
      const [handR, faceR] = await Promise.allSettled([
        early ?? Promise.resolve(null),
        this.cb.onFace ? import('./face.ts').then((m) => m.createFaceTracker()) : Promise.resolve(null),
      ])
      const tracker = handR.status === 'fulfilled' ? handR.value : null
      const face = faceR.status === 'fulfilled' ? faceR.value : null
      const failed = handR.status === 'rejected' ? handR.reason : faceR.status === 'rejected' ? faceR.reason : null
      if (failed || epoch !== this.epoch) { tracker?.close(); face?.close(); if (failed && epoch === this.epoch) throw failed; return }
      if (tracker && 'kind' in tracker) this.atracker = tracker
      else if (tracker) this.tracker = tracker
      this.dropEarly = null // the tracker now belongs to this session; stop() closes it
      this.cb.onStage?.('ready')
      if (face) { this.face = face; performance.mark('li-face-ready') }
    } catch (e) {
      dropEarly()
      if(epoch!==this.epoch)return
      this.stop()
      this.cb.onState('error', e instanceof Error ? `Hand tracking could not start: ${e.message}` : 'Hand tracking could not start.')
      return
    }
    this.running = true
    perfEvent('tracker-kind', { kind: this.atracker ? 'worker' : 'main' })
    perfEvent('camera-on', { sinceStartMs: Math.round(performance.now() - this.perf.start), delegate: this.delegate })
    if (this.atracker) this.startAsyncLoop()
    document.addEventListener('visibilitychange', this.onVis)
    this.cb.onState('on')
    this.schedule(0)
  }

  stop() {
    ++this.epoch
    if (activeCamera === this) activeCamera = null
    this.canvas = null
    this.running = false
    window.clearTimeout(this.timer)
    document.removeEventListener('visibilitychange', this.onVis)
    const tStop = PERF_ENABLED ? performance.now() : 0
    const tracks = this.stream?.getTracks() ?? []
    tracks.forEach((t) => t.stop())
    this.stream = null
    this.video.pause()
    this.video.srcObject = null
    try { this.face?.close() } catch { /* continue releasing the hand tracker */ }
    this.face = null
    try {
      this.tracker?.close()
    } catch {
      /* already closed */
    }
    this.tracker = null
    this.dropEarly?.()
    this.dropEarly = null
    this.stopAsyncLoop()
    this.rec.reset()
    if (PERF_ENABLED) perfEvent('camera-release', { ms: +(performance.now() - tStop).toFixed(2), tracks: tracks.length, allEnded: tracks.every((t) => t.readyState === 'ended'), srcObjectCleared: this.video.srcObject === null })
    this.cb.onState('off')
  }

  // ---- worker path (experiment, only when the `li-hand-worker` flag is on; see workerTracker.ts) ----

  /** A worker tracker, or, if it cannot start, the ordinary main-thread tracker. The camera session never fails because of the experiment. */
  private async workerOrMain(): Promise<AsyncHandTracker | HandTracker> {
    try {
      const { createWorkerHandTracker } = await import('./workerTracker.ts')
      return await createWorkerHandTracker(this.cb.preferCPU)
    } catch (e) {
      markHandWorkerBroken()
      perfEvent('worker-fallback', { stage: 'start', message: e instanceof Error ? e.message : String(e) })
      return createHandTracker('VIDEO', this.cb.preferCPU)
    }
  }

  private startAsyncLoop() {
    this.rate = new RateController(() => performance.now(), undefined, handLowPower())
    this.lastSubmit = 0
    this.lastResultAt = 0
    this.fpsEma = 0
    let last = 0
    const frame = (t: number) => {
      if (!this.running || !this.atracker) return
      if (last && !document.hidden) this.rate?.recordMainFrame(t - last)
      last = document.hidden ? 0 : t
      this.raf = requestAnimationFrame(frame)
    }
    this.raf = requestAnimationFrame(frame)
  }

  private stopAsyncLoop() {
    cancelAnimationFrame(this.raf)
    const v = this.video as HTMLVideoElement & { cancelVideoFrameCallback?: (id: number) => void }
    if (this.vfc) v.cancelVideoFrameCallback?.(this.vfc)
    this.vfc = 0
    try {
      this.atracker?.close()
    } catch {
      /* already closed */
    }
    this.atracker = null
    this.rate = null
  }

  /** Wait out the current interval, then (where the browser can say so) for the next camera frame, then look at it. */
  private pump() {
    if (!this.running || !this.atracker || !this.rate) return
    const wait = Math.max(0, this.rate.intervalMs - (performance.now() - this.lastSubmit))
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => {
      if (!this.running || !this.atracker || document.hidden) return
      const v = this.video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }
      if (typeof v.requestVideoFrameCallback === 'function') this.vfc = v.requestVideoFrameCallback(() => void this.tickAsync())
      else void this.tickAsync()
    }, wait)
  }

  private async tickAsync() {
    const tracker = this.atracker
    const rate = this.rate
    if (!this.running || !tracker || !rate || document.hidden) return
    const epoch = this.epoch
    const t0 = performance.now()
    if (this.video.readyState >= 2 && this.video.videoWidth > 0 && this.video.currentTime !== this.lastVideoTime) {
      const previous = this.lastVideoTime
      this.lastVideoTime = this.video.currentTime
      this.lastSubmit = t0
      let hands: Hand[] | null
      try {
        hands = await tracker.detect(this.video, t0)
      } catch (e) {
        if (epoch === this.epoch) void this.failOver(epoch, tracker, e)
        return
      }
      if (epoch !== this.epoch) return // stopped (or restarted) while the worker was busy: this answer belongs to nobody
      if (hands) {
        const t1 = performance.now()
        const levelBefore = rate.level
        rate.recordRoundTrip(t1 - t0)
        if (PERF_ENABLED && rate.level !== levelBefore) perfEvent('rate-level', { from: levelBefore, to: rate.level, intervalMs: rate.intervalMs, why: rate.changes.at(-1)?.why })
        if (this.lastResultAt) this.fpsEma = this.fpsEma ? this.fpsEma * 0.8 + (1000 / (t1 - this.lastResultAt)) * 0.2 : 1000 / (t1 - this.lastResultAt)
        this.lastResultAt = t1
        if (PERF_ENABLED) this.perfFrame(t0, hands.length)
        if (!this.afterDetect(t1, hands)) return
        this.ema = this.ema * 0.8 + (performance.now() - t1) * 0.2
      } else {
        this.lastVideoTime = previous // skipped, not consumed: the same camera frame may still be the newest one
      }
    }
    this.pump()
  }

  /** The worker broke. Keep the camera and the video, build the main-thread tracker, carry on. */
  private async failOver(epoch: number, broken: AsyncHandTracker, e: unknown) {
    markHandWorkerBroken()
    perfEvent('worker-fallback', { stage: 'running', message: e instanceof Error ? e.message : String(e) })
    window.clearTimeout(this.timer)
    cancelAnimationFrame(this.raf)
    this.atracker = null
    this.rate = null
    try {
      broken.discard()
    } catch {
      /* already gone */
    }
    try {
      const t = await createHandTracker('VIDEO', this.cb.preferCPU)
      if (epoch !== this.epoch) return void t.close()
      this.tracker = t
      this.lastVideoTime = -1
      perfEvent('tracker-kind', { kind: 'main' })
      this.schedule(0)
    } catch (err) {
      if (epoch !== this.epoch) return
      this.stop()
      this.cb.onState('error', err instanceof Error ? `Hand tracking could not continue: ${err.message}` : 'Hand tracking could not continue.')
    }
  }

  private schedule(ms: number) {
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.tick(), ms)
  }

  private tick() {
    if (!this.running) return
    if (document.hidden) { perfCount('tick-hidden'); return }
    if (this.atracker) { void this.tickAsync(); return }
    const t0 = performance.now()
    perfCount('ticks')
    if (PERF_ENABLED && this.video.readyState >= 2 && this.video.videoWidth > 0 && this.video.currentTime === this.lastVideoTime) perfCount('tick-skipped-same-frame')
    if (this.video.readyState >= 2 && this.video.videoWidth > 0 && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime
      let hands: Hand[] = []
      try {
        hands = this.tracker?.detect(this.video, t0) ?? []
        if (PERF_ENABLED) this.perfFrame(t0, hands.length)
      } catch {
        this.stop()
        this.cb.onState('error', 'Hand tracking interrupted. Restart the camera to retry.')
        return
      }
      if (!this.afterDetect(t0, hands)) return
    }
    const cost = performance.now() - t0
    if (PERF_ENABLED && this.perf.lastInferAt === t0) perfSample('tick-ms', cost)
    this.ema = this.ema * 0.8 + cost * 0.2
    // Steady state: the average cost of a tick (inference included) over the first 30 real frames.
    if (this.steadyN < 30 && this.video.currentTime !== 0) {
      this.steadyN++
      this.steadySum += cost
      if (this.steadyN === 30) performance.mark('li-steady-state', { detail: { avgTickMs: Math.round(this.steadySum / 30) } })
    }
    // Ask at the current rate (30 fps when the machine keeps up), then back off on slow devices.
    this.schedule(Math.max(0, Math.min(200, Math.max(this.rate?.intervalMs ?? 50, this.ema * 2) - cost)))
  }

  /** Everything that happens once the hands of one frame are known (shared by the main-thread and worker loops). False if the session was stopped. */
  private afterDetect(t0: number, hands: Hand[]): boolean {
    if(this.face && t0-this.lastFace>=Math.max(48,this.ema*1.5)){
      this.lastFace=t0
      try{const cue=this.face.detect(this.video,t0);if(cue)this.cb.onFace?.(cue)}catch{this.stop();this.cb.onState('error','Face tracking interrupted. Start again to retry.');return false}
    }
    if(this.firstFrame){performance.mark('li-first-frame');this.firstFrame=false}
    this.cb.onFrame?.(hands, this.face?.present ?? false)
    if (hands.length) this.sawHandAt = t0
    this.handsNow = hands.length
    for (const e of this.rec.feed({ t: t0, hands })) {
      this.cb.onEvent(e)
      if(this.firstAction && ['heart','wave','open_palm','thumbs_up'].includes(e.eventType)){
        this.firstAction=false
        performance.mark('li-first-action',{detail:{kind:e.eventType,inferenceStart:t0}})
        requestAnimationFrame(()=>performance.mark('li-feedback-frame'))
      }
    }
    this.checkHint(t0)
    return true
  }

  /** Dev/e2e measurement only: inference time, spacing of analysed frames, camera frames nobody looked at. */
  private perfFrame(t0: number, hands: number) {
    const t1 = performance.now()
    perfSample('infer-ms', t1 - t0)
    if (this.perf.lastInferAt) perfSample('frame-interval-ms', t0 - this.perf.lastInferAt)
    this.perf.lastInferAt = t0
    const frames = this.video.getVideoPlaybackQuality?.().totalVideoFrames
    if (typeof frames === 'number') {
      if (this.perf.lastVideoFrames >= 0 && frames - this.perf.lastVideoFrames > 1) perfCount('video-frames-unanalysed', frames - this.perf.lastVideoFrames - 1)
      this.perf.lastVideoFrames = frames
    }
    if (!this.perf.firstInfer) { this.perf.firstInfer = true; perfEvent('first-inference', { sinceStartMs: Math.round(t1 - this.perf.start), inferMs: +(t1 - t0).toFixed(1) }) }
    if (hands && !this.perf.firstHand) { this.perf.firstHand = true; perfEvent('first-hand', { sinceStartMs: Math.round(t1 - this.perf.start), hands }) }
  }

  private checkHint(now: number) {
    let h: CamHint = this.hint
    if (now - this.lastDark > 1500) {
      this.lastDark = now
      this.canvas ??= Object.assign(document.createElement('canvas'), { width: 16, height: 12 })
      const g = this.canvas.getContext('2d', { willReadFrequently: true })
      if (g) {
        g.drawImage(this.video, 0, 0, 16, 12)
        const d = g.getImageData(0, 0, 16, 12).data
        let sum = 0
        for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!
        const luma = sum / (d.length / 4)
        h = luma < 45 ? 'dark' : this.handsNow === 0 && now - this.sawHandAt > 4000 ? 'no-hand' : 'ok'
      }
    }
    if (h !== this.hint) {
      this.hint = h
      this.cb.onHint?.(h)
    }
  }
}
