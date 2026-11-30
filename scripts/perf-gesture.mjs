// Gesture-pipeline performance scenarios in headless Chromium. Reads the dev/e2e-only log `window.__liPerf`
// (src/perception/perfLog.ts), so it needs an app built with `--mode e2e` (or the Vite dev server).
//
// WHAT THIS MEASURES: THIS machine, with SOFTWARE GL (swiftshader), Chromium's FAKE camera looping ONE still
// photo of a hand, a localhost server. It does not measure a real GPU, a phone, a real hand moving, a real
// network or a real camera driver. Do not quote these numbers as device performance.
//
//   npm run build:vendor   (copies the WASM files into public/vision/wasm, git-ignored)
//   npx vite build --mode e2e --outDir /projects/sandbox/shots-perf/dist-e2e --emptyOutDir
//   git checkout -- src/runtime/room.bundle.js .e2e-browser
//   APP_DIR=/projects/sandbox/shots-perf/dist-e2e DATA_DIR=/projects/sandbox/shots-perf/data-e2e node scripts/perf-gesture.mjs
//        (APP_DIR makes the script start `node server/index.ts` itself on BASE's port; without it, start a server yourself)
//   node scripts/perf-gesture.mjs                         # every scenario, worker OFF and ON, 3 runs each
//   SCENARIOS=cold,reopen RUNS=5 WORKER=off node scripts/perf-gesture.mjs
//
// Environment:  BASE (default http://127.0.0.1:8793)   FIXTURE (640x480 jpg of a hand)   RUNS (3)   WORKER (off|on|both)
//   GUM_DELAY_MS (simulate a person taking this long to press Allow; default 0)   SCENARIOS (comma list of: cold,prefetched,reload,reopen,switch,release,steady,steady3d)   STEADY_MS (60000)
//   OUT (json file for the raw results)   HEADED=1 (not for the record)
// Worker mode is the localStorage flag `li-hand-worker` = 1 (see src/perception/workerFlag.ts); default is off.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { go } from './lib/nav.mjs'

const BASE = (process.env.BASE ?? 'http://127.0.0.1:8793').replace(/\/+$/, '') + '/'
const FIXTURE = process.env.FIXTURE ?? '/projects/sandbox/shots-perf/fixtures/hands-640x480.jpg'
const RUNS = Number(process.env.RUNS ?? 3)
const STEADY_MS = Number(process.env.STEADY_MS ?? 60000)
const WORKERS = process.env.WORKER === 'on' ? [true] : process.env.WORKER === 'off' ? [false] : [false, true]
const ALL = ['cold', 'prefetched', 'reload', 'reopen', 'switch', 'release', 'steady', 'steady3d']
const SCENARIOS = (process.env.SCENARIOS ?? ALL.join(',')).split(',').filter(Boolean)
const OUT_DIR = process.env.OUT_DIR ?? '/projects/sandbox/shots-perf/results'
mkdirSync(OUT_DIR, { recursive: true })
if (!existsSync(FIXTURE)) {
  console.log(`NOT_TESTED  fixture photo missing (${FIXTURE}); set FIXTURE to a 640x480 jpg with a hand in it`)
  process.exit(2)
}
const mjpegFile = join(OUT_DIR, 'fixture.mjpeg')
{
  const b = readFileSync(FIXTURE)
  writeFileSync(mjpegFile, Buffer.concat(Array.from({ length: 150 }, () => b)))
}

