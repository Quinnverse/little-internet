import { chromium } from 'playwright'
import { mkdirSync, rmSync } from 'node:fs'
const wait = (ms) => new Promise(r => setTimeout(r, ms))
const dir = '.shots/film8'; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
const shots = dir + '/shots'; mkdirSync(shots, { recursive: true })
const BASE = 'http://localhost:4173/'
const ARGS = ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
const b = await chromium.launch({ args: ARGS })
const b2 = await chromium.launch({ args: ARGS })
const steps = []; const mark = (t) => { steps.push(t); console.log('·', t) }
const boot = async (name, record, br = b) => {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 720 }, ...(record ? { recordVideo: { dir, size: { width: 1280, height: 720 } } } : {}) })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => console.log(name, 'ERR', e.message.slice(0, 100)))
  await p.goto(BASE, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.arrival-plate input', { state: 'visible', timeout: 120000 })
  await wait(5000)
  await p.locator('.arrival-plate input').fill(name); await wait(600)
  await p.locator('.arrival-door').click()
  await p.waitForSelector('.home', { timeout: 120000 }); await wait(8000)
  return { ctx, p }
}
const warm = await boot('Warm', false); await warm.ctx.close(); await wait(1500)
mark('warm')
const a = await boot('Qiyun', true)
mark('home')
await a.p.screenshot({ path: shots + '/01-home.png' })
// a gentle look to the left and back, not into the empty wall
await a.p.mouse.move(700, 420); await a.p.mouse.down()
for (let i = 0; i < 10; i++) { await a.p.mouse.move(700 + i * 9, 420); await wait(70) }
await a.p.mouse.up(); await wait(2200)
await a.p.screenshot({ path: shots + '/02-room.png' })
for (let i = 0; i < 10; i++) { await a.p.mouse.move(790 - i * 9, 420); await wait(60) }
await wait(1200)
// Bobby arrives and walks to the garden
const c = await boot('Bobby', false, b2)
await c.p.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'map' } })))
await wait(2600)
await c.p.getByRole('button', { name: /灯笼花园|Garden/i }).first().click({ force: true }).catch(() => {})
await wait(6000)
mark('bobby in the garden')
// Boo: feed it
const pet = a.p.locator('.hotspot[data-id="pet"]').first()
if (await pet.count()) { await pet.click({ force: true }); await wait(3000) }
const feed = a.p.getByRole('button', { name: /^(Feed it|喂它)$/ }).first()
if (await feed.count()) { await feed.click({ force: true }); await wait(3200); mark('fed boo') }
await a.p.screenshot({ path: shots + '/03-boo-fed.png' })
await a.p.keyboard.press('Escape'); await wait(1800)
// the fog: write, keep
const hand = a.p.locator('[data-testid="hand-write"]').first()
if (await hand.count()) { await hand.click({ force: true }); await wait(3000) }
const box = await a.p.locator('.gesture-fog canvas').first().boundingBox().catch(() => null)
if (box) {
  const cx = box.x + box.width * 0.5, cy = box.y + box.height * 0.44
  await a.p.mouse.move(cx - 210, cy + 30); await a.p.mouse.down()
  for (let i = 1; i <= 46; i++) { await a.p.mouse.move(cx - 210 + i * 9.4, cy + 30 - Math.sin(i / 4.6) * 62); await wait(70) }
  await a.p.mouse.up(); await wait(1600)
}
mark('wrote on the fog')
await a.p.screenshot({ path: shots + '/04-fog.png' })
const keep = a.p.locator('[data-testid="fog-keep"]').first()
if (await keep.count()) { await keep.click({ force: true }); await wait(3800) }
mark('kept the writing')
await a.p.screenshot({ path: shots + '/05-kept.png' })
await a.p.keyboard.press('Escape'); await wait(2000)
// garden with Bobby
await a.p.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'map' } })))
await wait(2800)
await a.p.getByRole('button', { name: /灯笼花园|Garden/i }).first().click({ force: true }).catch(() => {})
await wait(9000)
mark('alice in the garden')
await a.p.screenshot({ path: shots + '/06-garden-two.png' })
// walk toward the middle so the two of them are closer
await a.p.mouse.click(640, 380); await wait(2500)
await a.p.screenshot({ path: shots + '/07-garden-walk.png' })
await a.p.keyboard.press('Escape'); await wait(2200)
// temple: both knock
await a.p.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'map' } })))
await wait(2600)
await a.p.getByRole('button', { name: /小寺|Temple/i }).first().click({ force: true }).catch(() => {})
await wait(9000)
mark('alice in the temple')
const knock = a.p.locator('button:has-text("Knock the wooden fish")').first()
for (let i = 0; i < 3; i++) { if (await knock.count()) await knock.click({ force: true }).catch(() => {}); await wait(1500) }
await c.p.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'map' } })))
await wait(2400)
await c.p.getByRole('button', { name: /小寺|Temple/i }).first().click({ force: true }).catch(() => {})
await wait(8000)
const bknock = c.p.locator('button:has-text("Knock the wooden fish")').first()
if (await bknock.count()) { await bknock.click({ force: true }).catch(() => {}) }
await wait(3000)
await a.p.screenshot({ path: shots + '/08-temple-two.png' })
mark('knocked together')
await wait(4000)
const video = a.p.video()
await a.ctx.close(); await c.ctx.close()
if (video) await video.saveAs(dir + '/film.webm')
console.log('STEPS', steps.join(' | '))
await b.close(); await b2.close()
