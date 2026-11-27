// §3: life mode is lived, not laid out. Walking up to a thing makes it name itself;
// §16: the first-day guide can be brought back from Settings; and #atelier is a real address.
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
// A plain page.screenshot can wait on fonts forever here, so grab the frame straight from Chrome.
const shot = async (p, file) => {
  try {
    const cdp = await p.context().newCDPSession(p)
    const r = await cdp.send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(file, Buffer.from(r.data, 'base64'))
  } catch (e) {
    console.log('screenshot skipped:', String(e).slice(0, 60))
  }
}

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
const log = (...a) => console.log(...a)

const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1180, height: 900 } })
const page = await ctx.newPage()
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input', { timeout: 30000 })
await page.locator('.setup input').first().fill(`Near ${Date.now() % 1000}`)
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home', { timeout: 30000 })
await page.locator('.arrival').click({ timeout: 4000 }).catch(() => {})
await page.waitForTimeout(1600)

// Walk around the room by tapping the floor; some stop must bring something within reach.
const box = await page.evaluate(() => {
  const r = document.querySelector('.scene').getBoundingClientRect()
  return { x: r.x, y: r.y, width: r.width, height: r.height }
})
const near = []
const spots = []
for (let gx = 0.2; gx <= 0.8; gx += 0.2) for (let gy = 0.55; gy <= 0.85; gy += 0.1) spots.push([gx, gy])
for (const [fx, fy] of spots) {
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy)
  await page.waitForTimeout(1300)
  const n = await page.locator('.hotspot.is-near').count()
  const names = await page.locator('.hotspot.is-near').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  near.push(n)
  if (n) {
    log('walked close to:', names.join(', '))
    break
  }
}
log('near hits per stop:', near.join(','))
await shot(page, 'scripts/out-near.png')

// §16: hide the guide, then bring it back from Settings.
const hide = page.locator('.first-day button', { hasText: /hide this guide/i }).first()
log('guide visible:', await page.locator('.first-day').count())
if (await hide.count()) {
  // A DOM click: on a 3D page the real mouse press occasionally never acknowledges in CDP.
  await hide.dispatchEvent('click')
  await page.waitForTimeout(900)
}
log('guide after hide:', await page.locator('.first-day').count())
await page.locator('.dock-more-btn').click()
await page.waitForTimeout(400)
await page.locator('.dock-more [role="menuitem"]', { hasText: /settings/i }).click()
await page.waitForSelector('.sheet', { timeout: 10000 })
const replay = page.locator('.sheet button', { hasText: /first-day guide/i }).first()
log('replay button:', await replay.count())
if (await replay.count()) {
  await replay.dispatchEvent('click')
  await page.waitForTimeout(1500)
}
log('guide back:', await page.locator('.first-day').count())
await shot(page, 'scripts/out-guide-back.png')

// The address works on a cold load too.
await page.goto(BASE + '/#atelier', { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(3500)
log('#atelier opens the studio:', (await page.locator('.at-frame').count()) > 0)

log('errors:', errors.slice(0, 4))
await browser.close()