// ---------- helpers ----------
const median = (a) => {
  const s = [...a].filter((x) => Number.isFinite(x)).sort((x, y) => x - y)
  if (!s.length) return NaN
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const fmt = (x) => (Number.isFinite(x) ? (Math.abs(x) >= 100 ? Math.round(x) : Math.round(x * 10) / 10) : 'n/a')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function descendants(root) {
  const kids = new Map()
  const stat = new Map()
  for (const pid of readdirSync('/proc').filter((x) => /^\d+$/.test(x))) {
    try {
      const raw = readFileSync(`/proc/${pid}/stat`, 'utf8')
      const rest = raw.slice(raw.lastIndexOf(')') + 2).split(' ')
      const ppid = Number(rest[1])
      stat.set(Number(pid), Number(rest[11]) + Number(rest[12])) // utime + stime in clock ticks
      kids.set(ppid, [...(kids.get(ppid) ?? []), Number(pid)])
    } catch {
      /* process went away */
    }
  }
  const out = []
  const walk = (p) => {
    out.push(p)
    for (const k of kids.get(p) ?? []) walk(k)
  }
  walk(root)
  return { pids: out, ticks: out.reduce((a, p) => a + (stat.get(p) ?? 0), 0) }
}
function browserPid() {
  for (const pid of readdirSync('/proc').filter((x) => /^\d+$/.test(x))) {
    try {
      const cmd = readFileSync(`/proc/${pid}/cmdline`, 'utf8')
      if (cmd.includes('ms-playwright') && cmd.includes('--remote-debugging-pipe') && !cmd.includes('--type=')) return Number(pid)
    } catch {
      /* gone */
    }
  }
  return null
}

const ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--enable-webgl',
  '--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream',
  `--use-file-for-fake-video-capture=${mjpegFile}`,
]

// Runs in every page before the app: flags, a getUserMedia spy (to check release from outside the app), and a
// main-thread responsiveness sampler (animation-frame gaps and long tasks) that scenarios switch on and off.
function initScript({ worker, flat, noPrefetch, gumDelay }) {
  localStorage.setItem('li-hand-worker', worker ? '1' : '0')
  if (flat) localStorage.setItem('li-flat', '1')
  else localStorage.removeItem('li-flat')
  if (noPrefetch) Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true })
  window.__streams = []
  const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
  navigator.mediaDevices.getUserMedia = async (c) => {
    if (gumDelay) await new Promise((r) => setTimeout(r, gumDelay))
    const s = await gum(c)
    window.__streams.push(s)
    return s
  }
  window.__sampler = {
    gaps: [],
    tasks: [],
    on: false,
    start() {
      this.gaps = []
      this.tasks = []
      this.on = true
      let last = 0
      const loop = (t) => {
        if (!this.on) return
        if (last) this.gaps.push(t - last)
        last = t
        requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
      try {
        this.po = new PerformanceObserver((l) => this.tasks.push(...l.getEntries().map((e) => e.duration)))
        this.po.observe({ type: 'longtask', buffered: false })
      } catch {
        /* long tasks not supported */
      }
    },
    stop() {
      this.on = false
      this.po?.disconnect()
      const g = [...this.gaps].sort((a, b) => a - b)
      const q = (p) => (g.length ? g[Math.min(g.length - 1, Math.floor((p / 100) * g.length))] : NaN)
      return { frames: g.length, gapP50: q(50), gapP95: q(95), gapMax: g[g.length - 1] ?? NaN, over50: g.filter((x) => x > 50).length, longTasks: this.tasks.length, longTaskTotal: this.tasks.reduce((a, b) => a + b, 0), longTaskMax: Math.max(0, ...this.tasks) }
    },
  }
}

async function newPage(browser, opts) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, locale: 'en-US', permissions: ['camera'] })
  await ctx.addInitScript(initScript, { ...opts, gumDelay: Number(process.env.GUM_DELAY_MS ?? 0) })
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(e.message))
  return page
}

async function enterHome(page, tag) {
  await page.goto(BASE)
  await page.getByRole('button', { name: /show me a demo|示范家园/ }).click({ timeout: 15000 }).catch(() => {})
  await page.locator('.setup').waitFor({ timeout: 60000 })
  await page.getByPlaceholder('Moon’s little home').fill(`Perf ${tag} ${Math.random().toString(36).slice(2, 6)}`)
  await page.getByRole('button', { name: 'Move in' }).click()
  await page.locator('.home').waitFor({ timeout: 60000 })
}

const perfHas = (page, name) => page.evaluate((n) => window.__liPerf.has(n), name)
const waitPerf = (page, name, timeout = 90000) => page.waitForFunction((n) => window.__liPerf.has(n), name, { timeout, polling: 100 })
const snap = (page) => page.evaluate(() => window.__liPerf.snapshot())
const ev = (s, name, nth = -1) => {
  const l = s.events.filter((e) => e.name === name)
  return nth < 0 ? l[l.length + nth] : l[nth]
}

