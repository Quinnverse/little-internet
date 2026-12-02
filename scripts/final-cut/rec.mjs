// Frame-stepped screen recorder for the competition film.
//
// Why not Playwright's recordVideo: in a headless sandbox the 3D room renders at about 5 frames per second, and
// the app caps its animation step, so a real-time recording plays in slow motion and stutters. Here the page clock
// is paused and moved forward one video frame at a time (`clock.fastForward`), the page renders exactly once per
// frame, and a screenshot is saved. The result is a smooth 25 fps film at the right speed, of the real product,
// driven through the real UI. Nothing is composited into the frames except: a visible cursor, the narration
// caption, and (optionally) a one-line note. CSS animations are stepped on the same virtual clock.
//
// What this is not: a recording of real-time performance. Load times and frame rate are not shown by this film.
//
// FILM_MODE=realtime is the other mode, for a machine with a GPU (the owner's Mac): no virtual clock, no
// frame stepping, a normal headed browser, Playwright's own video. The same segment scripts run unchanged.
// Spans the script marks as `quiet` (loading) are not removed here; they are written to the segment's JSON as
// `cuts`, and compose.mjs drops them. Real-time performance is whatever the machine does.
import { chromium } from 'playwright'
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const ROOT = resolve(here, '..', '..')
export const WORK = resolve(process.env.FILM_WORK ?? resolve(ROOT, '.film-work'))
export const FFMPEG = process.env.FFMPEG ?? 'ffmpeg'
export const BASE = (process.env.BASE ?? 'http://127.0.0.1:8787').replace(/\/$/, '')
export const FPS = 25
const LINES = JSON.parse(readFileSync(resolve(here, 'narration.json'), 'utf8'))
const DURS = existsSync(resolve(here, 'durations.json')) ? JSON.parse(readFileSync(resolve(here, 'durations.json'), 'utf8')) : {}
export const lineText = (id) => LINES.find((l) => l.id === id)?.text ?? ''

const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars']

/** Everything injected into every page: flags, the animation stepper, the cursor, the caption. */
function pageInit() {
  try {
    localStorage.setItem('li-language', 'en')
    localStorage.setItem('li-guide', '0')
    localStorage.setItem('li-guide-v2', JSON.stringify({ done: {}, closed: { 1: true, 2: true } }))
  } catch {}
  // CSS animations and transitions follow the virtual clock, not the wall clock.
  const starts = new WeakMap()
  window.__stepAnims = () => {
    const now = performance.now()
    for (const a of document.getAnimations()) {
      let s = starts.get(a)
      if (s === undefined) { s = now - Number(a.currentTime || 0); starts.set(a, s) }
      try { a.pause(); a.currentTime = Math.max(0, now - s) } catch {}
    }
  }
  const mount = () => {
    if (document.getElementById('film-style') || !document.head || !document.body) return
    const st = document.createElement('style')
    st.id = 'film-style'
    st.textContent = `
      .guide,.boo-tour{display:none!important}
      #film-cursor{position:fixed;z-index:2147483647;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;pointer-events:none;opacity:0;
        background:radial-gradient(circle at 50% 50%,rgba(255,246,224,.95),rgba(255,214,150,.45) 45%,rgba(255,190,120,0) 70%);box-shadow:0 0 14px 4px rgba(255,206,140,.35)}
      #film-cursor.on{opacity:1}
      #film-cursor::after{content:'';position:absolute;inset:9px;border-radius:50%;background:#fff8e8;box-shadow:0 0 8px #ffd9a0}
      #film-cursor.tap{transform:scale(.7)}
      #film-cap{position:fixed;z-index:2147483645;left:50%;bottom:26px;transform:translateX(-50%);max-width:min(900px,86vw);padding:10px 18px;border-radius:10px;
        background:rgba(10,12,24,.74);color:#fbf3e0;font:500 19px/1.4 Georgia,'Times New Roman',serif;text-align:center;pointer-events:none;opacity:0;letter-spacing:.005em;text-shadow:0 1px 2px rgba(0,0,0,.5)}
      #film-cap.on{opacity:1}
      #film-note{position:fixed;z-index:2147483645;left:50%;top:14px;transform:translateX(-50%);max-width:560px;text-align:center;padding:7px 12px;border-radius:8px;background:rgba(10,12,24,.66);color:#e9dfc8;
        font:500 13px/1.35 ui-sans-serif,system-ui,sans-serif;pointer-events:none;opacity:0}
      #film-note.on{opacity:1}`
    document.head.appendChild(st)
    for (const [id, cls] of [['film-cursor', ''], ['film-cap', ''], ['film-note', '']]) {
      const d = document.createElement('div'); d.id = id; if (cls) d.className = cls; document.body.appendChild(d)
    }
  }
  document.addEventListener('DOMContentLoaded', mount)
  new MutationObserver(mount).observe(document, { childList: true, subtree: true })
}

