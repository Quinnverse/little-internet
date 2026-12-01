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
await wait(1500)
await p.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-say', { detail: { text: '测试一下。' } })))
await wait(120)
console.log(await p.evaluate(() => {
  const el = document.querySelector('.boo-say')
  if (!el) return 'no el'
  const cs = getComputedStyle(el)
  return JSON.stringify({ cls: el.className, t: el.style.transform, op: cs.opacity, trans: cs.translate, text: el.textContent })
}))
await wait(800)
console.log('later:', await p.evaluate(() => {
  const el = document.querySelector('.boo-say')
  const cs = getComputedStyle(el)
  return JSON.stringify({ cls: el.className, op: cs.opacity, t: el.style.transform })
}))
await b.close()
