import { chromium, devices } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const ctx = await b.newContext({ ...devices['iPhone 12'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const p = await ctx.newPage()
await p.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' })
await p.locator('.arrival-card').waitFor({ timeout: 40000 })
await wait(2600)
for (let i = 0; i < 4; i++) {
  await p.locator('.arrival-link').first().click({ noWaitAfter: true }).catch(() => {})
  if (await p.locator('.setup').waitFor({ timeout: 12000 }).then(() => true).catch(() => false)) break
  await wait(1500)
}
await p.getByRole('button', { name: /Try a demo home/i }).first().click({ timeout: 20000, force: true }).catch(() => {})
await wait(1500)
await p.getByRole('button', { name: /The Book Nook/i }).first().click({ timeout: 20000, force: true }).catch(() => {})
await p.locator('.home .scene canvas').waitFor({ timeout: 40000 })
await wait(4000)
await p.screenshot({ path: '.e2e-ui/ph-guide.png' })
const card = p.locator('.guide-go').first()
if (await card.count()) { await card.tap({ timeout: 5000 }).catch(() => {}) ; await wait(2600); await p.screenshot({ path: '.e2e-ui/ph-guide-open.png' }) }
console.log('markers visible:', await p.locator('.hotspot[data-guide-on]').count(), '/', await p.locator('.hotspot').count())
await b.close()
