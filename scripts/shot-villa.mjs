// Two pictures of the villa, taken in the running build: the room with its partition, and the nook the
// character walked into.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { moveIn } from './lib/movein.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
const page = await ctx.newPage()
await page.goto('http://127.0.0.1:4331', { waitUntil: 'domcontentloaded' })
await moveIn(page, { name: 'Villa Shots' })
await page.waitForTimeout(1200)
await page.evaluate(() => document.querySelector('.bb-close')?.click())
await page.waitForTimeout(600)
for (let i = 0; i < 4; i++) {
  const open = page.locator('.fd-collapse[aria-expanded="true"]')
  if (await open.count()) { await open.first().click({ timeout: 3000 }).catch(() => {}); break }
  await page.waitForTimeout(500)
}
await page.waitForTimeout(800)
const cdp = await ctx.newCDPSession(page)
const shot = async (name) => {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(ROOT, 'scripts', `${name}.png`), Buffer.from(data, 'base64'))
}
await shot('out-villa-room')
await page.evaluate(() => window.__liRoom?.walkTo?.(7, 1))
await page.waitForTimeout(9000)
await shot('out-villa-nook')
console.log(JSON.stringify(await page.evaluate(() => window.__liRoom?.info?.() ?? null)))
await browser.close()
