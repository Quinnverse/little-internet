// Drives the free-canvas editor in headless Chromium (mouse on desktop, CDP touch events at 390x844).
// Run through /projects/sandbox/shots-site/with-server.sh (e2e build on port 8791). Not a real device test.
import { chromium } from '/projects/sandbox/li-v7/node_modules/playwright/index.mjs'
import { go } from '/projects/sandbox/wt-site/scripts/lib/nav.mjs'

const APP = process.env.APP ?? 'http://127.0.0.1:8791/'
const OUT = process.env.OUT ?? '/projects/sandbox/wt-site/docs/v8/evidence/site-editing'
const results = []
const check = (name, ok, extra = '') => {
  results.push({ name, ok: !!ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`)
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] })

async function setup(page, name) {
  await page.goto(APP)
  await page.getByRole('button', { name: /show me a demo|示范家园/ }).click({ timeout: 15000 }).catch(() => {})
  await page.locator('.setup').waitFor()
  await page.locator('.more-opts summary').click()
  await page.getByPlaceholder('Moon’s little home').fill(name)
  await page.getByRole('button', { name: 'Retro Internet' }).click()
  await page.getByRole('button', { name: 'Move in' }).click()
  await page.locator('.home').waitFor({ timeout: 30000 })
}

const draft = (page) =>
  page.evaluate(async () => {
    const req = indexedDB.open('little-internet')
    return await new Promise((res) => {
      req.onsuccess = () => {
        const g = req.result.transaction('kv').objectStore('kv').get('project')
        g.onsuccess = () => res(g.result.web.draft)
      }
    })
  })
const layoutOf = async (page, type, nth = 0) => {
  const d = await draft(page)
  return d.widgets.filter((w) => w.content.type === type)[nth]?.layout
}
const wait = (page, ms = 1000) => page.waitForTimeout(ms)
const pad = (page, label) => page.locator('.af-pad', { has: page.locator(':scope') }).filter({ hasText: '' }).locator(`xpath=self::*[contains(@aria-label,"${label}")]`)
const padBox = async (page, label) => (await page.locator(`.af-pad[aria-label*="${label}"]`).first().boundingBox())

// ---------------------------------------------------------------- desktop (mouse)
{
  const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.log('pageerror', e.message))
  await setup(page, 'Pixel Harbor')
  await go(page, 'Atelier')
  await page.locator('.atelier').waitFor({ timeout: 15000 })
  await page.locator('.af-pad').first().waitFor()
  await wait(page, 800)

  // grid -> free keeps everything where it was
  const gridBoxes = await page.locator('.af-pad').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))
  await page.getByRole('button', { name: 'Responsive grid' }).click()
  await wait(page, 900)
  const freeBoxes = await page.locator('.af-pad').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))
  const near = (a, b, t = 12) => Math.abs(a - b) <= t
  const same = gridBoxes.length === freeBoxes.length && gridBoxes.every((g, i) => near(g.x, freeBoxes[i].x, 30) && near(g.y, freeBoxes[i].y, 40))
  check('switching to Free canvas keeps components roughly where they were (positions within estimate)', same, `${gridBoxes.length} components`)
  const d0 = await draft(page)
  const home = d0.pages[0]
  check('the page is now free and every component has canvas numbers', home.free === true && d0.widgets.every((w) => w.layout.canvasX !== undefined && w.layout.canvasY !== undefined && w.layout.widthPct !== undefined && w.layout.heightPx !== undefined))
  await page.screenshot({ path: `${OUT}/desktop-01-free-canvas.png` })

  // ---- drag a component (whole-widget, mouse)
  const label = 'Boo'
  const before = await layoutOf(page, 'boo')
  let b = await padBox(page, label)
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2 - 60, b.y + b.height / 2 + 40, { steps: 6 })
  await page.mouse.move(b.x + b.width / 2 - 160, b.y + b.height / 2 + 90, { steps: 6 })
  await page.screenshot({ path: `${OUT}/desktop-02-dragging-with-guides.png` })
  await page.mouse.up()
  await wait(page)
  const moved = await layoutOf(page, 'boo')
  check('mouse drag moves the whole component', moved.canvasX !== before.canvasX && moved.canvasY !== before.canvasY, `x ${before.canvasX.toFixed(1)}→${moved.canvasX.toFixed(1)}, y ${before.canvasY}→${moved.canvasY}`)
  check('canvas box stays inside the page (x + width <= 100)', moved.canvasX + moved.widthPct <= 100.0001)
  await page.getByRole('button', { name: 'Undo' }).click()
  await wait(page)
  const undone = await layoutOf(page, 'boo')
  check('one Undo reverts the whole drag', undone.canvasX === before.canvasX && undone.canvasY === before.canvasY)
  await page.getByRole('button', { name: 'Redo' }).click()
  await wait(page)
  const redone = await layoutOf(page, 'boo')
  check('Redo restores it', redone.canvasX === moved.canvasX && redone.canvasY === moved.canvasY)

  // ---- resize with the corner handle
  await page.locator('.af-handle.af-h-se').waitFor()
  const hb = await page.locator('.af-handle.af-h-se').boundingBox()
  const wBefore = (await layoutOf(page, 'boo')).widthPct
  const hBefore = (await layoutOf(page, 'boo')).heightPx
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2)
  await page.mouse.down()
  await page.mouse.move(hb.x + hb.width / 2 - 60, hb.y + hb.height / 2 + 50, { steps: 8 })
  await page.mouse.up()
  await wait(page)
  const sized = await layoutOf(page, 'boo')
  check('corner handle resizes (width and height change)', sized.widthPct !== wBefore && sized.heightPx !== hBefore, `w ${wBefore}→${sized.widthPct}, h ${hBefore}→${sized.heightPx}`)
  await page.screenshot({ path: `${OUT}/desktop-03-resized.png` })

  // ---- rotate
  const rb = await page.locator('.af-handle.af-h-rot').boundingBox()
  const sel = await page.locator('.af-pad.primary').boundingBox()
  const cx = sel.x + sel.width / 2
  const cy = sel.y + sel.height / 2
  await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2)
  await page.mouse.down()
  await page.mouse.move(cx + 140, cy - 30, { steps: 10 })
  await page.screenshot({ path: `${OUT}/desktop-04-rotating.png` })
  await page.mouse.up()
  await wait(page)
  const turned = await layoutOf(page, 'boo')
  check('rotate handle turns the component', Math.abs(turned.angle ?? 0) > 20, `angle ${turned.angle}`)
  // shift snaps to 15 degrees
  const rb2 = await page.locator('.af-handle.af-h-rot').boundingBox()
  const sel2 = await page.locator('.af-pad.primary').boundingBox()
  await page.keyboard.down('Shift')
  await page.mouse.move(rb2.x + rb2.width / 2, rb2.y + rb2.height / 2)
  await page.mouse.down()
  await page.mouse.move(sel2.x + sel2.width / 2 + 120, sel2.y + sel2.height / 2 + 25, { steps: 10 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await wait(page)
  const snapped = await layoutOf(page, 'boo')
  check('Shift snaps the angle to a multiple of 15°', Math.abs(snapped.angle / 15 - Math.round(snapped.angle / 15)) < 1e-6, `angle ${snapped.angle}`)

  // ---- keyboard nudge, one undo step for a burst
  await page.locator('.af-overlay').focus()
  const n0 = await layoutOf(page, 'boo')
  // sent back to back (undo merges key bursts that are less than 1.2 s apart)
  await Promise.all([page.keyboard.press('ArrowRight'), page.keyboard.press('ArrowRight'), page.keyboard.press('ArrowRight'), page.keyboard.press('Shift+ArrowDown')])
  await wait(page)
  const n1 = await layoutOf(page, 'boo')
  check('arrow keys nudge (Shift = bigger)', n1.canvasX > n0.canvasX && n1.canvasY - n0.canvasY >= 20, `x +${(n1.canvasX - n0.canvasX).toFixed(2)}, y +${n1.canvasY - n0.canvasY}`)
  await page.keyboard.press('Control+z')
  await wait(page)
  const n2 = await layoutOf(page, 'boo')
  check('Ctrl+Z undoes the whole nudge burst in one step', n2.canvasX === n0.canvasX && n2.canvasY === n0.canvasY)
  await page.keyboard.press('Control+y')
  await wait(page)
  const n3 = await layoutOf(page, 'boo')
  check('Ctrl+Y redoes it', n3.canvasX === n1.canvasX)

  // ---- multi-select with shift-click, align, distribute, layers
  const ids = ['Welcome', 'Diary', 'Guestbook']
  const first = await padBox(page, ids[0])
  await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2)
  for (const l of ids.slice(1)) {
    const bb = await padBox(page, l)
    await page.keyboard.down('Shift')
    await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2)
    await page.keyboard.up('Shift')
  }
  await wait(page, 300)
  check('shift-click selects several', (await page.locator('.af-pad.on').count()) === 3)
  await page.screenshot({ path: `${OUT}/desktop-05-multi-select.png` })
  await page.getByRole('button', { name: 'Align left edges' }).click()
  await wait(page)
  const dd = await draft(page)
  const picked = dd.widgets.filter((w) => ['welcome', 'diary', 'guestbook'].includes(w.content.type))
  check('Align left puts the three on one left edge', new Set(picked.map((w) => w.layout.canvasX)).size === 1, picked.map((w) => w.layout.canvasX).join(','))
  await page.getByRole('button', { name: 'Spread evenly, top to bottom (3 or more)' }).click()
  await wait(page)
  const front = picked[0].id
  await page.getByRole('button', { name: 'Bring to front' }).click()
  await wait(page)
  const after = await draft(page)
  const layers = after.widgets.filter((w) => picked.some((p) => p.id === w.id)).map((w) => w.layout.layer ?? 0)
  check('Bring to front gives the selection the top layers', Math.max(...after.widgets.map((w) => w.layout.layer ?? 0)) === Math.max(...layers))
  await page.screenshot({ path: `${OUT}/desktop-06-aligned.png` })

  // ---- overlap is allowed
  const a = await padBox(page, 'Cool links')
  const t = await padBox(page, 'Webring')
  await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 10 })
  await page.mouse.up()
  await wait(page)
  const ov = await page.locator('.af-pad[aria-label*="Cool links"]').boundingBox()
  const wr = await page.locator('.af-pad[aria-label*="Webring"]').boundingBox()
  const overlap = ov.x < wr.x + wr.width && wr.x < ov.x + ov.width && ov.y < wr.y + wr.height && wr.y < ov.y + ov.height
  check('components may overlap', overlap)

  // ---- phone view of the same page: one column, in reading order
  await page.getByRole('button', { name: 'Phone' }).click()
  await wait(page, 700)
  const phoneW = await page.locator('.af-wrap').evaluate((e) => e.getBoundingClientRect().width)
  const frame = page.frameLocator('.af-frame')
  const pos = await frame.locator('[data-w]').evaluateAll((els) => els.map((e) => ({ id: e.getAttribute('data-w'), pos: getComputedStyle(e).position, y: Math.round(e.getBoundingClientRect().y), x: e.getBoundingClientRect().x, shown: e.getClientRects().length > 0 })))
  check('phone view shows the page as a normal flow, not absolute positions', pos.every((p) => p.pos !== 'absolute'))
  // The phone shows the same components in reading order (CSS order): top to bottom, then left to right on the canvas.
  const dNow = await draft(page)
  const visible = new Set(pos.filter((p) => p.shown).map((p) => p.id))
  const canvasOrder = [...dNow.widgets].filter((w) => visible.has(w.id)).sort((a, b) => (a.layout.canvasY - b.layout.canvasY) || (a.layout.canvasX - b.layout.canvasX) || (a.order - b.order)).map((w) => w.id)
  const phoneVisual = pos.filter((p) => p.shown).sort((a, b) => a.y - b.y || a.x - b.x).map((p) => p.id)
  // exact match; a mismatch would show up as a different order of ids
  const monotone = JSON.stringify(phoneVisual) === JSON.stringify(canvasOrder)
  check('phone reading order follows the canvas (top to bottom, then left to right)', monotone, monotone ? phoneVisual.slice(0, 6).join(',') : `${phoneVisual.join(',')} vs ${canvasOrder.join(',')}`)
  check('phone frame is 390 wide', Math.abs(phoneW - 390 * (await page.locator('.af-scaled').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a))) < 3, String(phoneW))
  await page.screenshot({ path: `${OUT}/desktop-07-phone-view-of-free-page.png` })
  await ctx.close()
}

// ---------------------------------------------------------------- phone-sized editor, touch
{
  const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.log('pageerror', e.message))
  await setup(page, 'Pixel Harbor')
  await go(page, 'Atelier')
  await page.locator('.atelier').waitFor({ timeout: 15000 })
  await page.locator('.af-pad').first().waitFor()
  await wait(page, 800)
  const cdp = await ctx.newCDPSession(page)
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
  const swipe = async (from, to, steps = 10, hold = 0) => {
    await touch('touchStart', from.x, from.y)
    if (hold) await page.waitForTimeout(hold)
    for (let i = 1; i <= steps; i++) await touch('touchMove', from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)
    await touch('touchEnd')
  }
  const centre = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })

  await page.screenshot({ path: `${OUT}/touch-01-editor-390x844-grid.png` })
  await page.getByRole('button', { name: 'Responsive grid' }).tap()
  await wait(page, 900)
  const freeCount = (await draft(page)).pages[0].free
  check('touch: free canvas can be switched on at 390px width', freeCount === true)
  await page.screenshot({ path: `${OUT}/touch-02-free-canvas-scaled.png` })
  const scale = await page.locator('.af-scaled').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a)
  const fw = await page.locator('.af-scaled').evaluate((e) => e.offsetWidth)
  check('touch: the canvas is a fixed 1024+ px frame scaled down to fit the phone', fw >= 1024 && scale < 0.5, `frame ${fw}px at ${(scale * 100).toFixed(0)}%`)

  // tap selects without opening the panel over the canvas
  const welcome = await padBox(page, 'Welcome')
  await page.touchscreen.tap(centre(welcome).x, centre(welcome).y)
  await wait(page, 300)
  check('touch: tap selects a component', (await page.locator('.af-pad.on').count()) === 1)
  check('touch: tapping the canvas does not cover it with the inspector drawer', (await page.locator('.at-drawer.open').count()) === 0)

  // drag the selected component by touch
  const b0 = await layoutOf(page, 'welcome')
  const sb = await padBox(page, 'Welcome')
  await swipe(centre(sb), { x: centre(sb).x - 30, y: centre(sb).y + 60 })
  await wait(page)
  const b1 = await layoutOf(page, 'welcome')
  check('touch: dragging the selected component moves it', b1.canvasX !== b0.canvasX || b1.canvasY !== b0.canvasY, `y ${b0.canvasY}→${b1.canvasY}`)
  await page.getByRole('button', { name: 'Undo' }).tap()
  await wait(page)
  const bu = await layoutOf(page, 'welcome')
  check('touch: one Undo reverts the whole drag', bu.canvasX === b0.canvasX && bu.canvasY === b0.canvasY)
  await page.getByRole('button', { name: 'Redo' }).tap()
  await wait(page)

  // resize by the corner handle (44px hit area)
  const h = await page.locator('.af-handle.af-h-se').boundingBox()
  check('touch: handle hit area is at least 44 CSS px', h.width >= 43.5 && h.height >= 43.5, `${h.width.toFixed(0)}x${h.height.toFixed(0)}`)
  const w0 = (await layoutOf(page, 'welcome')).widthPct
  await swipe(centre(h), { x: centre(h).x + 20, y: centre(h).y + 30 })
  await wait(page)
  const w1 = await layoutOf(page, 'welcome')
  check('touch: corner handle resizes', w1.widthPct !== w0, `${w0}→${w1.widthPct}`)

  // rotate with the 15° toggle
  await page.getByRole('button', { name: 'Turn in 15° steps' }).tap()
  const rh = await page.locator('.af-handle.af-h-rot').boundingBox()
  const psel = await page.locator('.af-pad.primary').boundingBox()
  await swipe(centre(rh), { x: centre(psel).x + 60, y: centre(psel).y - 8 }, 12)
  await wait(page)
  const rot = await layoutOf(page, 'welcome')
  check('touch: rotate handle turns in 15° steps when the toggle is on', rot.angle !== undefined && rot.angle !== 0 && Math.abs(rot.angle / 15 - Math.round(rot.angle / 15)) < 1e-6, `angle ${rot.angle}`)
  await page.screenshot({ path: `${OUT}/touch-03-after-drag-resize-rotate.png` })

  // select several (toggle), then align
  await page.getByRole('button', { name: 'Select several' }).tap()
  for (const l of ['Diary', 'Guestbook']) {
    const bb = await padBox(page, l)
    await page.touchscreen.tap(centre(bb).x, centre(bb).y)
    await wait(page, 200)
  }
  check('touch: Select several adds components by tapping', (await page.locator('.af-pad.on').count()) === 3, String(await page.locator('.af-pad.on').count()))
  await page.getByRole('button', { name: 'Align top edges' }).tap()
  await wait(page)
  const dd = await draft(page)
  const picked = dd.widgets.filter((w) => ['welcome', 'diary', 'guestbook'].includes(w.content.type))
  check('touch: Align top works on the selection', new Set(picked.map((w) => w.layout.canvasY)).size === 1)
  await page.screenshot({ path: `${OUT}/touch-04-several-aligned.png` })
  await page.getByRole('button', { name: 'Select several' }).tap()

  // scrolling still works on unselected areas
  const st = await page.locator('.at-stage').evaluate((e) => e.scrollTop)
  const bg = { x: 195, y: 600 }
  await swipe(bg, { x: 195, y: 300 }, 8)
  await wait(page, 300)
  const st2 = await page.locator('.at-stage').evaluate((e) => e.scrollTop)
  check('touch: dragging empty space still scrolls the stage', st2 > st || (await page.locator('.at-stage').evaluate((e) => e.scrollHeight <= e.clientHeight)), `${st}→${st2}`)

  // phone preview note
  await page.getByRole('button', { name: /^Phone$/ }).tap().catch(() => {})
  await ctx.close()
}

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
