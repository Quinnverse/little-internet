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
// 1. synthetic finger draws; 2. synthetic fist gathers
await play(2200, (t) => [hand({ pose: 'point', cx: 0.55 + 0.2 * Math.sin(t / 420), cy: 0.45 + 0.1 * Math.sin(t / 210), size: 0.16 })])
await shot('star-1-synthetic-hand-draw'); await feed([]); await sleep(300)
await play(1600, () => [hand({ pose: 'fist', cx: 0.5, cy: 0.6, size: 0.16 })])
await shot('star-2-synthetic-fist-gathering')
// 3. orb narrow vs wide, then launch
for (const [name, gap] of [['small', 0.22], ['large', 0.62]]) {
  await play(800, () => [hand({ pose: 'open', cx: 0.5 - gap / 2, cy: 0.55, size: 0.16, handedness: 'Left' }), hand({ pose: 'open', cx: 0.5 + gap / 2, cy: 0.55, size: 0.16, handedness: 'Right' })])
  if (name === 'large') await shot('star-3-synthetic-two-hand-orb')
  await play(800, () => [hand({ pose: 'fist', cx: 0.5, cy: 0.6, size: 0.16 })])
  const n = await bursts()
  await play(150, () => [hand({ pose: 'open', cx: 0.5, cy: 0.6, size: 0.16 })]); await feed([])
  await nextBurst(n)
  console.log('orb', name, JSON.stringify(await last()), 'slider', await page.evaluate(() => +window.__liStar.magic.size.toFixed(3)))
  await shot(`star-4-synthetic-orb-${name}-ring`)
  await sleep(2500)
}
// 4. pointer/keyboard path, every pattern (no camera needed)
for (const p of ['peony', 'spiral', 'heart', 'willow', 'star']) {
  await page.locator(`[data-pattern="${p}"]`).click()
  const n = await bursts()
  await page.getByTestId('star-letgo').click()
  await nextBurst(n)
  console.log(p, JSON.stringify(await last()))
  await shot(`star-5-pattern-${p}`)
  await sleep(1500)
}
await browser.close()
