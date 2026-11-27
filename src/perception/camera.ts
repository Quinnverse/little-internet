import { GestureRecognizer, type RecognizerConfig } from './recognizer.ts'
import { LandmarkSmoother } from './smooth.ts'
import { createHandTracker, type HandTracker } from './tracker.ts'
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
 * Every stream this page ever opened, kept here so "camera off" can be proven rather than assumed.
 * One page = one camera: a second session stops the first, so two panels can never each hold a light on.
 */
const LIVE = new Set<MediaStream>()
let current: CameraSession | null = null

export type CameraStats = {
  sessions: number
  liveTracks: number
  tracks: { kind: string; state: MediaStreamTrackState; label: string }[]
}

/** What the camera is doing right now. Used by the HUD and by the automated camera-off check. */
export function cameraStats(): CameraStats {
  const tracks = [...LIVE].flatMap((s) => s.getTracks())
  return {
    sessions: LIVE.size,
    liveTracks: tracks.filter((t) => t.readyState === 'live').length,
    tracks: tracks.map((t) => ({ kind: t.kind, state: t.readyState, label: t.label })),
  }
}

/** Hard stop: used when the page is left, and by tests that must see zero live tracks. */
export function stopEverything(): void {
  for (const s of LIVE) for (const t of s.getTracks()) t.stop()
  LIVE.clear()
  current = null
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', stopEverything)
  ;(window as unknown as { __liCamera?: unknown }).__liCamera = { stats: cameraStats, stopAll: stopEverything }
}

function stopStream(s: MediaStream) {
  for (const t of s.getTracks()) t.stop()
  LIVE.delete(s)
}

/**
 * Runs `make()` with a deadline. If the model is still loading at the deadline, the late result is closed so it
 * cannot keep memory (or a GPU context) alive behind a camera that the owner has already given up on.
 */
/**
 * Waits for a slow-but-real initialisation instead of throwing it away. The hand model plus the vision
 * wasm is about 18 MB; on a thin connection that is minutes, not milliseconds. A deadline that kills the
 * work means the owner waits twice, so the first attempt gets a generous one and the CPU fallback is
 * only there for a delegate that is genuinely stuck.
 */
async function withDeadline<T extends { close(): void }>(make: () => Promise<T>, ms: number): Promise<T> {
  let late = false
  const work = make()
  let timer = 0
  const deadline = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      late = true
      reject(new Error('loading took too long'))
    }, ms)
  })
  try {
    return await Promise.race([work, deadline])
  } finally {
    window.clearTimeout(timer)
    if (late) work.then((t) => t.close()).catch(() => {})
  }
}

/**
 * One camera session. Off until `start()`. While on: tracks are live, frames are analysed in memory and dropped,
 * only small perception events go out. `stop()` releases the camera (the browser's recording light goes out).
 * The loop slows itself down when the device is slow and pauses while the tab is hidden.
 */
