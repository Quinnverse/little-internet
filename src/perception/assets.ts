/**
 * Everything the camera features download, in one place.
 *
 * Why this file exists: loading used to start only after the owner pressed "Use camera", ran as one
 * long chain (permission, video, hand model, face model), downloaded the model by path inside MediaPipe
 * (so a failed GPU attempt downloaded it again for the CPU fallback), and showed a fixed "about 20 MB"
 * sentence. Here the downloads are shared promises that can start early, run in parallel, report real
 * bytes, and are reused by every consumer in the page.
 *
 * Nothing in here touches the camera. Downloading a model is not using the camera.
 */

import { perfEvent } from './perfLog.ts'

declare const __VISION_BASE__: string | undefined

/** Content-hashed directory in production builds (`vision/<release>/`), plain `vision/` in dev. */
export const visionBase = (): string => (typeof __VISION_BASE__ === 'string' ? __VISION_BASE__ : 'vision/')
export const visionUrl = (path: string): string => new URL(visionBase() + path, document.baseURI).href

export type LoadProgress = { phase: 'engine' | 'model' | 'warmup'; what: string; loaded?: number; total?: number }
type Listener = (p: LoadProgress) => void

const listeners = new Set<Listener>()
/** Subscribes to download progress. Returns the unsubscribe function. */
export function onVisionProgress(fn: Listener): () => void {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
const emit = (p: LoadProgress) => listeners.forEach((fn) => fn(p))

type Kit = typeof import('@mediapipe/tasks-vision')
let kit: Promise<Kit> | null = null
let fileset: Promise<Awaited<ReturnType<Kit['FilesetResolver']['forVisionTasks']>>> | null = null
const models = new Map<string, Promise<Uint8Array>>()

/** The MediaPipe JS module, loaded once. */
export function loadKit(): Promise<Kit> {
  return (kit ??= import('@mediapipe/tasks-vision'))
}

/**
 * The WebAssembly fileset. `forVisionTasks` itself only builds paths; the wasm is fetched here so it is in
 * the HTTP and service-worker cache before `createFromOptions` needs it.
 */
export function loadFileset() {
  return (fileset ??= (async () => {
    performance.mark('li-engine-start')
    const t0 = performance.now()
    const [mod] = await Promise.all([loadKit(), warmEngineFiles()])
    const f = await mod.FilesetResolver.forVisionTasks(visionUrl('wasm'))
    performance.mark('li-engine-ready')
    perfEvent('engine-ready', { ms: Math.round(performance.now() - t0) })
    return f
  })().catch((e) => {
    fileset = null
    throw e
  }))
}

async function warmEngineFiles(): Promise<void> {
  emit({ phase: 'engine', what: 'engine' })
  // Fetch the two files MediaPipe will execute and check they are what they claim to be. A dev server that answers a
  // missing file with index.html (200, text/html) used to surface as MediaPipe's "ModuleFactory not set"; this turns it
  // into one sentence the owner can act on. Both are fetched with the same URL MediaPipe uses, so its request is a cache hit.
  await Promise.all([
    inspect(visionUrl('wasm/vision_wasm_internal.js'), 'js'),
    inspect(visionUrl('wasm/vision_wasm_internal.wasm'), 'wasm'),
  ])
}

const ENGINE_HELP =
  'The hand-tracking engine files are missing or are being served as a web page instead of code. ' +
  'Run "npm run build:vendor" (or restart with "npm run dev", which now does it for you), then reload. ' +
  'Mouse, touch and keyboard still work without the camera.'

/** Reads the file to the end (so it lands in the HTTP/service-worker cache) while checking its first bytes. */
async function inspect(url: string, kind: 'js' | 'wasm'): Promise<void> {
  const t0 = performance.now()
  let res: Response
  try {
    res = await fetch(url, { cache: 'no-cache' })
  } catch {
    throw new Error(`${ENGINE_HELP} (could not reach ${url})`)
  }
  if (!res.ok) throw new Error(`${ENGINE_HELP} (${res.status} for ${url})`)
  const type = res.headers.get('content-type') ?? ''
  if (type.includes('text/html')) throw new Error(`${ENGINE_HELP} (${url} returned a web page)`)
  const reader = res.body?.getReader()
  if (!reader) return
  let bytes = 0
  let head = new Uint8Array(0)
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (!head.length && value) head = value.slice(0, 512)
    bytes += value.byteLength
  }
  performance.mark(`li-engine-file-${kind}`)
  perfEvent('engine-file', { file: url.split('/').pop(), ms: Math.round(performance.now() - t0), bytes })
  if (kind === 'js') {
    const start = new TextDecoder().decode(head).trimStart().toLowerCase()
    if (bytes < 100_000) throw new Error(`${ENGINE_HELP} (${url} is only ${bytes} bytes)`)
    if (start.startsWith('<!doctype') || start.startsWith('<html')) throw new Error(`${ENGINE_HELP} (${url} is HTML)`)
  } else {
    if (bytes < 1_000_000) throw new Error(`${ENGINE_HELP} (${url} is only ${bytes} bytes)`)
    if (!(head[0] === 0x00 && head[1] === 0x61 && head[2] === 0x73 && head[3] === 0x6d)) throw new Error(`${ENGINE_HELP} (${url} is not a wasm binary)`)
  }
}

