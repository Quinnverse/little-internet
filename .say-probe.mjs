import { chromium } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)) })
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
await wait(2500)
console.log('say els:', await p.locator('.boo-say').count(), '| scene children:', await p.evaluate(() => document.querySelector('.scene')?.children.length))
console.log('guide step text:', await p.locator('.guide-now').first().innerText().catch(() => '-'))
// fire the event by hand: does the room answer?
await p.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-say', { detail: { text: '我在这儿。' } })))
await wait(600)
console.log('after manual event: count', await p.locator('.boo-say').count(), '| on', await p.locator('.boo-say.is-on').count(), '| box', await p.locator('.boo-say').first().boundingBox().catch(() => null))
await p.screenshot({ path: '.e2e-ui/say-manual.png' })
await b.close()
