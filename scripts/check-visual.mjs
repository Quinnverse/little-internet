// Visual check: villa (partition + ledge), close-up on furniture, and a fresh phone-sized home.
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []

async function moveIn(page, name) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.setup input', { timeout: 30000 })
  await page.locator('.setup input').first().fill(name)
  await page.getByRole('button', { name: /move in/i }).click()
  await page.waitForSelector('.home', { timeout: 30000 })
  if (await page.locator('.arrival').count()) await page.locator('.arrival').click()
  await page.waitForTimeout(1200)
}

// ---- desktop: the villa
const desk = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 860 } })
desk.on('pageerror', (e) => errors.push(`desktop: ${e.message}`))
await moveIn(desk, 'Villa Probe')
await desk.locator('.fd-hide').click()
await desk.locator('.dock-btn[aria-label="Decorate"]').click()
await desk.waitForSelector('.deco')
await desk.locator('.deco .chip', { hasText: /villa/i }).click()
await desk.waitForTimeout(600)
await desk.getByRole('button', { name: /done/i }).click()
await desk.waitForTimeout(1400)
await desk.screenshot({ path: 'scripts/out-villa.png' })
// tap a piece of furniture in the life view -> close-up
await desk.mouse.click(430, 430)
await desk.waitForTimeout(1500)
await desk.screenshot({ path: 'scripts/out-villa-closeup.png' })

// ---- phone: a fresh home with the guide open
const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })
const phone = await ctx.newPage()
phone.on('pageerror', (e) => errors.push(`phone: ${e.message}`))
await moveIn(phone, 'Phone Probe')
await phone.waitForTimeout(1200)
await phone.screenshot({ path: 'scripts/out-mobile.png' })
// the guide folds away and the dock is still reachable
await phone.locator('.fd-collapse').click()
await phone.waitForTimeout(400)
await phone.screenshot({ path: 'scripts/out-mobile-folded.png' })

console.log('errors:', errors.slice(0, 4))
await browser.close()