export class Film {
  /** @param {{ name: string, w?: number, h?: number, time?: string, profile?: string, fresh?: boolean, keepFrames?: boolean }} o */
  constructor(o) {
    this.name = o.name
    this.realtime = process.env.FILM_MODE === 'realtime'
    this._n = 0
    this.cuts = []
    this.w = o.w ?? 1280
    this.h = o.h ?? 720
    this.time = o.time ?? '2026-12-02T22:40:00'
    this.profile = resolve(WORK, 'profile')
    this.fresh = !!o.fresh
    this.dir = resolve(WORK, 'frames', o.name)
    this.cues = []
    this.speech = null // { id, endFrame }
    this.marks = []
    this.cur = [640, 360]
    this.t0 = Date.now()
  }

  get n() { return this.realtime ? Math.max(this._n, Math.floor((Date.now() - this.tv) / (1000 / FPS))) : this._n }
  set n(v) { this._n = v }

  async start() {
    rmSync(this.dir, { recursive: true, force: true })
    mkdirSync(this.dir, { recursive: true })
    if (this.fresh) rmSync(this.profile, { recursive: true, force: true })
    if (this.realtime) {
      this.videoDir = resolve(WORK, 'video', this.name); rmSync(this.videoDir, { recursive: true, force: true }); mkdirSync(this.videoDir, { recursive: true })
      this.ctx = await chromium.launchPersistentContext(this.profile, {
        headless: process.env.FILM_HEADLESS === '1', viewport: { width: this.w, height: this.h }, locale: 'en-US', acceptDownloads: true, deviceScaleFactor: 1,
        recordVideo: { dir: this.videoDir, size: { width: this.w, height: this.h } }, args: process.env.FILM_HEADLESS === '1' ? GL : ['--hide-scrollbars', '--ignore-gpu-blocklist'],
      })
      await this.ctx.addInitScript(pageInit)
      this.page = this.ctx.pages()[0] ?? (await this.ctx.newPage())
      this.tv = Date.now()
    } else {
      this.ctx = await chromium.launchPersistentContext(this.profile, {
        headless: true, viewport: { width: this.w, height: this.h }, locale: 'en-US', acceptDownloads: true, deviceScaleFactor: 1, args: GL,
      })
      this.page = this.ctx.pages()[0] ?? (await this.ctx.newPage())
      await this.ctx.addInitScript(pageInit)
      await this.page.clock.install({ time: new Date(this.time) })
    }
    this.page.setDefaultTimeout(60000)
    this.page.on('pageerror', (e) => console.log('  pageerror:', String(e.message).slice(0, 160)))
    return this
  }

  /** Real-time work (loading, saving): the clock runs, nothing is recorded. */
  async quiet(fn) {
    if (this.realtime) {
      const a = (Date.now() - this.tv) / 1000
      try { return await fn() } finally { this.cuts.push([+a.toFixed(2), +((Date.now() - this.tv) / 1000).toFixed(2)]) }
    }
    await this.resume()
    try { return await fn() } finally { await this.pause() }
  }
  async resume() { try { await this.page.clock.resume() } catch {} ; this.paused = false }
  async pause() {
    if (this.paused) return
    const now = await this.page.evaluate(() => Date.now())
    try { await this.page.clock.pauseAt(new Date(now + 250)) } catch (e) { if (!/past|already/i.test(String(e))) throw e }
    this.paused = true
  }

