import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
await p.addInitScript(() => localStorage.setItem('li-guide-v2', JSON.stringify({ done: [], closed: false })))
await p.goto('http://localhost:5173/', { waitUntil: 'networkidle' })
await p.waitForTimeout(3200)
const t = p.locator('.arrival-link');
if (await t.count()) { try { await t.click() } catch {} }
await p.waitForTimeout(3000)
// 手动触发气泡
const r = await p.evaluate(() => {
  const el = document.querySelector('.boo-say')
  if (!el) return 'no-el'
  el.style.opacity = '1'
  const d = document.createElement('div')
  d.style.cssText = 'position:fixed;left:600px;top:300px;width:200px;height:80px;background:#00aaff;z-index:99999'
  document.body.appendChild(d)
  const cs = getComputedStyle(el)
  return { rect: el.getBoundingClientRect().toJSON(), op: cs.opacity, vis: cs.visibility, disp: cs.display, z: cs.zIndex, tr: cs.transform, anim: cs.animationName, parentTr: getComputedStyle(el.parentElement).transform, pOp: getComputedStyle(el.parentElement).opacity, tex: el.textContent }
})
console.log(JSON.stringify(r))
await p.screenshot({ path: '.e2e-ui/say-rect.png' })
await b.close()
