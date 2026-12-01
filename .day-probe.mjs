import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 200)))
await p.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' })
await p.locator('.arrival-card').waitFor({ timeout: 25000 })
await p.waitForTimeout(2400)
await p.locator('.arrival-link').first().click({ noWaitAfter: true }).catch(() => {})
await p.locator('.setup').waitFor({ timeout: 20000 })
await p.getByRole('button', { name: /Try a demo home/i }).click({ timeout: 8000 })
await p.waitForTimeout(700)
await p.getByRole('button', { name: /The Book Nook/i }).first().click({ timeout: 8000, force: true })
await p.locator('.home .scene canvas').waitFor({ timeout: 30000 })
await p.waitForTimeout(2600)
console.log('day1 head', (await p.locator('.guide-count').innerText()).replace(/\n/g, ' '))
// finish day one the way a player would: through the card
for (let i = 0; i < 5; i++) {
  const go = p.locator('.guide-go').first()
  if (!(await go.count())) break
  await go.click().catch(() => {})
  await p.waitForTimeout(3200)
  if (await p.locator('.sheet').count()) {
    await p.keyboard.press('Escape').catch(() => {})
    await p.waitForTimeout(900)
  }
  if (i === 3) { // the door step leads outside; come back for the map step
    await p.waitForTimeout(600)
  }
}
console.log('after day1:', (await p.locator('.guide').innerText().catch(() => '-')).replace(/\n+/g, ' | ').slice(0, 240))
const start = p.locator('.guide-done .guide-go').first()
if (await start.count()) { await start.click(); await p.waitForTimeout(900) }
console.log('day2 head', (await p.locator('.guide-count').innerText().catch(() => '-')).replace(/\n/g, ' '))
console.log('day2 now', await p.locator('.guide-now').innerText().catch(() => '-'))
await p.screenshot({ path: '.e2e-ui/day2.png' })
await b.close()