export class CameraSession {
  private epoch=0
  private starting=false
  private face: import('./face.ts').FaceTracker|null=null
  private lastVideoTime = -1
  private lastFace=0
  private stream: MediaStream | null = null
  private tracker: HandTracker | null = null
  private timer = 0
  private running = false
  private ema = 20
  private lastDark = 0
  private canvas: HTMLCanvasElement | null = null
  private rec: GestureRecognizer
  /** Owner-tuned forgiveness (sensitivity, hold time). Remembered per device by the caller. */
  private tuning: Partial<RecognizerConfig>
  /** One Euro filter between the tracker and every geometric rule. */
  private smooth = new LandmarkSmoother()
  private sawHandAt = 0
  private hint: CamHint = 'ok'
  private handsNow = 0
  private lastScore = 0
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
    hands?: boolean
    onFace?: (cue:import('./face.ts').FaceCue)=>void
    onFrame?: (hands: readonly Hand[]) => void
    tuning?: Partial<RecognizerConfig>
  }

  constructor(video: HTMLVideoElement, cb: CameraSession['cb'], sessionId: string) {
    this.video = video
    this.cb = cb
    this.tuning = cb.tuning ?? {}
    this.rec = new GestureRecognizer(sessionId, this.tuning)
  }

  /** Applies a new sensitivity while the camera is already running. Held poses are simply re-measured. */
  setTuning(patch: Partial<RecognizerConfig>) {
    this.tuning = { ...this.tuning, ...patch }
    this.rec = new GestureRecognizer(this.rec.sessionId, this.tuning)
  }

  get delegate() {
    return this.tracker?.delegate
  }

  /** How close a held pose is to firing (0..1), so the HUD can show a ring instead of a silent wait. */
  get holdInfo() {
    return this.rec.progress()
  }

  /** Hands seen on the most recent frame, and the best score — shown in the HUD so tracking is never invisible. */
  get sighting() {
    return { hands: this.handsNow, score: this.lastScore, hint: this.hint }
  }

  async start(): Promise<void> {
    if (this.running || this.starting) return
    this.starting = true
    // One camera at a time: whoever was holding it yields, so no second light is left on behind the first.
    if (current && current !== this) current.stop()
    const epoch = ++this.epoch
    this.lastVideoTime = -1
    this.cb.onState('asking')
    try {
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false })
      } catch (e) {
        if (epoch === this.epoch) this.cb.onState('error', describeCameraError(e))
        return
      }
      if (epoch !== this.epoch) return stopStream(stream)
      this.stream = stream
      LIVE.add(stream)
      current = this
      this.cb.onState('loading')
      try {
        this.video.srcObject = stream
        this.video.muted = true
        this.video.playsInline = true
        await this.video.play()
        if (epoch !== this.epoch) return
        if (this.cb.hands !== false) {
          // A model that never finishes loading is the worst outcome: the light is on and nothing happens.
          // Give the GPU delegate a deadline, fall back to CPU once, then give up loudly and release the camera.
          const tracker = await withDeadline(() => createHandTracker('VIDEO', this.cb.preferCPU), 240000)
            .catch((e) => {
              if (this.cb.preferCPU) throw e
              return withDeadline(() => createHandTracker('VIDEO', true), 180000)
            })
          if (epoch !== this.epoch) return tracker.close()
          this.tracker = tracker
        }
        if (this.cb.onFace) {
          const { createFaceTracker } = await import('./face.ts')
          if (epoch !== this.epoch) return
          const face = await createFaceTracker()
          if (epoch !== this.epoch) return face.close()
          this.face = face
        }
      } catch (e) {
        if (epoch !== this.epoch) return
        this.stop()
        this.cb.onState('error', e instanceof Error ? `Hand tracking could not start: ${e.message}` : 'Hand tracking could not start.')
        return
      }
      if (epoch !== this.epoch) return
      this.running = true
      document.addEventListener('visibilitychange', this.onVis)
      this.cb.onState('on')
      this.schedule(0)
    } finally {
      this.starting = false
    }
  }

  /** True while media is live. The HUD reads it to prove the light really went out. */
  get isLive() {
    return this.running || !!this.stream
  }

  stop() {
    ++this.epoch
    this.starting = false
    this.face?.close()
    this.face = null
    this.canvas = null
    this.running = false
    window.clearTimeout(this.timer)
    document.removeEventListener('visibilitychange', this.onVis)
    const s = this.stream
    this.stream = null
    this.video.srcObject = null
    try {
      this.tracker?.close()
    } catch {
      /* already closed */
    }
    this.tracker = null
    this.rec.reset()
    if (s) stopStream(s)
    if (current === this) current = null
    this.cb.onState('off')
  }

  private schedule(ms: number) {
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.tick(), ms)
  }

  private tick() {
    if (!this.running) return
    if (document.hidden) return
    const t0 = performance.now()
    if (this.video.readyState >= 2 && this.video.videoWidth > 0 && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime
      let hands: Hand[] = []
      try {
        hands = this.tracker?.detect(this.video, t0) ?? []
      } catch {
        hands = []
      }
      hands = this.smooth.apply(hands, t0)
      if(this.face && t0-this.lastFace>=Math.max(80,this.ema*3)){
        this.lastFace=t0
        try{const cue=this.face.detect(this.video,t0);if(cue)this.cb.onFace?.(cue)}catch{this.stop();this.cb.onState('error','Face tracking interrupted. Start again to retry.');return}
      }
      this.cb.onFrame?.(hands)
      if (hands.length) this.sawHandAt = t0
      this.handsNow = hands.length
      this.lastScore = hands.reduce((m, h) => Math.max(m, h.score), 0)
      for (const e of this.rec.feed({ t: t0, hands })) this.cb.onEvent(e)
      this.checkHint(t0)
    }
    const cost = performance.now() - t0
    this.ema = this.ema * 0.8 + cost * 0.2
    // Run at most ~20 fps and back off on slow devices so the page stays responsive.
    this.schedule(Math.max(0, Math.min(200, Math.max(50, this.ema * 2) - cost)))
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
