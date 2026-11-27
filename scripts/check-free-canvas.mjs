// Real-browser check for the Web Atelier free canvas.
// Usage: node scripts/check-free-canvas.mjs [base]
// Opens a fresh home, switches a page to the free canvas, drags/resizes/rotates a widget,
// changes its layer, checks undo, switches to phone preview, publishes, and verifies the
// visitor page uses the same coordinates.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const shotPath = (name) => join(ROOT, 'scripts', name)
const BASE = process.argv[2] ?? 'http://127.0.0.1:4331'
const results = []
const check = (name, ok, extra = '') => {
  results.push({ name, ok: !!ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`)
}
const step = (name) => console.log(`STEP  ${name}`)

const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
const page = await context.newPage()
page.setDefaultTimeout(30000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = async (name) => {
  await page.screenshot({ path: shotPath(`${name}.png`) })
}
const clickText = async (selector, re) => {
  const ok = await page.evaluate(
    ({ selector, source }) => {
      const rx = new RegExp(source)
      const el = [...document.querySelectorAll(selector)].find((b) => rx.test(b.textContent ?? ''))
      if (!el) return false
      ;(el).click()
      return true
    },
    { selector, source: re.source },
  )
  if (!ok) {
    const texts = await page.evaluate((selector) => [...document.querySelectorAll(selector)].map((b) => b.textContent?.trim() ?? ''), selector)
    throw new Error(`No element matching ${selector} / ${re}; found ${JSON.stringify(texts)}`)
  }
  await page.waitForTimeout(350)
}
const readProject = () =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('little-internet')
        req.onsuccess = () => {
          const g = req.result.transaction('kv').objectStore('kv').get('project')
          g.onsuccess = () => resolve(g.result)
          g.onerror = () => resolve(null)
        }
        req.onerror = () => resolve(null)
      }),
  )

// Fresh home through the real first-visit flow.
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.story', { timeout: 30000 })
await page.evaluate(() => document.querySelector('.story-skip')?.click())
await page.waitForTimeout(700)
await page.locator('.setup input').first().fill('自由画布测试')
await clickText('.setup-nav .btn', /下一步/)
await clickText('.kit-card', /扶手椅/)
await clickText('.setup-nav .btn', /下一步/)
await clickText('.home-card', /别墅/)
await clickText('.movein-start', /搬进来/)
await page.waitForSelector('.arrival-panel', { timeout: 20000 })
await page.evaluate(() => document.querySelector('.arrival-enter')?.click())
await page.waitForSelector('button.hotspot', { timeout: 60000 })
await page.waitForTimeout(1800)
if (await page.locator('.bb-close').count()) await page.locator('.bb-close').click({ timeout: 3000 }).catch(() => {})
check('fresh home reached the room', (await page.locator('button.hotspot').count()) > 0)

// Open the Atelier from the CRT.
await page.locator('button.hotspot[data-id="computer"]').evaluate((el) => el.click())
await page.locator('.crt-menu').waitFor({ timeout: 15000 })
await clickText('.crt-item', /装修我的网站|Decorate my website/)
await page.locator('.atelier').waitFor()
const frame = () => page.frameLocator('.at-frame')
await frame().locator('[data-w]').first().waitFor()
check('Web Atelier opened', (await frame().locator('[data-w]').count()) > 3)

// Pages tab → free canvas.
await clickText('.at-left .at-tabs button', /页面|Pages/)
await clickText('.at-left button', /自由画布|Free canvas/)
await page.waitForTimeout(600)
check('preview switched to the free canvas', await frame().locator('main.page-free').count() === 1)
const firstId = await frame().locator('[data-w]').first().getAttribute('data-w')
const before = await readProject()
const beforeFree = before.web.draft.widgets.find((w) => w.id === firstId)?.layout.free
check('switching mode gave the first widget free coordinates', !!beforeFree, JSON.stringify(beforeFree))
await shot('out-free-canvas-start')

// Select and drag the first widget.
step('select widget in preview')
await frame().locator(`[data-w="${firstId}"]`).click()
await page.locator('.at-grip-move').waitFor()
step('drag move handle')
const dragHandle = await page.locator('.at-grip-move').boundingBox()
if (!dragHandle) throw new Error('move handle has no box')
await page.mouse.move(dragHandle.x + dragHandle.width / 2, dragHandle.y + dragHandle.height / 2)
await page.mouse.down()
await page.mouse.move(dragHandle.x + dragHandle.width / 2 + 120, dragHandle.y + dragHandle.height / 2 + 70, { steps: 12 })
await page.mouse.up()
await page.waitForTimeout(500)
const afterMove = await readProject()
const moved = afterMove.web.draft.widgets.find((w) => w.id === firstId)?.layout.free
check('free drag changed x and y', moved.x > beforeFree.x && moved.y > beforeFree.y, `${beforeFree.x},${beforeFree.y} → ${moved.x},${moved.y}`)

// Resize from the corner.
step('drag resize handle')
const resizeHandle = await page.locator('.at-grip-size').boundingBox()
if (!resizeHandle) throw new Error('resize handle has no box')
await page.mouse.move(resizeHandle.x + resizeHandle.width / 2, resizeHandle.y + resizeHandle.height / 2)
await page.mouse.down()
await page.mouse.move(resizeHandle.x + resizeHandle.width / 2 + 80, resizeHandle.y + resizeHandle.height / 2 + 50, { steps: 10 })
await page.mouse.up()
await page.waitForTimeout(500)
const afterResize = await readProject()
const resized = afterResize.web.draft.widgets.find((w) => w.id === firstId)?.layout.free
check('corner drag changed width and height', resized.w > moved.w && resized.h > moved.h, `${moved.w}×${moved.h} → ${resized.w}×${resized.h}`)

// Rotate from the top handle.
step('drag rotate handle')
const rotateHandle = await page.locator('.at-grip-rotate').boundingBox()
if (!rotateHandle) throw new Error('rotate handle has no box')
await page.mouse.move(rotateHandle.x + rotateHandle.width / 2, rotateHandle.y + rotateHandle.height / 2)
await page.mouse.down()
await page.mouse.move(rotateHandle.x + rotateHandle.width / 2 + 70, rotateHandle.y + rotateHandle.height / 2 + 45, { steps: 10 })
await page.mouse.up()
await page.waitForTimeout(500)
const afterRotate = await readProject()
const rotated = afterRotate.web.draft.widgets.find((w) => w.id === firstId)?.layout.free
check('rotate handle changed the tilt', rotated.rot !== resized.rot, `${resized.rot}° → ${rotated.rot}°`)

// Layer buttons.
step('change layer')
await clickText('.at-right button', /移到上层|Bring forward/)
await page.waitForTimeout(400)
const afterLayer = await readProject()
const layered = afterLayer.web.draft.widgets.find((w) => w.id === firstId)?.layout.free
check('layer button raised z-index', layered.z > rotated.z, `${rotated.z} → ${layered.z}`)
await shot('out-free-canvas-edited')

// Undo one step through the top bar.
await clickText('.at-bar button', /撤销|Undo/)
await page.waitForTimeout(400)
const afterUndo = await readProject()
const undone = afterUndo.web.draft.widgets.find((w) => w.id === firstId)?.layout.free
check('undo restored the previous layer', undone.z === rotated.z, `${layered.z} → ${undone.z}`)

// Phone preview must stay readable: stacked, no horizontal overflow.
step('phone preview')
await page.locator('.at-device-toggle button').nth(1).click()
await page.waitForTimeout(700)
const phone = await frame().locator('html').evaluate((h) => ({ overflow: h.scrollWidth - h.clientWidth, width: h.clientWidth }))
check('phone free-canvas preview has no horizontal overflow', phone.overflow <= 0 && phone.width <= 390, JSON.stringify(phone))
await shot('out-free-canvas-phone')

// Publish and compare the live visitor page with the draft.
step('publish')
await clickText('.at-bar button', /发布|Publish/)
await page.waitForTimeout(400)
await clickText('.sheet .btn-primary', /发布|Publish|Go/)
await page.locator('.sheet a[href*="/@"]').first().waitFor({ timeout: 30000 })
const liveUrl = await page.locator('.sheet a[href*="/@"]').first().getAttribute('href')
check('free-canvas draft published to a visitor address', !!liveUrl && liveUrl.includes('/@'), liveUrl ?? '')
const visitor = await browser.newContext({ viewport: { width: 1280, height: 900 } })
const vp = await visitor.newPage()
await vp.goto(new URL(liveUrl, BASE).toString(), { waitUntil: 'domcontentloaded' })
await vp.waitForSelector('main.page-free [data-w]', { timeout: 30000 })
const live = await vp.evaluate((id) => {
  const main = document.querySelector('main.page-free')
  const el = document.querySelector(`[data-w="${id}"]`)
  const cs = el ? getComputedStyle(el) : null
  return {
    free: !!main,
    position: cs?.position,
    left: cs?.left,
    top: cs?.top,
    z: cs?.zIndex,
    transform: cs?.transform,
  }
}, firstId)
const expected = undone
check('published visitor page uses the same absolute placement', live.free && live.position === 'absolute' && live.top === `${expected.y}px` && Number(live.z) === expected.z, JSON.stringify({ live, expected }))
await vp.screenshot({ path: shotPath('out-free-canvas-live.png') })
await visitor.close()

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '))
await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
if (failed.length) process.exit(1)
