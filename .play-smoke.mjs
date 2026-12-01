import { chromium } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
const errs = []
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)))
await p.goto('http://localhost:4601/', { waitUntil: 'domcontentloaded' })
await p.locator('.arrival-card').waitFor({ timeout: 30000 })
await wait(2400)
for (let i = 0; i < 3; i++) {
  await p.locator('.arrival-link').first().click({ noWaitAfter: true }).catch(() => {})
  if (await p.locator('.setup').waitFor({ timeout: 9000 }).then(() => true).catch(() => false)) break
  await wait(1200)
}
await p.getByRole('button', { name: /Try a demo home/i }).first().click({ timeout: 15000, force: true }).catch(() => {})
await wait(1500)
await p.getByRole('button', { name: /The Book Nook/i }).first().click({ timeout: 15000, force: true }).catch(() => {})
await p.locator('.home .scene canvas').waitFor({ timeout: 30000 })
await wait(2200)
const head = await p.locator('.guide').innerText().catch(() => '(none)')
console.log('GUIDE:', head.replace(/\n+/g, ' | ').slice(0, 120))
await p.screenshot({ path: '.e2e-ui/v5/01-room-guide.png' })
// Step 1: click the highlighted hotspot (window)
const step = await p.evaluate(() => {
  const el = document.querySelector('.hotspot.is-target') || document.querySelector('.hotspot')
  if (!el) return 'no-hotspot'
  el.click(); return el.getAttribute('aria-label') || el.textContent
})
console.log('CLICK1:', step)
await wait(2200)
console.log('GUIDE:', (await p.locator('.guide').innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 120))
await p.screenshot({ path: '.e2e-ui/v5/02-after-step1.png' })
console.log('ERR:', errs.slice(0, 3))
await b.close()
