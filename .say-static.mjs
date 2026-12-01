import { chromium } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
await p.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' })
await p.locator('.arrival-card').waitFor({ timeout: 30000 })
await wait(2000)
// no room needed: test the bubble element's paint behaviour on a blank page with the same stylesheet
console.log(await p.evaluate(() => {
  const d = document.createElement('div')
  d.className = 'boo-say'
  d.textContent = '静态测试'
  d.style.position = 'fixed'
  d.style.left = '200px'
  d.style.top = '200px'
  d.style.opacity = '1'
  document.body.appendChild(d)
  const r = d.getBoundingClientRect()
  return [r.x, r.y, r.width, r.height, getComputedStyle(d).opacity]
}))
await p.screenshot({ path: '.e2e-ui/say-static.png' })
await b.close()
