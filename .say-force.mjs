import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
await p.addInitScript(() => {
  localStorage.setItem('li-guide-v2', JSON.stringify({ done: [], closed: false }))
  localStorage.setItem('li-home', JSON.stringify({ movedIn: true, name: 'Moon', house: 'cabin' }))
})
await p.goto('http://localhost:5173/', { waitUntil: 'networkidle' })
await p.waitForTimeout(3000)
const t = p.locator('.arrival-link')
if (await t.count()) { try { await t.click() } catch {} }
await p.waitForTimeout(2500)
const r = await p.evaluate(() => {
  window.dispatchEvent(new CustomEvent('li-guide-say', { detail: { text: '我们先把窗打开，光进来屋子就活了。' } }))
  return 'sent'
})
await p.waitForTimeout(900)
const d = await p.evaluate(() => {
  const el = document.querySelector('.boo-say')
  const cs = getComputedStyle(el)
  return { r: el.getBoundingClientRect().toJSON(), op: cs.opacity, z: cs.zIndex, tr: cs.transform, tx: el.textContent, cls: el.className }
})
console.log(r, JSON.stringify(d))
await p.screenshot({ path: '.e2e-ui/say-force.png' })
await b.close()
