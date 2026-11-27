// The gesture guide, part two: the part only a real detection can answer. Chrome plays a still photo of two hands
// as the webcam, MediaPipe has to find them, and "Show a hand" / "Open palm" have to tick on their own — from the
// same code path a real hand would take, not from a test hook.
//
// Slow by nature: ~25 s for permission, then ~20 MB of model. Waits are generous on purpose; nothing is asserted
// through Playwright's rAF-based visibility while the main thread is compiling WASM.
// Usage: node scripts/check-guide-live.mjs [base] [fake-camera-file]
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const VIDEO = process.argv[3] ?? '/tmp/hand.mjpeg'

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${VIDEO}`],
})
const context = await browser.newContext({ permissions: ['camera'], locale: 'en-US', viewport: { width: 1280, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(240000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

const cdp = await context.newCDPSession(page)
const shot = async (name) => {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(`scripts/${name}.png`, Buffer.from(data, 'base64'))
}

const snap = () =>
  page.evaluate(() => {
    const stage = document.querySelector('.gesture-stage')
    const gg = document.querySelector('.gg')
    const box = stage?.getBoundingClientRect()
    const gbox = gg?.getBoundingClientRect()
    return {
      state: stage?.getAttribute('data-state') ?? null,
      inCard: !!document.querySelector('.gesture-stage .gg'),
      count: document.querySelector('.gg-count')?.textContent ?? '',
      ticks: document.querySelectorAll('.gg-item.is-done').length,
      tickedRows: [...document.querySelectorAll('.gg-item.is-done strong')].map((e) => e.textContent),
      current: document.querySelector('.gg-item.is-now strong')?.textContent ?? '',
      sees: (document.querySelector('.gg-sees')?.textContent ?? '').trim(),
      card: box ? { top: Math.round(box.top), bottom: Math.round(box.bottom), h: Math.round(box.height) } : null,
      guide: gbox ? { top: Math.round(gbox.top), bottom: Math.round(gbox.bottom) } : null,
      stats: window.__liCamera?.stats?.() ?? null,
    }
  })

const waitFor = async (fn, ms, label) => {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (await fn()) return Math.round((Date.now() - t0) / 1000)
    await page.waitForTimeout(1000)
  }
  console.log(`  (gave up waiting for ${label} after ${Math.round((Date.now() - t0) / 1000)}s)`)
  return null
}

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input')
await page.locator('.setup input').first().fill('Guide Live Probe')
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home')
if (await page.locator('.arrival').count()) await page.locator('.arrival').click({ timeout: 4000 }).catch(() => {})
await page.waitForTimeout(1200)
if (await page.locator('.fd-hide').count()) await page.locator('.fd-hide').click({ timeout: 4000 }).catch(() => {})

await page.locator('button[aria-label="Boo perception"]').click()
await page.waitForSelector('.home-perception')
await page.evaluate(() => [...document.querySelectorAll('.home-perception button')].find((b) => /try your hands/i.test(b.textContent ?? ''))?.click())
await page.waitForTimeout(400)
console.log('guide open, count', (await snap()).count)

// Start the camera from inside the guide, as a first-timer would.
await page.evaluate(() => document.querySelector('.gg-off .btn')?.click())
const on = await waitFor(async () => (await snap()).state === 'on', 240000, 'the tracker to start')
console.log('tracker on after', on, 's', '| tracks', JSON.stringify((await snap()).stats?.tracks?.map((t) => t.label)))

// A still pose has to hold before it counts, so wait for a hand, then give the hold its 300 ms.
const sawHand = await waitFor(async () => /hands? seen/.test((await snap()).sees), 40000, 'a hand in frame')
console.log('hand in frame after', sawHand, 's')
const firstTick = await waitFor(async () => (await snap()).ticks > 0, 30000, 'the first tick')
console.log('first tick after', firstTick, 's')
await page.waitForTimeout(2500)

const s = await snap()
console.log('count      ', s.count, '| ticked', s.ticks, s.tickedRows, '| current', JSON.stringify(s.current))
console.log('sees       ', JSON.stringify(s.sees))
console.log('in the card', s.inCard, '| card', JSON.stringify(s.card), 'fits:', s.card.top >= 0 && s.card.bottom <= 900)
await shot('out-guide-live')

// Folding the picture away must take the guide with it, and unfolding must bring it back with its ticks.
const foldBtn = (name) => page.evaluate((n) => document.querySelector(`.gs-head button[aria-label="${n}"]`)?.click(), name)
await foldBtn('Hide the picture')
await page.waitForTimeout(400)
const folded = await snap()
console.log('folded     ', JSON.stringify({ state: folded.state, inCard: folded.inCard, guides: await page.evaluate(() => document.querySelectorAll('.gg').length), compass: await page.evaluate(() => document.querySelectorAll('.gs-head button[aria-label="Try your hands"]').length) }))
await foldBtn('Show the picture')
await page.waitForTimeout(400)
const unfolded = await snap()
console.log('unfolded   ', JSON.stringify({ count: unfolded.count, inCard: unfolded.inCard }))

// Stop releases the camera; the ticks stay.
await page.evaluate(() => document.querySelector('.gs-stop')?.click())
await page.waitForTimeout(1200)
const stopped = await snap()
console.log('stopped    ', JSON.stringify({ state: stopped.state, tracks: stopped.stats?.liveTracks, count: stopped.count }))

console.log('errors:', errors.slice(0, 3))
await browser.close()