async function openPet(page) {
  // In the 3D room the tour card may be up and hotspots move with the camera, so skip the tour and dispatch the click.
  await page.getByRole('button', { name: 'Skip tour' }).click({ timeout: 2000 }).catch(() => {})
  await page.getByRole('button', { name: /Pet/ }).first().dispatchEvent('click')
  return page.getByRole('dialog')
}
async function pressUse(dlg) {
  await dlg.getByRole('button', { name: 'Use camera for hand gestures' }).click()
}
async function openDraw(page) {
  await go(page, 'Letters')
  await page.getByRole('dialog').getByRole('button', { name: 'Write', exact: true }).waitFor()
  await page.waitForFunction(() => !document.querySelector('[role=dialog] .btn-primary.btn-small[disabled]'))
  await page.getByRole('dialog').getByRole('button', { name: 'Write', exact: true }).click()
  await page.getByRole('button', { name: 'Draw' }).click()
  return page.getByRole('dialog').last()
}
const closeDialog = (page) => page.getByRole('button', { name: 'Close' }).last().click()

async function liveTracks(page) {
  return page.evaluate(() => window.__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length)
}

/** The numbers of one start, read from the events recorded since the last reset. */
function startMetrics(s) {
  const acq = ev(s, 'tracker-acquired')
  const m = {
    toPermissionMs: ev(s, 'camera-permission')?.detail.sinceStartMs,
    toPlayingMs: ev(s, 'camera-playing')?.detail.sinceStartMs,
    toAssetsMs: ev(s, 'camera-assets-ready')?.detail.sinceStartMs,
    toOnMs: ev(s, 'camera-on')?.detail.sinceStartMs,
    toFirstInferenceMs: ev(s, 'first-inference')?.detail.sinceStartMs,
    firstInferenceCostMs: ev(s, 'first-inference')?.detail.inferMs,
    toFirstHandMs: ev(s, 'first-hand')?.detail.sinceStartMs,
    trackerReused: acq?.detail.reused,
    trackerAcquireMs: acq?.detail.ms,
    delegate: ev(s, 'camera-on')?.detail.delegate,
    trackerKind: ev(s, 'tracker-kind')?.detail.kind,
    workerFellBack: ev(s, 'worker-fallback') ? 1 : 0,
    workerFallbackWhy: ev(s, 'worker-fallback') ? `${ev(s, 'worker-fallback').detail.stage}: ${ev(s, 'worker-fallback').detail.message}` : undefined,
    workerFailedMsg: ev(s, 'worker-failed')?.detail.message,
  }
  const dl = s.events.filter((e) => e.name === 'model-download' && e.detail.file === 'hand_landmarker.task')
  m.handModelDownloadMs = dl[0]?.detail.ms
  m.handModelBytes = dl[0]?.detail.bytes
  m.engineMs = ev(s, 'engine-ready', 0)?.detail.ms
  m.trackerBuildMs = ev(s, 'tracker-built')?.detail.totalMs
  const wr = ev(s, 'worker-ready')?.detail
  if (wr) {
    m.workerStartMs = wr.totalMs
    m.workerGraphMs = wr.graphMs
    m.workerWarmFirstMs = wr.warmFirstMs
    m.workerWarmSecondMs = wr.warmSecondMs
  }
  m.graphMs = ev(s, 'tracker-graph-ready')?.detail.ms
  m.warmFirstMs = ev(s, 'tracker-warm')?.detail.firstMs
  m.warmSecondMs = ev(s, 'tracker-warm')?.detail.secondMs
  return m
}

// ---------- scenarios ----------
async function startAndWait(page, dlg) {
  await pressUse(dlg)
  await dlg.locator('.cam-feedback').waitFor({ timeout: 180000 }) // state 'on' (the "Camera on" light is also lit while loading)
  await waitPerf(page, 'first-hand', 60000).catch(() => {})
}

