// Does tapping furniture really fly the camera in, and does "cut the walls away" change what is drawn?
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 860 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input', { timeout: 30000 })
await page.locator('.setup input').first().fill('Camera Probe')
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home', { timeout: 30000 })
if (await page.locator('.arrival').count()) await page.locator('.arrival').click()
await page.waitForTimeout(1500)
await page.locator('.fd-hide').click()

const info = () => page.evaluate(() => window.__liRoom?.info?.() ?? null)
console.log('before      ', JSON.stringify(await info()))

// Find the armchair's screen position from its hotspot-free 3D group: use the decor hotspot at its cell.
// Simpler: click where the armchair is drawn (bottom-middle of the room) and see whether the camera moved.
const box = await page.locator('.scene').boundingBox()
for (const [fx, fy] of [[0.47, 0.63], [0.5, 0.66], [0.42, 0.6]]) {
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy)
  await page.waitForTimeout(1400)
  const after = await info()
  console.log(`click ${fx},${fy}`, JSON.stringify(after))
  if (after && after.radius < 8) break
}

// Cut the walls away: every wall alpha should go to zero and stay there.
await page.locator('.dock-more-btn').click()
await page.locator('.dock-more button', { hasText: /cut the walls/i }).click()
await page.waitForTimeout(1600)
console.log('walls cut   ', JSON.stringify(await info()))
await page.screenshot({ path: 'scripts/out-walls-cut.png' })

// Reset puts the camera back where it started.
await page.locator('.dock-more button', { hasText: /reset the view/i }).click()
await page.waitForTimeout(1400)
console.log('after reset ', JSON.stringify(await info()))

console.log('errors:', errors.slice(0, 3))
await browser.close()