  /** One video frame: advance the page clock, step CSS animations, save a JPEG. */
  async frame() {
    if (this.realtime) {
      await this.syncOverlay()
      await new Promise((r) => setTimeout(r, 1000 / FPS))
      return
    }
    if (!this.paused) await this.pause()
    await this.page.clock.fastForward(Math.round(1000 / FPS))
    if (!process.env.FILM_NO_ANIMSTEP) await this.page.evaluate(() => window.__stepAnims?.()).catch(() => {})
    await this.syncOverlay()
    let buf
    for (let attempt = 1; ; attempt++) {
      try { buf = await this.page.screenshot({ type: 'jpeg', quality: 92, timeout: 30000 }); break } catch (e) {
        console.log(`  screenshot attempt ${attempt} failed at frame ${this.n}: ${String(e.message).split('\n')[0]}`)
        const alive = await Promise.race([this.page.evaluate(() => document.body.innerText.slice(0, 160)), new Promise((r) => setTimeout(() => r('MAIN THREAD NOT RESPONDING'), 6000))]).catch((x) => 'eval error ' + x.message)
        console.log('    page says:', JSON.stringify(alive))
        if (attempt === 1) {
          const info = await this.page.evaluate(() => ({ anims: document.getAnimations().length, dialogs: [...document.querySelectorAll('[role=dialog],.sheet')].map((d) => (d.getAttribute('aria-label') || d.className) + ':' + d.innerText.slice(0, 80)), canv: document.querySelectorAll('canvas').length, now: performance.now() })).catch((x) => 'eval fail ' + x.message)
          console.log('    info:', JSON.stringify(info))
          const clip = await this.page.screenshot({ clip: { x: 0, y: 0, width: 120, height: 80 }, timeout: 8000 }).then(() => 'clip ok').catch((x) => 'clip fail')
          console.log('    clipped screenshot:', clip)
        }
        if (attempt >= 4) throw e
        await this.page.evaluate(() => void document.body.offsetHeight).catch(() => {})
      }
    }
    writeFileSync(resolve(this.dir, String(this.n).padStart(5, '0') + '.jpg'), buf)
    this._n++
  }
  async syncOverlay() {
    const sp = this.speech
    const speaking = sp && this.n < sp.endFrame
    const cap = speaking ? sp.text : ''
    const note = this.noteText ?? ''
    if (cap === this._cap && note === this._note) return
    this._cap = cap; this._note = note
    await this.page.evaluate(([c, nt]) => {
      const a = document.getElementById('film-cap'); if (a) { a.textContent = c; a.classList.toggle('on', !!c) }
      const b = document.getElementById('film-note'); if (b) { b.textContent = nt; b.classList.toggle('on', !!nt) }
    }, [cap, note]).catch(() => {})
  }
  async hold(sec) { const k = Math.round(sec * FPS); for (let i = 0; i < k; i++) await this.frame() }
  async frames(k) { for (let i = 0; i < k; i++) await this.frame() }
  /** Frame until the predicate (run in the page) is truthy. Fails after `maxSec` of film time. */
  async until(fn, arg, maxSec = 40) {
    const max = Math.round(maxSec * FPS)
    for (let i = 0; i < max; i++) {
      if (await this.page.evaluate(fn, arg).catch(() => false)) return
      await this.frame()
    }
    throw new Error(`until() timed out after ${maxSec}s of film: ${String(fn).slice(0, 120)}`)
  }
  async untilVisible(locator, maxSec = 40) {
    const max = Math.round(maxSec * FPS)
    for (let i = 0; i < max; i++) {
      if (await locator.first().isVisible().catch(() => false)) return
      await this.frame()
    }
    throw new Error(`untilVisible() timed out: ${locator}`)
  }

  // ---------------------------------------------------------------- narration
  /** Start a narration line at this frame. Waits for the previous line to finish first. */
  async say(id, { gap = 0.3 } = {}) {
    await this.finishSpeech(gap)
    const dur = DURS[id]
    if (!dur) throw new Error(`no duration for ${id}; run tts.py`)
    this.speech = { id, text: lineText(id), startFrame: this.n, endFrame: this.n + Math.ceil(dur * FPS) }
    this.cues.push({ id, frame: this.n, dur })
    console.log(`  say ${id} @${(this.n / FPS).toFixed(1)}s (${dur}s)`)
  }
  async finishSpeech(gap = 0) {
    if (this.speech) while (this.n < this.speech.endFrame) await this.frame()
    this.speech = null
    if (gap) await this.hold(gap)
  }
  async note(text) { this.noteText = text }
  mark(label) { this.marks.push({ label, frame: this.n }); console.log(`  mark ${label} @${(this.n / FPS).toFixed(1)}s`) }

