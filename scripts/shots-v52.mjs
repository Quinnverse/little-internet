// Fresh screenshots for the V5.2 hand-off. CDP capture, so a busy 3D frame never blocks the shot.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const OUT = 'deliverables-shots'
const browser = await chromium.launch({ channel: 'chrome' })
const shot = async (p, file) => {
  const cdp = await p.context().newCDPSession(p)
  const r = await cdp.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(file, Buffer.from(r.data, 'base64'))
  console.log('shot', file)
}

const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1180, height: 900 } })
const page = await ctx.newPage()
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input', { timeout: 30000 })
await shot(page, `${OUT}/01-setup.png`)
await page.locator('.setup input').first().fill('Ada')
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home', { timeout: 30000 })
await page.waitForTimeout(1200)
await shot(page, `${OUT}/02-arrival.png`)
await page.locator('.arrival').click({ timeout: 4000 }).catch(() => {})
await page.waitForTimeout(1600)
await shot(page, `${OUT}/03-home-journey.png`)

// Walk a little so something names itself.
const box = await page.evaluate(() => {
  const r = document.querySelector('.scene').getBoundingClientRect()
  return { x: r.x, y: r.y, w: r.width, h: r.height }
})
for (const [fx, fy] of [[0.3, 0.66], [0.25, 0.72], [0.35, 0.7]]) {
  await page.mouse.click(box.x + box.w * fx, box.y + box.h * fy)
  await page.waitForTimeout(1200)
  if (await page.locator('.hotspot.is-near').count()) break
}
await shot(page, `${OUT}/04-walk-close.png`)

// The studio with a block selected: the layout handles are visible.
await page.locator('.dock-more-btn').dispatchEvent('click')
await page.waitForTimeout(500)
await page.locator('.dock-more [role="menuitem"]', { hasText: /website studio/i }).dispatchEvent('click')
await page.waitForSelector('.at-frame', { timeout: 30000 })
await page.waitForTimeout(2000)
await page.frameLocator('.at-frame').locator('[data-w]').first().click()
await page.waitForTimeout(1200)
await shot(page, `${OUT}/05-canvas-handles.png`)

// The Life Archive with a gift already kept (from the gift run) is captured separately.
await browser.close()
