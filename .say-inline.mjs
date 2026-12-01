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
await p.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-say', { detail: { text: '窗边有点闷。推开一点，光就进来了。' } })))
await wait(500)
await p.screenshot({ path: '.e2e-ui/say-class.png' })
const info = await p.evaluate(() => {
  const el = document.querySelector('.boo-say')
  const r = el.getBoundingClientRect()
  const keep = { x: Math.round(r.x), y: Math.round(r.y) }
  el.className = 'boo-say-inline'
  el.style.cssText = [
    'position:fixed', `left:${keep.x}px`, `top:${keep.y}px`, 'max-width:230px', 'padding:9px 13px 10px',
    'border-radius:14px', 'background:#fffaf0', 'border:1px solid #d9c39c', 'color:#453727',
    'font-size:13px', 'line-height:1.45', 'z-index:85', 'pointer-events:none', 'opacity:1',
    'box-shadow:0 10px 24px rgba(64,44,20,.22)'
  ].join(';')
  return keep
})
console.log('kept', JSON.stringify(info))
await wait(300)
await p.screenshot({ path: '.e2e-ui/say-inline.png' })
await b.close()
