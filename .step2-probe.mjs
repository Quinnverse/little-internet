import { chromium } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 120)))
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
const dump = async (t) => console.log(t, '|', (await p.locator('.guide-count').first().innerText().catch(() => '-')).replace(/\n/g, ' '),
  '| sheet:', await p.locator('.sheet .sheet-head, .sheet h2').first().innerText().catch(() => 'none'),
  '| sheets:', await p.locator('.sheet').count(),
  '| store:', await p.evaluate(() => localStorage.getItem('li-guide-v2')))
await p.locator('.guide-go').first().click()
await wait(2500); await dump('step1 pressed')
await p.keyboard.press('Escape'); await wait(800)
await dump('after esc')
await p.locator('.guide-go').first().click()
for (const ms of [600, 1200, 2000, 3200]) { await wait(ms === 600 ? 600 : ms - 600); await dump(`step2 +${ms}`) }
await p.screenshot({ path: '.e2e-ui/step2.png' })
await b.close()
