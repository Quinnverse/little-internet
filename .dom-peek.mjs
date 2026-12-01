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
await wait(2600)
await p.locator('button.hotspot[data-id="pet"]').first().click({ force: true }).catch(() => {})
await p.locator('.sheet').first().waitFor({ timeout: 12000 }).catch(() => {})
await wait(1000)
const found = await p.evaluate(() => {
  const at = (x, y) => {
    const el = document.elementFromPoint(x, y)
    if (!el) return 'none'
    const cs = getComputedStyle(el)
    return `${el.tagName}.${el.className}[${el.getAttribute('type') ?? ''}] bg=${cs.backgroundColor} bgimg=${cs.backgroundImage.slice(0, 40)} w=${Math.round(el.getBoundingClientRect().width)}`
  }
  window.__probe = [at(725, 370), at(720, 764)]
  const hero = document.querySelector('.sheet .boo-chat')?.previousElementSibling
  window.__hero = hero ? `${hero.tagName}.${hero.className} bg=${getComputedStyle(hero).backgroundColor} img=${getComputedStyle(hero).backgroundImage.slice(0, 60)}` : 'none'
  const sheet = document.querySelector('.sheet')
  if (!sheet) return 'no sheet'
  const out = []
  for (const el of sheet.querySelectorAll('*')) {
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    const bg = cs.backgroundColor
    if (r.width > 4 && r.width < 120 && r.height > 4 && r.height < 120 && /255, 255, 255|253, 248, 234/.test(bg)) {
      out.push(`${el.tagName}.${el.className} ${Math.round(r.width)}x${Math.round(r.height)} bg=${bg}`)
    }
  }
  const dark = [...sheet.querySelectorAll('*')].filter((e) => /rgb\(3[0-9], (2[0-9]|3[0-9]), (5[0-9]|6[0-9])\)/.test(getComputedStyle(e).backgroundColor)).map((e) => `${e.tagName}.${e.className}`)
  return JSON.stringify({ whites: out.slice(0, 8), dark: dark.slice(0, 6) })
})
console.log(found)
console.log(await p.evaluate(() => JSON.stringify(window.__probe)))
console.log(await p.evaluate(() => window.__hero))
await b.close()
