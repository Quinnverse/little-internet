import { chromium } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 160)))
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
await p.waitForFunction(() => document.querySelector('.boo-say')?.classList.contains('is-on'), { timeout: 12000 }).catch(() => console.log('never on'))
await wait(300)
const box = await p.locator('.boo-say').first().boundingBox().catch(() => null)
console.log('bubble box:', box, '| text:', await p.locator('.boo-say').first().innerText().catch(() => 'none'), '| on:', await p.locator('.boo-say.is-on').count())
await p.screenshot({ path: '.e2e-ui/boo-say.png' })
await b.close()
