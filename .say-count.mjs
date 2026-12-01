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
await wait(400)
await p.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-say', { detail: { text: '现在说话。' } })))
await wait(300)
console.log(await p.evaluate(() => Array.from(document.querySelectorAll('.boo-say')).map((el) => {
  const r = el.getBoundingClientRect(); const cs = getComputedStyle(el)
  return `${el.className}|${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}|op${cs.opacity}|${el.textContent?.slice(0, 12)}|parent=${el.parentElement?.tagName}`
})))
await p.evaluate(() => {
  const d = document.createElement('div')
  d.style.cssText = 'position:fixed;left:200px;top:200px;width:180px;height:70px;background:#00aaff;z-index:99999'
  document.body.appendChild(d)
  const el = document.querySelector('.boo-say')
  el.style.background = '#00ff00'; el.style.outline = '4px solid #ff0000'; el.style.opacity = '1'
  const c = document.querySelector('.room-canvas')
  console.log('canvas display ' + getComputedStyle(c).display + ' z ' + getComputedStyle(c).zIndex + ' blend ' + getComputedStyle(c).mixBlendMode)
})
await wait(200)
await p.screenshot({ path: '.e2e-ui/say-count.png' })
await p.evaluate(() => { document.querySelector('.room-canvas').style.display = 'none' })
await wait(200)
await p.screenshot({ path: '.e2e-ui/say-nocanvas.png' })
await p.evaluate(() => {
  const el = document.querySelector('.boo-say')
  el.style.willChange = 'transform'
  const c = document.querySelector('.room-canvas')
  c.style.display = ''; c.style.visibility = ''
})
await wait(300)
await p.screenshot({ path: '.e2e-ui/say-willchange.png' })
await b.close()