/**
 * Model bytes, downloaded once per page with real byte progress. Handing MediaPipe the bytes (instead of a
 * path) means a GPU-to-CPU fallback or a restarted camera never downloads the model again.
 */
export function loadModel(name: 'hand_landmarker.task' | 'face_landmarker.task'): Promise<Uint8Array> {
  let p = models.get(name)
  if (!p) {
    p = (async () => {
      performance.mark(`li-model-${name}-start`)
      const t0 = performance.now()
      const res = await fetch(visionUrl(name), { cache: 'no-cache' })
      if (!res.ok || !res.body) throw new Error(`Could not download ${name} (${res.status}). Run "npm run build:vendor", then reload.`)
      if ((res.headers.get('content-type') ?? '').includes('text/html')) throw new Error(`Could not download ${name}: the server returned a web page instead of the model. Run "npm run build:vendor", then reload.`)
      const total = Number(res.headers.get('content-length')) || undefined
      const reader = res.body.getReader()
      const chunks: Uint8Array[] = []
      let loaded = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        loaded += value.byteLength
        emit({ phase: 'model', what: name, loaded, ...(total ? { total } : {}) })
      }
      const out = new Uint8Array(loaded)
      let at = 0
      for (const c of chunks) {
        out.set(c, at)
        at += c.byteLength
      }
      performance.mark(`li-model-${name}-ready`, { detail: { bytes: loaded } })
      perfEvent('model-download', { file: name, ms: Math.round(performance.now() - t0), bytes: loaded })
      return out
    })().catch((e) => {
      models.delete(name)
      throw e
    })
    models.set(name, p)
  }
  return p
}

/** Start everything the hand (and optionally face) trackers need. Safe to call repeatedly. */
export function preloadVision(opts: { hands?: boolean; face?: boolean } = { hands: true }): Promise<unknown> {
  const jobs: Promise<unknown>[] = [loadFileset()]
  if (opts.hands !== false) jobs.push(loadModel('hand_landmarker.task'))
  if (opts.face) jobs.push(loadModel('face_landmarker.task'))
  return Promise.all(jobs)
}

/** Whether a background download is acceptable on this connection. The owner's data plan comes first. */
export function mayPrefetch(): boolean {
  const c = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string; type?: string } }).connection
  if (c?.saveData) return false
  if (c?.effectiveType && /^(slow-2g|2g|3g)$/.test(c.effectiveType)) return false
  if (c?.type === 'cellular') return false
  return true
}

let scheduled = false
/**
 * Prefetch while the browser is idle, once the room is up. Returns a cancel function. It downloads files only;
 * it never creates a tracker and never asks for the camera.
 */
export function prefetchVisionWhenIdle(): () => void {
  if (scheduled || !mayPrefetch()) return () => undefined
  scheduled = true
  const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void })
  let cancelled = false
  const run = () => {
    if (cancelled) return
    performance.mark('li-prefetch-start')
    void preloadVision({ hands: true }).then(() => performance.mark('li-prefetch-ready')).catch(() => (scheduled = false))
  }
  const id = idle.requestIdleCallback ? idle.requestIdleCallback(run, { timeout: 8000 }) : window.setTimeout(run, 3000)
  return () => {
    cancelled = true
    scheduled = false
    if (idle.requestIdleCallback && idle.cancelIdleCallback) idle.cancelIdleCallback(id)
    else window.clearTimeout(id)
  }
}
