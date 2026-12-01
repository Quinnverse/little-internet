import { chromium } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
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
await p.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-say', { detail: { text: '测试位置。' } })))
await wait(400)
console.log(await p.evaluate(() => {
  return Array.from(document.querySelectorAll('.boo-say')).map((el) => {
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    const parent = el.parentElement
    const pcs = parent ? getComputedStyle(parent) : null
    return {
      parent: parent ? parent.className : '-',
      parentOverflow: pcs?.overflow, parentZ: pcs?.zIndex, parentDisplay: pcs?.display, parentOp: pcs?.opacity,
      rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      op: cs.opacity, vis: cs.visibility, disp: cs.display, z: cs.zIndex, bg: cs.backgroundImage.slice(0, 30),
      color: cs.color, size: cs.fontSize,
    }
  })
}))
await p.screenshot({ path: '.e2e-ui/say-where.png' })
await b.close()
