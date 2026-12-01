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
await p.locator('.guide').first().click({ timeout: 3000 }).catch(() => {})

const shot = async (n) => { await p.screenshot({ path: `.e2e-ui/panel-${n}.png` }); console.log('shot', n) }
const close = async () => {
  await p.keyboard.press('Escape'); await wait(500)
  await p.keyboard.press('Escape'); await wait(400)
  await p.locator('.drawer-close, .sheet-close').first().click({ timeout: 1500 }).catch(() => {})
  await wait(300)
}

const places = p.locator('.dock-place')
const n = await places.count()
for (let i = 0; i < n; i++) {
  const label = (await places.nth(i).innerText()).replace(/\n/g, ' ')
  await places.nth(i).click(); await wait(800)
  await shot(`tray-${i}`)
  // open the first entry of this tray
  const item = p.locator('.tray button, .tray [role=menuitem], .tray a').first()
  if (await item.count()) { await item.click({ timeout: 3000 }).catch(() => {}); await wait(1800); await shot(`open-${i}`); await close() }
  await close()
  console.log('did', label)
}
await b.close()
