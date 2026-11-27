// Visual check: villa (partition + ledge), close-up on furniture, and a fresh phone-sized home.
import { chromium } from 'playwright'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { moveIn } from './lib/movein.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []

async function arrive(page, name) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await moveIn(page, { name })
  await page.waitForTimeout(1200)
}

// ---- desktop: the villa
const desk = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 860 } })
desk.on('pageerror', (e) => errors.push(`desktop: ${e.message}`))
await arrive(desk, 'Villa Probe')
await desk.locator('.fd-hide').click()
await desk.locator('.dock-btn[aria-label="Decorate"]').click()
await desk.waitForSelector('.deco')
await desk.locator('.deco .chip', { hasText: /villa/i }).click()
await desk.waitForTimeout(600)
await desk.getByRole('button', { name: /done/i }).click()
await desk.waitForTimeout(1400)
await desk.screenshot({ path: join(ROOT, 'scripts', 'out-villa.png') })
// tap a piece of furniture in the life view -> close-up
await desk.mouse.click(430, 430)
await desk.waitForTimeout(1500)
await desk.screenshot({ path: join(ROOT, 'scripts', 'out-villa-closeup.png') })

// ---- phone: a fresh home with the guide open
const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })
const phone = await ctx.newPage()
phone.on('pageerror', (e) => errors.push(`phone: ${e.message}`))
await arrive(phone, 'Phone Probe')
await phone.waitForTimeout(1200)
await phone.screenshot({ path: join(ROOT, 'scripts', 'out-mobile.png') })
// the guide folds away and the dock is still reachable
await phone.locator('.fd-collapse').click()
await phone.waitForTimeout(400)
await phone.screenshot({ path: join(ROOT, 'scripts', 'out-mobile-folded.png') })

console.log('errors:', errors.slice(0, 4))
await browser.close()
