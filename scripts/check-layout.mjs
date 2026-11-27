// §8: the canvas is a real layout surface. Select a block, drag its edge to change width, drag
// its corner onto another block to move it, then undo. Everything is read back from the saved home.
//
// Note: this drives the handles with PointerEvents dispatched from the page itself. Playwright's
// real mouse stalls inside the Atelier (moves after a press never acknowledge, while the page keeps
// answering evaluate()), so a real pointer drag is an owner check, not an automated one.
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
// A plain page.screenshot can wait on fonts forever here, so grab the frame straight from Chrome.
const shot = async (p, file) => {
  try {
    const cdp = await p.context().newCDPSession(p)
    const r = await cdp.send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(file, Buffer.from(r.data, 'base64'))
  } catch (e) {
    console.log('screenshot skipped:', String(e).slice(0, 60))
  }
}

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
const log = (...a) => console.log(...a)

const page = await (await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 940 } })).newPage()
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input', { timeout: 30000 })
await page.locator('.setup input').first().fill(`Layout ${Date.now() % 1000}`)
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home', { timeout: 30000 })
if (await page.locator('.arrival').count()) await page.locator('.arrival').click({ timeout: 5000 }).catch(() => {})
await page.waitForTimeout(1400)

const project = async () =>
  page
    .evaluate(async () => {
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open('little-internet')
        r.onsuccess = () => res(r.result)
        r.onerror = () => rej(r.error)
      })
      const get = db.transaction('kv', 'readonly').objectStore('kv').get('project')
      return await new Promise((res) => {
        get.onsuccess = () => res(get.result ?? null)
        get.onerror = () => res(null)
      })
    })
    .catch(() => null)

await page.locator('.dock-more-btn').click()
await page.waitForTimeout(400)
await page.locator('.dock-more [role="menuitem"]', { hasText: /website studio/i }).click()
await page.waitForSelector('.at-frame', { timeout: 30000 })
await page.waitForTimeout(2000)

const frame = page.frameLocator('.at-frame')
log('blocks on the page:', await frame.locator('[data-w]').count())
const draft0 = (await project())?.web?.draft
const cols = draft0?.pages?.[0]?.columns ?? 4
const spanOf = (d, id) => d?.widgets?.find((w) => w.id === id)?.layout?.span ?? null

const first = frame.locator('[data-w]').first()
const firstId = await first.getAttribute('data-w')
await first.click()
await page.waitForTimeout(900)
log('selected:', firstId, '| handles:', await page.locator('.at-grip').count())

const box = await first.boundingBox()
const span0 = spanOf(draft0, firstId)
log('span now:', span0, 'of', cols, '| block width:', Math.round(box.width))

/** Presses a handle, moves the pointer by (dx, dy) and releases, all inside the page. */
const dragHandle = (selector, dx, dy) =>
  page.evaluate(
    ({ selector, dx, dy }) => {
      const el = document.querySelector(selector)
      if (!el) return 'no handle'
      const r = el.getBoundingClientRect()
      const x = r.left + r.width / 2
      const y = r.top + r.height / 2
      const mk = (type, cx, cy) => new PointerEvent(type, { bubbles: true, cancelable: true, clientX: cx, clientY: cy, pointerId: 11, isPrimary: true, button: 0 })
      el.dispatchEvent(mk('pointerdown', x, y))
      window.dispatchEvent(mk('pointermove', x + dx, y + dy))
      window.dispatchEvent(mk('pointerup', x + dx, y + dy))
      return 'sent'
    },
    { selector, dx, dy },
  )

// Sideways: one grid column wider.
const unit = box.width / Math.max(1, span0)
log('grip drag:', await dragHandle('.at-grip-wide', unit, 0))
await page.waitForTimeout(1600)
const span1 = spanOf((await project())?.web?.draft, firstId)
log('span after drag:', span0, '->', span1)

// Undo puts it back.
await page.keyboard.press('Control+z')
await page.waitForTimeout(1500)
const undone = spanOf((await project())?.web?.draft, firstId)
log('span after undo:', undone)

// Up and down: move the selected block onto a later one.
if ((await page.locator('.at-grip').count()) === 0) {
  await frame.locator('[data-w]').first().click()
  await page.waitForTimeout(700)
}
const order0 = (await project())?.web?.draft?.widgets?.map((w) => w.id) ?? []
const grip = await page.locator('.at-grip-move').boundingBox()
const second = await frame.locator('[data-w]').nth(1).boundingBox()
if (grip && second) {
  const dx = second.x + second.width / 2 - (grip.x + 13)
  const dy = second.y + second.height / 2 - (grip.y + 13)
  log('move grip drag:', await dragHandle('.at-grip-move', dx, dy))
  await page.waitForTimeout(1600)
}
const order1 = (await project())?.web?.draft?.widgets?.map((w) => w.id) ?? []
log('order before:', order0.slice(0, 3).join(','), '| after:', order1.slice(0, 3).join(','))
log('moved:', order0[0] !== order1[0])

await shot(page, 'scripts/out-layout.png')
log('errors:', errors.slice(0, 4))
await browser.close()
