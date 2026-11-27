import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
const page = await ctx.newPage()
page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text().slice(0, 160)) })
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 160)))
await page.goto('http://127.0.0.1:4331', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input')
await page.locator('.setup input').first().fill('Dbg Villa')
await page.evaluate(() => [...document.querySelectorAll('.chip')].find((b) => /villa/i.test(b.textContent ?? ''))?.click())
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home', { timeout: 30000 })
await page.waitForTimeout(4000)
console.log(JSON.stringify(await page.evaluate(() => ({
  hasHook: typeof window.__liRoom,
  canvases: document.querySelectorAll('canvas').length,
  hotspots: [...document.querySelectorAll('button.hotspot')].map((b) => b.dataset.id),
  hud: [...document.querySelectorAll('.hud-actions button')].map((b) => b.getAttribute('aria-label')),
  goal: document.querySelectorAll('.is-goal').length,
  fd: document.querySelector('.fd-objective')?.textContent ?? null,
  house: localStorage.getItem('li-project')?.slice(0, 80) ?? null,
  keys: Object.keys(localStorage).filter((k) => k.startsWith('li-')).slice(0, 12),
})), null, 1))
await browser.close()
