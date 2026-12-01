import { chromium } from 'playwright'
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const p = await ctx.newPage()
p.on('pageerror', e => console.log('PAGEERR', String(e).slice(0,200)))
await p.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' })
await p.locator('.arrival-card').waitFor({ timeout: 30000 })
await p.waitForTimeout(2600)
await p.locator('.arrival-link').first().click({ noWaitAfter: true }).catch(()=>{})
await p.locator('.setup').waitFor({ timeout: 25000 })
await p.getByRole('button', { name: /Try a demo home/i }).click({ timeout: 10000, force: true })
await p.waitForTimeout(900)
await p.getByRole('button', { name: /The Book Nook/i }).first().click({ timeout: 10000, force: true })
await p.locator('.home .scene canvas').waitFor({ timeout: 30000 })
await p.waitForTimeout(3200)
const info = await p.evaluate(() => {
  const h = document.querySelector('button.hotspot[data-id="diary"]')
  if (!h) return { none: true, ids: [...document.querySelectorAll('button.hotspot')].map(x => x.dataset.id) }
  const r = h.getBoundingClientRect()
  const cx = r.left + r.width/2, cy = r.top + r.height/2
  const top = document.elementFromPoint(cx, cy)
  return { rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width)], opacity: getComputedStyle(h).opacity, top: top ? top.className + '|' + top.tagName : 'null', same: top === h || h.contains(top) }
})
console.log(JSON.stringify(info))
const h = p.locator('button.hotspot[data-id="diary"]').first()
const box = await h.boundingBox()
if (box) {
  await p.evaluate(() => {
    window.__log = []
    const h = document.querySelector('button.hotspot[data-id="diary"]')
    for (const t of ['pointerdown','pointerup','click','touchstart','touchend']) {
      h.addEventListener(t, () => window.__log.push('btn:' + t), true)
      document.addEventListener(t, (e) => window.__log.push('doc:' + t + '@' + (e.target.className || e.target.tagName)), true)
    }
  })
  await p.mouse.move(box.x + box.width/2, box.y + box.height/2, { steps: 10 })
  await p.waitForTimeout(400)
  await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up()
  await p.waitForTimeout(1200)
  const t0 = Date.now()
  const okWait = await p.locator('.sheet').first().waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false)
  console.log('sheet after mouse', okWait, (Date.now() - t0) / 1000 + 's', await p.evaluate(() => JSON.stringify(window.__log)))
  await p.evaluate(() => document.querySelector('button.hotspot[data-id="diary"]')?.click())
  await p.waitForTimeout(1000)
  console.log('sheet after el.click', await p.locator('.sheet').count())
}
await b.close()
