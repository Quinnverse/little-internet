import { chromium } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
p.on('console', (m) => { if (m.text().startsWith('CS ')) console.log(m.text()) })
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
await wait(600)
console.log(await p.evaluate(() => {
  const el = document.querySelector('.boo-say')
  const cs = el ? getComputedStyle(el) : null
  const r = el?.getBoundingClientRect()
  return { why: el?.dataset.why, cls: el?.className, text: el?.textContent, op: cs?.opacity, anim: cs?.animationName, z: cs?.zIndex, rect: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null, at: r ? (document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.className ?? 'none') : '-' }
}))
console.log(await p.evaluate(() => {
  const c = document.querySelector('.room-canvas')
  const cs = getComputedStyle(c)
  return { canvasZ: cs.zIndex, canvasPos: cs.position, canvasTr: cs.transform.slice(0, 20), inline: c.getAttribute('style') }
}))
console.log(await p.evaluate(() => ({
  sheets: document.querySelectorAll('.sheet').length,
  sheetCls: Array.from(document.querySelectorAll('.sheet')).map((s) => s.className + '|' + (s.getBoundingClientRect().height ? 'h' : 'h0')).slice(0, 4),
  bodyHasSheet: !!document.querySelector('.sheet'),
  worldmap: document.querySelectorAll('.worldmap').length,
})))
const elh = p.locator('.boo-say').first()
await elh.screenshot({ path: '.e2e-ui/say-el.png' }).catch((e) => console.log('el shot failed', String(e).slice(0, 120)))
console.log(await p.evaluate(() => {
  const el = document.querySelector('.boo-say')
  const out = []
  let n = el
  while (n && n !== document.body) {
    const cs = getComputedStyle(n)
    out.push(`${n.tagName}.${n.className} clip=${cs.clipPath} of=${cs.overflow} z=${cs.zIndex} tr=${cs.transform.slice(0, 18)} iso=${cs.isolation}`)
    n = n.parentElement
  }
  return out.join('\n')
}))
await p.evaluate(() => {
  const el = document.querySelector('.boo-say')
  const cs = getComputedStyle(el)
  const keys = ['display','visibility','opacity','clipPath','clip','filter','mixBlendMode','transform','translate','scale','contentVisibility','contain','position','inset','width','height','zIndex','isolation','pointerEvents','animationName','animationFillMode']
  console.log('CS ' + keys.map((k) => k + '=' + cs[k]).join(' '))
  el.style.outline = '3px solid #ff0000'; el.style.background = '#00ff00'
  const d = document.createElement('div')
  d.style.cssText = 'position:fixed;left:400px;top:300px;width:200px;height:80px;background:#00aaff;z-index:9999'
  d.id = 'probe-box'
  document.body.appendChild(d)
})
await wait(200)
await p.screenshot({ path: '.e2e-ui/say-final.png' })
await b.close()
