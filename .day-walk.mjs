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
const now = () => p.locator('.guide-now').first().innerText().catch(() => '-')
const state = async (tag) => console.log(tag, '|', (await now()), '| sheets:', await p.locator('.sheet').count(), '| day:', (await p.locator('.guide-count').innerText().catch(() => '-')).replace(/\n/g, ' '))
await state('start')
for (let i = 0; i < 6; i++) {
  const was = await now()
  await p.locator('.guide-go').first().click({ timeout: 5000 }).catch((e) => console.log('go click failed', e.message.slice(0, 60)))
  await wait(3200)
  await state(`after go#${i}`)
  if (await p.locator('.sheet').count()) { await p.keyboard.press('Escape'); await wait(800) }
  if ((await now()) === was && !(await p.locator('.guide-done').count())) console.log('  -> step did not advance')
  if (await p.locator('.guide-done').count()) break
}
console.log('done card:', (await p.locator('.guide-done').innerText().catch(() => '-')).replace(/\n+/g, ' | '))
await p.screenshot({ path: '.e2e-ui/day-walk.png' })
await b.close()
