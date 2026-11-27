// Calibration, checked against a real detection: the fake camera plays a photo of two open hands, so "open palm"
// must count itself, and a self-reported miss must count against the rate without inventing a detection.
// Usage: node scripts/check-calibration.mjs [base] [fake-camera-file]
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
    const rows = [...document.querySelectorAll('.gc-row')].map((r) => ({
      name: r.querySelector('strong')?.textContent ?? '',
      detail: r.querySelector('em')?.textContent ?? '',
      rate: r.querySelector('.gc-rate')?.textContent ?? '',
      best: r.querySelector('.gc-best')?.textContent ?? '',
      hot: r.classList.contains('is-hot'),
    }))
    return {
      state: document.querySelector('.gesture-stage')?.getAttribute('data-state') ?? null,
      tabs: [...document.querySelectorAll('.gs-tab')].map((t) => `${t.textContent}${t.getAttribute('aria-selected') === 'true' ? '*' : ''}`),
      count: document.querySelector('.gc-count')?.textContent ?? '',
      rows,
      sum: document.querySelector('.gc-sum')?.textContent ?? '',
      intro: document.querySelector('.gc-intro')?.textContent ?? '',
      saved: localStorage.getItem('li-gesture-calib'),
    }
  })

const waitFor = async (fn, ms, label) => {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (await fn()) return Math.round((Date.now() - t0) / 1000)
    await page.waitForTimeout(1000)
  }
  console.log(`  (gave up waiting for ${label})`)
  return null
}

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input')
await page.locator('.setup input').first().fill('Calib Probe')
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home')
if (await page.locator('.arrival').count()) await page.locator('.arrival').click({ timeout: 4000 }).catch(() => {})
await page.waitForTimeout(1200)
if (await page.locator('.fd-hide').count()) await page.locator('.fd-hide').click({ timeout: 4000 }).catch(() => {})

// Before the camera: the guide is the only door, and calibration says so instead of showing fake zeros.
await page.locator('button[aria-label="Boo perception"]').click()
await page.waitForSelector('.home-perception')
await page.evaluate(() => [...document.querySelectorAll('.home-perception button')].find((b) => /try your hands/i.test(b.textContent ?? ''))?.click())
await page.waitForTimeout(300)
console.log('tabs before camera:', JSON.stringify((await snap()).tabs))

// Start the camera, then switch to calibration underneath the live picture.
await page.evaluate(() => document.querySelector('.gg-off .btn')?.click())
const on = await waitFor(async () => (await snap()).state === 'on', 240000, 'the tracker')
console.log('tracker on after', on, 's')
const tabs = await waitFor(async () => ((await snap()).tabs?.length ?? 0) >= 2, 10000, 'the tabs')
console.log('tabs live:', tabs !== null, JSON.stringify((await snap()).tabs))
await page.evaluate(() => [...document.querySelectorAll('.gs-tab')].find((t) => /calibration/i.test(t.textContent ?? ''))?.click())
await page.waitForTimeout(400)
const s0 = await snap()
console.log('rows      ', s0.rows.map((r) => `${r.name}:${r.detail || '-'}:${r.rate}`).join(' | '))
console.log('count     ', s0.count, '| sum', JSON.stringify(s0.sum.trim()))

// The palm should already have counted itself, without anyone pressing anything.
const counted = await waitFor(async () => (await snap()).rows.some((r) => /ok/.test(r.detail)), 30000, 'a self-counted detection')
const s1 = await snap()
console.log('self-count', counted !== null, '| palm row', JSON.stringify(s1.rows.find((r) => /palm/i.test(r.name))))

// A miss on a gesture that did not happen: counts, but never as a detection.
await page.evaluate(() => {
  const row = [...document.querySelectorAll('.gc-row')].find((r) => /wave/i.test(r.querySelector('strong')?.textContent ?? ''))
  row?.querySelector('.gc-miss')?.click()
})
await page.waitForTimeout(300)
const s2 = await snap()
console.log('miss      ', JSON.stringify(s2.rows.find((r) => /wave/i.test(r.name))))
console.log('sum       ', JSON.stringify(s2.sum.trim()))
console.log('saved     ', s2.saved)
await shot('out-calib-live')

// Reload: the numbers are this device's memory, not this session's.
await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForSelector('.home')
await page.locator('button[aria-label="Boo perception"]').click()
await page.waitForSelector('.home-perception')
await page.evaluate(() => [...document.querySelectorAll('.home-perception button')].find((b) => /try your hands/i.test(b.textContent ?? ''))?.click())
await page.waitForTimeout(300)
// The tab strip travels with the panel, so the numbers can be read with the camera off.
await page.evaluate(() => [...document.querySelectorAll('.gs-tab')].find((t) => /calibration/i.test(t.textContent ?? ''))?.click())
await page.waitForTimeout(300)
const afterReload = await snap()
console.log('reload rows', afterReload.rows.filter((r) => r.detail && r.detail !== 'not tried').map((r) => `${r.name}:${r.detail}`).join(' | ') || '(none)')

// Clear puts it back to zero, and stays cleared.
await page.evaluate(() => document.querySelector('.gc-link')?.click())
await page.waitForTimeout(300)
const cleared = await snap()
console.log('cleared   ', cleared.count, '| saved', cleared.saved)

console.log('errors:', errors.slice(0, 3))
await browser.close()
