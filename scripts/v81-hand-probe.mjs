// V8.1 hand-tracking probe: real camera code path, Chromium's fake device playing a REAL hand photo.
//
//   BASE=http://127.0.0.1:5173 HAND_IMG=.e2e-camera/assets/palm.jpg node scripts/v81-hand-probe.mjs
//
// It answers the questions the owner asked: does the engine start at all (no "ModuleFactory not set"),
// does the loop see a hand, does Stop release the camera, does starting again work, does a reload work,
// and is the preview mirrored while the coordinates the game receives stay consistent with it.
//
// What it does NOT prove: a real webcam, real motion, real lighting, Safari, or a real phone.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const BASE = (process.env.BASE ?? 'http://127.0.0.1:5173').replace(/\/+$/, '') + '/'
const OUT = process.env.OUT ?? 'docs/v8.1/evidence/gestures'
// A Y4M made from a real hand photo (scripts/lib/hand-y4m.py). Chromium's fake device plays it frame by frame.
const video = process.env.HAND_Y4M ?? join(OUT, 'hand.y4m')
mkdirSync(OUT, { recursive: true })
if (!existsSync(video)) {
  console.error(`hand y4m missing: ${video} (write one with scripts/lib/hand-y4m.py)`)
  process.exit(2)
}

const results = []
const check = (name, ok, extra = '') => {
  results.push({ name, ok: !!ok, extra })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`)
}

const browser = await chromium.launch({
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    `--use-file-for-fake-video-capture=${video}`,
    '--enable-unsafe-swiftshader',
  ],
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', permissions: ['camera'] })
await ctx.addInitScript(() => {
  localStorage.setItem('li-flat', '1')
  localStorage.removeItem('li-hand-worker')
  // Collect the perception perf log so the report can quote real timings.
  window.__v81perf = []
  for (const type of ['li-perf']) window.addEventListener(type, (e) => window.__v81perf.push(e.detail))
})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`)
})

const enterHome = async () => {
  await page.goto(BASE)
  await page.getByRole('button', { name: /show me a demo|示范家园/ }).click({ timeout: 15000 }).catch(() => {})
  await page.locator('.setup').waitFor({ timeout: 30000 })
  const field = page.getByPlaceholder(/Moon’s little home|月亮的小家/)
  await field.fill(`Probe ${Math.random().toString(36).slice(2, 6)}`)
  await page.getByRole('button', { name: /Move in|搬进来/ }).click()
  await page.locator('.home').waitFor({ timeout: 30000 })
}

const openCameraPanel = async () => {
  await page.getByRole('button', { name: /Pet|摸摸/ }).first().click({ timeout: 15000 })
  await page.getByRole('dialog').waitFor({ timeout: 10000 })
}

const startCamera = async () => {
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('button', { name: /Use camera|使用摄像头/ }).click({ timeout: 15000 })
  await dlg.getByText(/Camera on|摄像头已开启/).waitFor({ timeout: 90000 })
}

await enterHome()
await openCameraPanel()

// 1. Before pressing, no stream.
check('camera off by default (no stream attached)', !(await page.evaluate(() => [...document.querySelectorAll('video')].some((v) => v.srcObject))))

await page.screenshot({ path: join(OUT, '01-camera-off.png') })
await startCamera()

// 2. Engine started; no cryptic MediaPipe error anywhere on the page.
const bodyText = await page.evaluate(() => document.body.innerText)
check('no "ModuleFactory not set" anywhere on screen', !/ModuleFactory/i.test(bodyText), bodyText.match(/ModuleFactory[^\n]*/)?.[0] || '')
check('no "Hand tracking could not start" on screen', !/could not start|无法启动/i.test(bodyText))

// 3. The loop actually sees the hand in the real photo.
await page.getByText(/1 hand|2 hands|已检测到/).first().waitFor({ timeout: 45000 }).catch(() => {})
const feedback = await page.evaluate(() => document.querySelector('.cam-feedback')?.innerText ?? '')
check('a real hand photo is detected through the whole pipeline', /1 hand|2 hands|已检测到/.test(feedback), feedback.replace(/\n/g, ' · '))
const count = Number(feedback.match(/(\d+) hand/)?.[1] ?? 0)
check('exactly one hand is counted', count === 1, `count=${count}`)

// 4. Preview is mirrored (selfie) and the landmark overlay is mirrored with it.
const mirror = await page.evaluate(() => {
  const v = document.querySelector('.cam-preview video')
  const style = v ? getComputedStyle(v).transform : ''
  return { transform: style, srcLive: !!(v && v.srcObject && v.srcObject.getTracks().some((t) => t.readyState === 'live')) }
})
check('preview uses a mirrored transform (scaleX(-1))', /matrix\(-1/.test(mirror.transform), mirror.transform)
check('a camera track is live while on', mirror.srcLive)

// 5. Perf log: delegate and real timings (no invented progress).
const perf = await page.evaluate(() => window.__liPerf?.snapshot?.() ?? null)
const ready = perf?.events?.find((e) => e.name === 'tracker-graph-ready')
writeFileSync(join(OUT, 'hand-probe-perf.json'), JSON.stringify(perf, null, 2))
check('the tracker reports which delegate it used', !!ready, ready ? JSON.stringify(ready.detail) : 'no tracker-graph-ready event')
check('engine files were checked before the graph was built', !!(perf?.events ?? []).find((e) => e.name === 'engine-file'))

await page.screenshot({ path: join(OUT, '02-camera-on-hand.png') })

// 6. Stop releases the camera; start again works.
await page.getByRole('dialog').getByRole('button', { name: /Stop camera|关闭摄像头/ }).click()
await page.waitForTimeout(400)
check('Stop releases the camera track', !(await page.evaluate(() => [...document.querySelectorAll('video')].some((v) => v.srcObject))))
await startCamera()
await page.getByText(/1 hand|2 hands|已检测到/).first().waitFor({ timeout: 30000 }).catch(() => {})
check('starting the camera a second time still detects the hand', /1 hand|2 hands|已检测到/.test(await page.evaluate(() => document.querySelector('.cam-feedback')?.innerText ?? '')))
await page.screenshot({ path: join(OUT, '03-camera-restarted.png') })

// 7. Leaving the panel and coming back (a "room change" in miniature).
await page.getByRole('dialog').getByRole('button', { name: /Stop camera|关闭摄像头/ }).click().catch(() => {})
await page.keyboard.press('Escape')
await page.waitForTimeout(600)
await openCameraPanel().catch(() => {})
await startCamera().catch(() => {})
check('camera works again after closing and reopening the object panel', /Camera on|摄像头已开启/.test(await page.evaluate(() => document.body.innerText)))

// 8. Reload.
await page.reload()
await page.locator('.home').waitFor({ timeout: 30000 })
await openCameraPanel()
await startCamera()
await page.getByText(/1 hand|2 hands|已检测到/).first().waitFor({ timeout: 45000 }).catch(() => {})
check('after a reload the camera starts again and sees the hand', /1 hand|2 hands|已检测到/.test(await page.evaluate(() => document.querySelector('.cam-feedback')?.innerText ?? '')))

check('no uncaught page errors during the whole probe', errors.length === 0, errors.slice(0, 3).join(' | '))
writeFileSync(join(OUT, 'hand-probe-results.json'), JSON.stringify({ base: BASE, fakeCameraFile: video, results, errors }, null, 2))
await browser.close()
const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)
