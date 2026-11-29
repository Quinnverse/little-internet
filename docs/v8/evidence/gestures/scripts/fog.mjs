import { start, OUT, sleep } from './lib.mjs'
const { browser, page } = await start()
await page.getByRole('button', { name: /By the window|window/i }).first().isVisible().catch(() => {})
// the window hotspot opens the light panel
await page.locator('.hotspot[data-id="window"]').dispatchEvent('click')
await page.getByTestId('fog-open').waitFor({ timeout: 20000 })
await page.screenshot({ path: `${OUT}/fog-0-light-panel.png` })
await page.getByTestId('fog-open').click()
const cv = page.getByTestId('fog-canvas')
await cv.waitFor()
await page.waitForFunction(() => !!window.__liFog, null, { timeout: 10000 })
await sleep(2200)
console.log('real room capture behind glass:', await page.evaluate(() => window.__liFog.hasBackdrop()))
await page.screenshot({ path: `${OUT}/fog-1-fogged.png` })
const b = await cv.boundingBox()
const at = (fx, fy) => [b.x + b.width * fx, b.y + b.height * fy]
// write a word-ish squiggle with the mouse, and a circle
await page.mouse.move(...at(0.2, 0.4)); await page.mouse.down()
for (let i = 0; i <= 50; i++) { const t = i / 50; await page.mouse.move(...at(0.2 + t * 0.45, 0.4 + Math.sin(t * 12) * 0.08)); await sleep(12) }
await page.mouse.up()
await page.mouse.move(...at(0.75, 0.55)); await page.mouse.down()
for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; await page.mouse.move(...at(0.75 + Math.cos(a) * 0.08, 0.55 + Math.sin(a) * 0.14)); await sleep(12) }
await page.mouse.up()
const stat = () => page.evaluate(() => { const s = window.__liFog.state(); return { fogged: +s.field.fogged().toFixed(4), clear: s.field.clearCells(), drops: s.drops?.drops.length ?? 0 } })
console.log('after drawing', JSON.stringify(await stat()))
await sleep(400)
await page.screenshot({ path: `${OUT}/fog-2-marks.png` })
// regrowth: fast setting; sample coverage over time
await page.getByTestId('fog-regrow').selectOption('fast')
const t0 = Date.now()
const samples = []
for (let k = 0; k < 3; k++) { samples.push([Math.round((Date.now() - t0) / 1000), (await stat()).fogged]); await sleep(5500) }
console.log('regrow fast (s, fogged):', JSON.stringify(samples))
await page.screenshot({ path: `${OUT}/fog-3-regrowing.png` })
// draw again and photograph
await page.mouse.move(...at(0.3, 0.7)); await page.mouse.down()
for (let i = 0; i <= 40; i++) { const t = i / 40; await page.mouse.move(...at(0.3 + t * 0.4, 0.7 - Math.sin(t * 6) * 0.1)); await sleep(12) }
await page.mouse.up()
await page.getByTestId('fog-photo').click()
await page.getByTestId('gesture-saved').waitFor({ timeout: 15000 })
const info = await page.evaluate(async () => { const img = document.querySelector('[data-testid=gesture-saved] img'); const bl = await (await fetch(img.src)).blob(); return { w: img.naturalWidth, h: img.naturalHeight, type: bl.type, bytes: bl.size } })
console.log('photograph', JSON.stringify(info))
await page.screenshot({ path: `${OUT}/fog-4-saved.png` })
await page.getByTestId('gesture-saved').getByRole('button').click()
await sleep(300)
await page.screenshot({ path: `${OUT}/fog-5-look.png` })
await page.mouse.click(10, 10)
// keyboard path
await page.getByTestId('fog-clear').click()
await cv.focus()
for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
await page.keyboard.down(' ')
for (let i = 0; i < 20; i++) { await page.keyboard.press('ArrowRight'); await sleep(20) }
await page.keyboard.up(' ')
console.log('after keyboard wipe', JSON.stringify(await stat()))
// private + creation tags: look in the project via the Journal UI later; here check the state through the album page
await page.keyboard.press('Escape')
await sleep(500)
console.log('closed:', !(await page.getByTestId('fog-canvas').count()))
await browser.close()
