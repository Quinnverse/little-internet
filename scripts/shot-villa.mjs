// Two pictures of the villa, taken in the running build: the room with its partition, and the nook the
// character walked into.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
const page = await ctx.newPage()
await page.goto('http://127.0.0.1:4331', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input')
await page.locator('.setup input').first().fill('Villa Shots')
await page.evaluate(() => [...document.querySelectorAll('.chip')].find((b) => /villa/i.test(b.textContent ?? ''))?.click())
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home')
await page.waitForSelector('button.hotspot', { timeout: 60000 })
await page.waitForTimeout(2500)
if (await page.locator('.arrival').count()) await page.locator('.arrival').click({ timeout: 5000 }).catch(() => {})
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
  writeFileSync(`scripts/${name}.png`, Buffer.from(data, 'base64'))
}
await shot('out-villa-room')
await page.evaluate(() => window.__liRoom?.walkTo?.(7, 1))
await page.waitForTimeout(9000)
await shot('out-villa-nook')
console.log(JSON.stringify(await page.evaluate(() => window.__liRoom?.info?.() ?? null)))
await browser.close()