const S = {
  // Nothing prefetched (the page pretends to be on save-data), nothing pooled: the worst first start.
  async cold(browser, w) {
    const page = await newPage(browser, { worker: w, flat: true, noPrefetch: true })
    await enterHome(page, 'cold')
    const dlg = await openPet(page)
    await page.evaluate(() => window.__liPerf.reset())
    await startAndWait(page, dlg)
    const m = startMetrics(await snap(page))
    await page.context().close()
    return m
  },
  // Files already downloaded by the idle prefetch (the normal case), tracker not built yet. The prefetch only runs once
  // the 3D room is up (Home.tsx), so this scenario runs the 3D room; under software GL the app then picks the CPU delegate.
  async prefetched(browser, w) {
    const page = await newPage(browser, { worker: w, flat: false })
    await enterHome(page, 'pref')
    await page.waitForFunction(() => performance.getEntriesByName('li-prefetch-ready').length > 0, null, { timeout: 60000 })
    const pre = await snap(page)
    const dlg = await openPet(page)
    await page.evaluate(() => window.__liPerf.reset())
    await startAndWait(page, dlg)
    const m = startMetrics(await snap(page))
    m.prefetchModelMs = ev(pre, 'model-download')?.detail.ms
    m.prefetchEngineMs = ev(pre, 'engine-ready')?.detail.ms
    await page.context().close()
    return m
  },
  // Same browser, page reloaded: HTTP/service-worker cache warm, page-level tracker pool empty.
  async reload(browser, w) {
    const page = await newPage(browser, { worker: w, flat: true })
    await enterHome(page, 'reload')
    const d1 = await openPet(page)
    await startAndWait(page, d1)
    await page.reload()
    await page.locator('.home').waitFor({ timeout: 60000 })
    const dlg = await openPet(page)
    await page.evaluate(() => window.__liPerf.reset())
    await startAndWait(page, dlg)
    const m = startMetrics(await snap(page))
    await page.context().close()
    return m
  },
  // Start, Stop, Start again in the same page, inside the 60 s idle window: pooled tracker.
  async reopen(browser, w) {
    const page = await newPage(browser, { worker: w, flat: true })
    await enterHome(page, 'reopen')
    const dlg = await openPet(page)
    await startAndWait(page, dlg)
    await dlg.getByRole('button', { name: 'Stop camera' }).click()
    await dlg.getByRole('button', { name: 'Use camera for hand gestures' }).waitFor()
    await page.evaluate(() => window.__liPerf.reset())
    await startAndWait(page, dlg)
    const m = startMetrics(await snap(page))
    await page.context().close()
    return m
  },
  // Start in the Pet panel, Stop, close it, open the drawing pad in Letters, Start there: reused tracker across scenes?
  async switch(browser, w) {
    const page = await newPage(browser, { worker: w, flat: true })
    await enterHome(page, 'switch')
    const d1 = await openPet(page)
    await startAndWait(page, d1)
    await d1.getByRole('button', { name: 'Stop camera' }).click()
    await d1.getByRole('button', { name: 'Use camera for hand gestures' }).waitFor()
    await closeDialog(page)
    const d2 = await openDraw(page)
    await page.evaluate(() => window.__liPerf.reset())
    await startAndWait(page, d2)
    const m = startMetrics(await snap(page))
    await page.context().close()
    return m
  },
  // Release: Stop button, then closing the panel while the camera is still on, then leaving the page's tab hidden.
  async release(browser, w) {
    const page = await newPage(browser, { worker: w, flat: true })
    await enterHome(page, 'release')
    const dlg = await openPet(page)
    await startAndWait(page, dlg)
    const live1 = await liveTracks(page)
    await page.evaluate(() => window.__liPerf.reset())
    await dlg.getByRole('button', { name: 'Stop camera' }).click()
    await dlg.getByRole('button', { name: 'Use camera for hand gestures' }).waitFor()
    const afterStop = await liveTracks(page)
    const rel1 = ev(await snap(page), 'camera-release')?.detail
    const d2 = await openPet(page).catch(() => dlg)
    await startAndWait(page, d2)
    await page.evaluate(() => window.__liPerf.reset())
    await closeDialog(page) // leave the panel without pressing Stop
    await page.waitForTimeout(500)
    const afterClose = await liveTracks(page)
    const rel2 = ev(await snap(page), 'camera-release')?.detail
    // A hidden tab (simulated: the app listens for the visibilitychange event and reads document.hidden).
    const d3 = await openPet(page)
    await startAndWait(page, d3)
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForTimeout(300)
    const afterHidden = await liveTracks(page)
    await page.context().close()
    return {
      liveTracksWhileOn: live1,
      liveTracksAfterStop: afterStop,
      releaseMsStop: rel1?.ms,
      stopAllEnded: rel1?.allEnded ? 1 : 0,
      stopSrcObjectCleared: rel1?.srcObjectCleared ? 1 : 0,
      liveTracksAfterPanelClose: afterClose,
      releaseMsClose: rel2?.ms,
      closeAllEnded: rel2?.allEnded ? 1 : 0,
      liveTracksAfterTabHidden: afterHidden,
    }
  },
}

