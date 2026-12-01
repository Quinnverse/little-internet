import { chromium } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 200)))
await p.goto('http://127.0.0.1:4602/', { waitUntil: 'domcontentloaded' })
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

const head = () => p.locator('.guide-count').first().innerText().catch(() => '-')
const now = () => p.locator('.guide-now').first().innerText().catch(() => '-')
const report = async (tag) => console.log(tag.padEnd(14), '|', (await head()).replace(/\n/g, ' '), '|', await now())

await report('start')
// A player walks day one with the card. Each press: open, read, close.
for (let i = 0; i < 6; i++) {
  const was = await now()
  const go = p.locator('.guide-go').first()
  if (!(await go.count())) break
  await go.click({ timeout: 6000 }).catch(() => {})
  await wait(2000)
  if (await p.locator('.sheet').count()) { await p.keyboard.press('Escape'); await wait(700) }
  if (await p.locator('.worldmap').count()) { await p.keyboard.press('Escape'); await wait(700) }
  const still = (await now()) === was
  await report(`after go#${i}${still ? ' (stuck)' : ''}`)
  if (await p.locator('.guide-done').count()) break
  if (still) {
    // try the card's own list entry, which presses the same thing
    await p.locator('.guide-head').click().catch(() => {})
    await wait(400)
    await p.locator('.guide-mini').first().click().catch(() => {})
    await wait(2000)
    if (await p.locator('.sheet').count()) { await p.keyboard.press('Escape'); await wait(700) }
  if (await p.locator('.worldmap').count()) { await p.keyboard.press('Escape'); await wait(700) }
    await report(`retry#${i}`)
  }
}
console.log('done card:', (await p.locator('.guide-done').innerText().catch(() => '-')).replace(/\n+/g, ' | '))
await p.screenshot({ path: '.e2e-ui/v5/day-done.png' })
// A modal keeps the card behind it; a player closes it first, so do the same.
for (let i = 0; i < 3 && (await p.locator('.worldmap').count()); i++) {
  await p.locator('.worldmap [aria-label="Close"], .worldmap .sheet-close, .worldmap button').last().click({ force: true }).catch(() => {})
  await p.keyboard.press('Escape').catch(() => {})
  await wait(700)
}
const start = p.locator('.guide-done .guide-go').first()
if (await start.count()) { await start.click({ timeout: 8000 }); await wait(1400) }
await report('day two')
await p.screenshot({ path: '.e2e-ui/v5/day-two.png' })
await b.close()