  // ---------------------------------------------------------------- input (visible cursor, real events)
  async cursorTo(x, y) {
    this.cur = [x, y]
    await this.page.mouse.move(x, y)
    await this.page.evaluate(([px, py]) => { const c = document.getElementById('film-cursor'); if (c) { c.classList.add('on'); c.style.left = px + 'px'; c.style.top = py + 'px' } }, [x, y]).catch(() => {})
  }
  async hideCursor() { await this.page.evaluate(() => document.getElementById('film-cursor')?.classList.remove('on')).catch(() => {}) }
  /** Move the pointer to (x,y) over `sec` seconds of film, with easing. */
  async glide(x, y, sec = 0.6) {
    const k = Math.max(1, Math.round(sec * FPS)); const [fx, fy] = this.cur
    for (let i = 1; i <= k; i++) { const t = i / k, e = t * t * (3 - 2 * t); await this.cursorTo(fx + (x - fx) * e, fy + (y - fy) * e); await this.frame() }
  }
  async pressAt(x, y) { await this.cursorTo(x, y); await this.page.evaluate(() => document.getElementById('film-cursor')?.classList.add('tap')).catch(() => {}); await this.page.mouse.down(); await this.frame() }
  async release() { await this.page.mouse.up(); await this.page.evaluate(() => document.getElementById('film-cursor')?.classList.remove('tap')).catch(() => {}); await this.frame() }
  async tap(x, y, glideSec = 0.5) { await this.glide(x, y, glideSec); await this.pressAt(x, y); await this.release(); await this.frames(2) }
  async box(locator) {
    try { await locator.first().waitFor({ state: 'visible', timeout: 20000 }) } catch (e) {
      mkdirSync(WORK, { recursive: true })
      await this.page.screenshot({ path: resolve(WORK, 'failure.png') }).catch(() => {})
      console.log('  FAILED waiting for', String(locator), '- screenshot at', resolve(WORK, 'failure.png'))
      throw e
    }
    await locator.first().scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {})
    const b = await locator.first().boundingBox()
    if (!b) throw new Error('no bounding box for ' + locator)
    return b
  }
  /** Glide to the middle of an element and click it with real pointer events. */
  async click(locator, glideSec = 0.55) {
    const at = (b) => [b.x + b.width / 2, b.y + Math.min(b.height / 2, 40)]
    const b1 = await this.box(locator)
    let [x, y] = at(b1)
    await this.glide(x, y, glideSec)
    // Panels slide and fade on the stepped clock; if the target moved while the pointer travelled, follow it.
    for (let i = 0; i < 4; i++) {
      const b2 = await locator.first().boundingBox().catch(() => null)
      if (!b2) break
      const [nx, ny] = at(b2)
      if (Math.hypot(nx - x, ny - y) <= 3) break
      ;[x, y] = [nx, ny]
      await this.glide(x, y, 0.2)
    }
    await this.pressAt(x, y); await this.release(); await this.frames(2)
  }
  /** Type into the focused or given field, visibly, a few characters per frame. */
  async type(locator, text, cps = 28) {
    await this.click(locator, 0.4)
    const per = Math.max(1, Math.round(cps / FPS))
    await locator.first().fill('')
    for (let i = 0; i < text.length; i += per) { await this.page.keyboard.insertText(text.slice(i, i + per)); await this.frame() }
    await this.frames(4)
  }
  /** A drag with real pointer events from one point to another. */
  async drag(from, to, sec = 0.9, { steps } = {}) {
    await this.glide(from[0], from[1], 0.45)
    await this.pressAt(from[0], from[1])
    const k = steps ?? Math.max(2, Math.round(sec * FPS))
    for (let i = 1; i <= k; i++) { const t = i / k, e = t * t * (3 - 2 * t); await this.cursorTo(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e); await this.frame() }
    await this.release()
  }

  // ---------------------------------------------------------------- finish
  /** Encode the frames of this segment to <name>.mp4 and write its cues and marks next to it. */
  async finish() {
    const out = resolve(WORK, 'segments'); mkdirSync(out, { recursive: true })
    const mp4 = resolve(out, this.name + '.mp4')
    if (this.realtime) {
      const total = (Date.now() - this.tv) / 1000
      const video = this.page.video()
      await this.ctx.close()
      const webm = await video.path()
      const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', webm, '-r', String(FPS), '-vf', `scale=${this.w}:${this.h}`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], { stdio: 'inherit' })
      if (r.status !== 0) throw new Error('ffmpeg failed')
      writeFileSync(resolve(out, this.name + '.json'), JSON.stringify({ name: this.name, mode: 'realtime', fps: FPS, seconds: +total.toFixed(2), cues: this.cues, marks: this.marks, cuts: this.cuts }, null, 2))
      console.log(`segment ${this.name} (realtime): ${total.toFixed(1)}s, ${this.cuts.length} loading span(s) to cut -> ${mp4}`)
      return
    }
    await this.ctx.close()
    const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', resolve(this.dir, '%05d.jpg'), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], { stdio: 'inherit' })
    if (r.status !== 0) throw new Error('ffmpeg failed')
    writeFileSync(resolve(out, this.name + '.json'), JSON.stringify({ name: this.name, mode: 'stepped', fps: FPS, frames: this.n, seconds: this.n / FPS, cues: this.cues, marks: this.marks, cuts: [] }, null, 2))
    console.log(`segment ${this.name}: ${this.n} frames, ${(this.n / FPS).toFixed(1)}s, wall ${((Date.now() - this.t0) / 60000).toFixed(1)} min -> ${mp4}`)
  }
}