async function steady(browser, w, flat) {
  const page = await newPage(browser, { worker: w, flat })
  await enterHome(page, flat ? 'steady' : 'steady3d')
  const dlg = await openPet(page)
  await startAndWait(page, dlg)
  const start = startMetrics(await snap(page))
  await page.waitForTimeout(3000) // let the loop settle before the window
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
  await page.evaluate(() => {
    window.__liPerf.reset()
    window.__sampler.start()
  })
  const root = browserPid()
  const c0 = root ? descendants(root) : null
  const m0 = await metrics()
  const t0 = Date.now()
  await page.waitForTimeout(STEADY_MS)
  const wall = (Date.now() - t0) / 1000
  const m1 = await metrics()
  const c1 = root ? descendants(root) : null
  const resp = await page.evaluate(() => window.__sampler.stop())
  const s = await snap(page)
  const heap = await page.evaluate(() => performance.memory?.usedJSHeapSize)
  const stillOn = await dlg.getByText(/Camera on/).isVisible()
  const out = {
    delegate: start.delegate,
    trackerKind: start.trackerKind,
    workerFellBack: s.events.some((e) => e.name === 'worker-fallback') ? 1 : start.workerFellBack,
    stillOn: stillOn ? 1 : 0,
    roomCanvasAtEnd: await page.locator('canvas.room-canvas').count(),
    windowS: wall,
    inferP50: s.series['infer-ms']?.p50,
    inferP95: s.series['infer-ms']?.p95,
    inferMax: s.series['infer-ms']?.max,
    inferN: s.series['infer-ms']?.n,
    intervalP50: s.series['frame-interval-ms']?.p50,
    intervalP95: s.series['frame-interval-ms']?.p95,
    analysedPerSec: (s.series['infer-ms']?.n ?? 0) / wall,
    ticksSkippedSameFrame: s.counters['tick-skipped-same-frame'] ?? 0,
    videoFramesUnanalysedPerSec: (s.counters['video-frames-unanalysed'] ?? 0) / wall,
    framesDroppedBusyPerSec: (s.counters['worker-frames-dropped-busy'] ?? 0) / wall,
    rafGapP50: resp.gapP50,
    rafGapP95: resp.gapP95,
    rafGapMax: resp.gapMax,
    rafFrames: resp.frames,
    rafGapsOver50ms: resp.over50,
    longTasks: resp.longTasks,
    longTaskTotalMs: resp.longTaskTotal,
    longTaskMaxMs: resp.longTaskMax,
    mainThreadBusyPct: ((m1.TaskDuration - m0.TaskDuration) / wall) * 100,
    mainThreadScriptPct: ((m1.ScriptDuration - m0.ScriptDuration) / wall) * 100,
    allProcessesCpuPct: c0 && c1 ? ((c1.ticks - c0.ticks) / 100 / wall) * 100 : NaN,
    rateLevelChanges: s.events.filter((e) => e.name === 'rate-level').length,
    rateLevelEnd: s.events.filter((e) => e.name === 'rate-level').at(-1)?.detail.to,
    workerRoundTripP50: s.series['worker-roundtrip-ms']?.p50,
    workerInferP50: s.series['worker-infer-ms']?.p50,
    workerCaptureP50: s.series['worker-capture-ms']?.p50,
    jsHeapMB: heap ? heap / 1048576 : NaN,
    errors: page.errors.length,
  }
  await page.context().close()
  return out
}
S.steady = (b, w) => steady(b, w, true)
S.steady3d = (b, w) => steady(b, w, false)

