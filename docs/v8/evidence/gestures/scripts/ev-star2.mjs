// Evidence run for star magic. SYNTHETIC hands only: landmarks from tests/perception-fixtures.ts are fed through window.__liFeedHands.
import { start, sleep } from './lib.mjs'
import { hand, heartHands } from '/projects/sandbox/wt-gesture/tests/perception-fixtures.ts'
const OUT = '/projects/sandbox/shots-gesture/ev'
const { browser, page } = await start()
await page.locator('.dock-four').getByRole('button', { name: /^Home/ }).click()
await page.getByRole('menuitem', { name: /Night window/ }).click()
await page.locator('.night-3d canvas').waitFor({ timeout: 30000 })
await page.waitForFunction(() => !!window.__liStar && !!window.__liFeedHands, null, { timeout: 15000 })
await sleep(1200)
const shot = (n) => page.locator('.night-3d').screenshot({ path: `${OUT}/${n}.png` })
const feed = (h) => page.evaluate((x) => window.__liFeedHands(x), h)
const play = async (ms, make) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { await feed(make(Date.now() - t0)); await sleep(25) } }
const bursts = () => page.evaluate(() => window.__liStar.sky().burstCount)
const nextBurst = async (n) => { await page.waitForFunction((k) => window.__liStar.sky().burstCount > k, n, { timeout: 25000 }); await sleep(700) }
const last = () => page.evaluate(() => { const s = window.__liStar.sky(); return { ...s.lastBurst, flash: +s.flash.toFixed(2) } })

await page.getByRole('button', { name: 'Paint with your hands' }).click()
await sleep(800)
await page.getByTestId('star-picker').getByRole('button', { name: /Fireworks/ }).click()
await page.locator('[data-pattern="ring"]').click()
await page.locator('[data-pattern="ring"]').click()
// 5. the drawn shape
await page.locator('[data-pattern="custom"]').click()
await feed([])
const box = await page.locator('.night-3d').boundingBox()
const cx = box.x + box.width * 0.7, cy = box.y + box.height * 0.35
await page.mouse.move(cx, cy - 60); await page.mouse.down()
// a five-point star drawn by hand with the mouse
const pts = [0, 2, 4, 1, 3, 0].map((k) => [cx + Math.sin((k * 2 * Math.PI) / 5) * 70, cy - Math.cos((k * 2 * Math.PI) / 5) * 70])
for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s <= 12; s++) { await page.mouse.move(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * s / 12, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * s / 12); await sleep(14) }
await page.mouse.up()
await shot('star-6-drawn-shape-before-firing')
await page.locator('.night-3d').focus()
const nb = await bursts()
await page.keyboard.down(' '); await sleep(700); await page.keyboard.up(' ')
await nextBurst(nb)
console.log('custom', JSON.stringify(await last()))
await shot('star-7-drawn-shape-fired')
await sleep(2000)
// 6. keep this sky
await page.getByTestId('star-keep').click()
await page.getByTestId('gesture-saved').waitFor({ timeout: 15000 })
await shot('star-8-kept-confirmation')
await page.getByTestId('gesture-saved').getByRole('button').click()
await sleep(400)
await page.screenshot({ path: `${OUT}/star-9-kept-viewer.png` })
await page.mouse.click(5, 5)
// 7. the synthetic two-hand heart opens the keepsake
await play(900, () => heartHands())
await feed([])
await page.getByTestId('heart-keepsake').waitFor({ timeout: 25000 })
await sleep(500)
await page.screenshot({ path: `${OUT}/star-10-synthetic-heart-gesture-keepsake.png` })
await browser.close()
