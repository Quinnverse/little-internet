// Real-browser QA for the five V6 living-space corners.
// Usage: node scripts/check-living.mjs [base]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const BASE = process.argv[2] ?? 'http://127.0.0.1:4331'
const results = []
const check = (name, ok, extra = '') => {
  results.push({ name, ok: !!ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`)
}
const shot = async (page, name) => page.screenshot({ path: join(ROOT, 'scripts', `${name}.png`) })
const clickText = async (page, selector, re) => {
  const ok = await page.evaluate(
    ({ selector, source }) => {
      const rx = new RegExp(source)
      const el = [...document.querySelectorAll(selector)].find((b) => rx.test(b.textContent ?? ''))
      if (!el) return false
      el.click()
      return true
    },
    { selector, source: re.source },
  )
  if (!ok) throw new Error(`No ${selector} matching ${re}`)
  await page.waitForTimeout(300)
}

const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
const page = await ctx.newPage()
page.setDefaultTimeout(30000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.story', { timeout: 30000 })
await page.evaluate(() => document.querySelector('.story-skip')?.click())
await page.waitForTimeout(700)
await page.locator('.setup input').first().fill('生活空间测试')
await clickText(page, '.setup-nav .btn', /下一步/)
await clickText(page, '.kit-card', /扶手椅/)
await clickText(page, '.setup-nav .btn', /下一步/)
await clickText(page, '.home-card', /别墅/)
await clickText(page, '.movein-start', /搬进来/)
await page.waitForSelector('.arrival-panel', { timeout: 20000 })
await page.evaluate(() => document.querySelector('.arrival-enter')?.click())
await page.waitForSelector('button.hotspot', { timeout: 60000 })
await page.waitForTimeout(1200)
if (await page.locator('.bb-close').count()) await page.locator('.bb-close').click({ timeout: 3000 }).catch(() => {})

await page.locator('.dock-more-btn').click()
await clickText(page, '.dock-more button', /在房间里坐坐|Sit in the room/)
await page.locator('.living').waitFor()
check('living space opens from the dock', (await page.locator('.living-rail-btn').count()) === 5)

// 1. Desk: CRT screen states and lamp.
await shot(page, 'out-living-desk')
await clickText(page, '.desk-screen-tabs button', /相册|Album/)
check('CRT screen switches to album', await page.locator('.desk-screen[data-screen="gallery"]').count() === 1)
await clickText(page, '.desk-screen-tabs button', /时钟|Clock/)
check('CRT clock shows a ticking time', /\d\d:\d\d:\d\d/.test(await page.locator('.crt-clockface strong').textContent() ?? ''))
await page.locator('.desk-lamp').click()
check('lamp toggles its light', await page.locator('.desk-scene.lamp-on').count() === 0)
await page.locator('.desk-lamp').click()

// 2. Records: real audio state and a spinning platter.
await page.locator('.living-rail-btn').nth(1).click()
await page.locator('.record-player').waitFor()
await page.locator('.record-controls button').click()
await page.waitForTimeout(400)
check('record player starts audio and spins', await page.locator('.record-player.is-playing').count() === 1)
await shot(page, 'out-living-records')
await page.locator('.record-controls button').click()

// 3. Letter wall: phrase lights letters.
await page.locator('.living-rail-btn').nth(2).click()
await page.locator('.letter-char').first().waitFor()
await page.locator('.letter-console input').fill('LOVE')
await page.waitForTimeout(300)
const lit = await page.locator('.letter-char.is-said').count()
check('phrase lights the letter wall', lit === 4, `${lit} letters`)
await shot(page, 'out-living-letters')

// 4. Memory wall: drag, resize, add a note.
await page.locator('.living-rail-btn').nth(3).click()
await page.locator('.memory-card').first().waitFor()
const card = page.locator('.memory-card').first()
const before = await card.evaluate((el) => ({ left: el.style.left, top: el.style.top }))
const box = await card.boundingBox()
if (!box) throw new Error('memory card has no box')
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
await page.mouse.down()
await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2 + 50, { steps: 8 })
await page.mouse.up()
await page.waitForTimeout(300)
const after = await card.evaluate((el) => ({ left: el.style.left, top: el.style.top }))
check('memory card can be dragged', before.left !== after.left && before.top !== after.top, `${before.left}/${before.top} → ${after.left}/${after.top}`)
await page.locator('.memory-tools input').fill('今天也辛苦了')
await page.locator('.memory-tools button').first().click()
await page.waitForTimeout(300)
check('a handwritten note can be pinned', (await page.locator('.memory-card.is-note').count()) >= 1)
await shot(page, 'out-living-memory')

// 5. Sky: wish becomes a particle celebration.
await page.locator('.living-rail-btn').nth(4).click()
await page.locator('.sky-canvas').waitFor()
await page.locator('.sky-console input').fill('晚安')
await page.locator('.sky-go').click()
await page.waitForTimeout(900)
check('sky celebration runs', await page.locator('.sky-scene.is-celebrating').count() === 1)
check('wish count is shown', /已经放过|wishes lit/.test(await page.locator('.sky-count').textContent() ?? ''))
await shot(page, 'out-living-sky')

// Leaving with Esc.
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
check('Esc leaves the living space', await page.locator('.living').count() === 0)
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '))

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
if (failed.length) process.exit(1)