// ---------- server ----------
let server = null
if (process.env.APP_DIR) {
  server = spawn('node', ['server/index.ts'], { env: { ...process.env, PORT: new URL(BASE).port, DATA_DIR: process.env.DATA_DIR ?? join(OUT_DIR, 'data'), APP_DIR: process.env.APP_DIR }, stdio: 'ignore' })
  process.on('exit', () => server.kill())
  for (let i = 0; i < 100; i++) {
    if (await fetch(BASE).then((r) => r.ok, () => false)) break
    await sleep(100)
  }
}

// ---------- run ----------
const results = [] // {scenario, worker, run, metrics}
const t00 = Date.now()
console.log(`# perf-gesture  ${new Date().toISOString()}`)
console.log(`# CONDITIONS: headless Chromium (software GL / swiftshader), Chromium FAKE camera looping ONE still photo (${FIXTURE}), localhost server, ${RUNS} run(s) per cell, ${process.platform} ${process.arch}, ${(await import('node:os')).cpus().length} CPUs`)
console.log('# NOT a real GPU, phone, real hand motion, camera driver or network. Do not quote as device performance.')
for (const name of SCENARIOS) {
  if (!S[name]) {
    console.log(`unknown scenario ${name}`)
    continue
  }
  for (let run = 1; run <= RUNS; run++) {
    for (const w of WORKERS) {
      const browser = await chromium.launch({ args: ARGS, headless: process.env.HEADED !== '1', timeout: 60000 })
      const watchdog = setTimeout(() => browser.close().catch(() => {}), STEADY_MS + 240000)
      try {
        const metrics = await S[name](browser, w)
        results.push({ scenario: name, worker: w, run, metrics })
        console.log(`  ran ${name} worker=${w ? 'on' : 'off'} run ${run}/${RUNS}  (${Math.round((Date.now() - t00) / 1000)}s elapsed)`)
      } catch (e) {
        results.push({ scenario: name, worker: w, run, error: String(e.message ?? e).split('\n')[0] })
        console.log(`  FAILED ${name} worker=${w ? 'on' : 'off'} run ${run}: ${String(e.message ?? e).split('\n')[0]}`)
      } finally {
        clearTimeout(watchdog)
        await browser.close().catch(() => {})
      }
    }
  }
}

// ---------- report ----------
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
writeFileSync(join(OUT_DIR, `perf-${stamp}.json`), JSON.stringify({ conditions: { fixture: FIXTURE, runs: RUNS, steadyMs: STEADY_MS, scenarios: SCENARIOS }, results }, null, 1))
console.log('\n## Results: median [min..max] over runs. Times in ms unless the name says otherwise.')
for (const name of SCENARIOS) {
  for (const w of WORKERS) {
    const rows = results.filter((r) => r.scenario === name && r.worker === w)
    const ok = rows.filter((r) => r.metrics)
    console.log(`\n### ${name}  worker=${w ? 'ON' : 'OFF'}  (${ok.length}/${rows.length} runs ok${rows.some((r) => r.error) ? '; errors: ' + rows.filter((r) => r.error).map((r) => r.error).join(' | ') : ''})`)
    const keys = [...new Set(ok.flatMap((r) => Object.keys(r.metrics)))]
    for (const k of keys) {
      const vals = ok.map((r) => r.metrics[k])
      if (vals.every((v) => typeof v === 'string' || v === undefined)) {
        console.log(`  ${k.padEnd(30)} ${[...new Set(vals)].join(', ')}`)
        continue
      }
      const nums = vals.filter((v) => typeof v === 'number' && Number.isFinite(v))
      if (!nums.length) {
        console.log(`  ${k.padEnd(30)} n/a`)
        continue
      }
      console.log(`  ${k.padEnd(30)} ${fmt(median(nums))}  [${fmt(Math.min(...nums))}..${fmt(Math.max(...nums))}]  n=${nums.length}`)
    }
  }
}
console.log(`\nraw: ${join(OUT_DIR, `perf-${stamp}.json`)}   total ${Math.round((Date.now() - t00) / 1000)}s`)
process.exit(results.some((r) => r.error) ? 1 : 0)
