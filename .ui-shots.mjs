import { chromium } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 200)))
await p.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' })
await p.locator('.arrival-card').waitFor({ timeout: 30000 })
await wait(2400)
for (let i = 0; i < 3; i++) {
  await p.locator('.arrival-link').first().click({ noWaitAfter: true }).catch(() => {})
  if (await p.locator('.setup').waitFor({ timeout: 9000 }).then(() => true).catch(() => false)) break
  await wait(1200)
}
await p.getByRole('button', { name: /Try a demo home/i }).first().click({ timeout: 15000, force: true }).catch(() => {})
await wait(1200)
await p.getByRole('button', { name: /The Book Nook/i }).first().click({ timeout: 15000, force: true }).catch(() => {})
await p.locator('.home .scene canvas').waitFor({ timeout: 30000 })
await wait(3000)
await p.screenshot({ path: '.e2e-ui/ui-room.png' })
// Boo
await p.locator('button.hotspot[data-id="pet"]').first().click({ force: true }).catch(() => {})
await p.locator('.sheet').first().waitFor({ timeout: 12000 }).catch(() => {})
await wait(1200)
const box = p.locator('.boo-chat')
if (await box.count()) {
  await p.locator('.boo-input input').fill('今天有点累').catch(() => {})
  await p.keyboard.press('Enter').catch(() => {})
  await wait(2200)
}
await p.screenshot({ path: '.e2e-ui/ui-boo.png' })
await b.close()
