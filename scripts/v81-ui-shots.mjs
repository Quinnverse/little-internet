// Focused visual pass for v8.1 UI work: centred object panels, the redrawn world map, Boo's trust copy.
// Usage: BASE=http://localhost:5173 OUT=.e2e-ui node scripts/v81-ui-shots.mjs
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:5173'
const OUT = process.env.OUT ?? '.e2e-ui'
mkdirSync(OUT, { recursive: true })

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })

async function boot(w, h, mobile) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 })
  const p = await c.newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(String(e)))
  await p.goto(BASE + '/')
  await p.locator('.arrival-card').waitFor({ timeout: 20000 })
  await p.waitForTimeout(1200)
  await p.locator('.arrival-link').first().click({ timeout: 5000, noWaitAfter: true })
  await p.locator('.setup').waitFor({ timeout: 20000 })
  await p.getByRole('button', { name: 'Try a demo home' }).click()
  await p.getByRole('button', { name: 'The Book Nook' }).click()
  await p.locator('.home .scene canvas').waitFor({ timeout: 20000 })
  await p.waitForTimeout(3000)
  await p.getByRole('button', { name: /Skip tour|跳过/ }).first().click({ timeout: 4000, noWaitAfter: true }).catch(() => {})
  await p.waitForTimeout(600)
  return { c, p, errs }
}

for (const [tag, w, h, mobile] of [['desktop', 1440, 900, false], ['phone', 390, 844, true]]) {
  const { c, p, errs } = await boot(w, h, mobile)
  const s = (n) => p.screenshot({ path: `${OUT}/${tag}-${n}.png` })
  await s('01-home')

  // furniture: journal / mirror / album as centred panels on desktop, sheet on phone
  for (const id of ['mirror', 'album', 'journal']) {
    const hot = p.locator(`button.hotspot[data-id="${id}"]`)
    if (!(await hot.count())) { console.log(tag, id, 'hotspot missing'); continue }
    await hot.first().evaluate((el) => el.click())
    await p.waitForTimeout(900)
    await s(`02-panel-${id}`)
    const box = await p.locator('.sheet').last().boundingBox().catch(() => null)
    console.log(tag, id, 'sheet', box && { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) })
    await p.locator('.sheet-head button[aria-label="Close"]').last().click({ timeout: 2000 }).catch(() => {})
    await p.waitForTimeout(400)
  }

  // Boo
  const boo = p.locator('.boo-fab, button.boo, .hud-boo').first()
  if (await boo.count()) {
    await boo.evaluate((el) => el.click())
    await p.waitForTimeout(900)
    await s('03-boo')
    await p.locator('.sheet-head button[aria-label="Close"]').last().click({ timeout: 2000 }).catch(() => {})
    await p.waitForTimeout(400)
  } else console.log(tag, 'boo entry missing')

  // world map, through the real Home entry
  await p.getByRole('button', { name: /^World|^世界/ }).last().click({ timeout: 5000, noWaitAfter: true }).catch(() => {})
  await p.waitForTimeout(500)
  await p.getByRole('button', { name: /World map|世界地图/ }).first().click({ timeout: 5000, noWaitAfter: true }).catch(() => {})
  await p.waitForTimeout(1200)
  await s('04-worldmap')
  const nodes = await p.locator('.worldmap-node').count()
  console.log(tag, 'map nodes', nodes)
  await p.locator('.worldmap .directory-close').click({ timeout: 2000 }).catch(() => {})
  await p.waitForTimeout(300)
  await s('05-home-after')

  console.log(tag, 'pageerrors', errs.length, errs.slice(0, 3))
  await c.close()
}
await b.close()
console.log('shots in', OUT)
