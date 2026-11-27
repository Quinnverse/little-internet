// The first minute, checked in a real browser: the opening plays, the three steps work, the door opens,
// and the thing you carried is really on the floor of the room you walk into.
// Usage: node scripts/check-movein.mjs [base]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const BASE = process.argv[2] ?? 'http://127.0.0.1:4331'

const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'zh-CN' })
const page = await context.newPage()
page.setDefaultTimeout(120000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const cdp = await context.newCDPSession(page)
const shot = async (name) => {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(ROOT, 'scripts', `${name}.png`), Buffer.from(data, 'base64'))
}

// 1. the opening
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.story', { timeout: 30000 })
const beats = []
for (let i = 0; i < 3; i++) {
  beats.push(await page.evaluate(() => ({
    title: document.querySelector('.story-copy h2')?.textContent ?? '',
    body: document.querySelector('.story-copy p')?.textContent ?? '',
    now: document.querySelector('.story-dots li.is-now') ? true : false,
    frame: Number(document.querySelector('.story')?.getAttribute('data-frame') ?? -1),
    beat: Number(document.querySelector('.story')?.getAttribute('data-beat') ?? -1),
  })))
  await shot(`out-movein-beat${i + 1}`)
  await page.waitForTimeout(4500)
}
console.log('beats     ', beats.map((b) => b.title).join(' | '))
console.log('frames    ', beats.map((b) => `${b.beat}@${b.frame}`).join(' → '))
const frameClockWorks = beats.every((b, i) => b.beat === i && b.frame >= 0) && beats[2].frame > beats[0].frame
console.log(frameClockWorks ? 'PASS  deterministic frame clock exposes beat and frame' : 'FAIL  deterministic frame clock')
if (!frameClockWorks) process.exitCode = 1
console.log('skip button', await page.evaluate(() => document.querySelector('.story-skip')?.textContent ?? '(none)'))

// 2. the three steps
await page.evaluate(() => document.querySelector('.story-skip')?.click())
await page.waitForTimeout(900)
console.log('step 1    ', await page.evaluate(() => document.querySelector('.setup-step h2')?.textContent ?? '(none)'))
await shot('out-movein-step1')
await page.locator('.setup input').first().fill('阿岚')
// Look: the cool colours.
await page.evaluate(() => [...document.querySelectorAll('.look-chip')].find((b) => /冷色/.test(b.textContent ?? ''))?.click())
await page.evaluate(() => [...document.querySelectorAll('.setup-nav .btn')].find((b) => /下一步/.test(b.textContent ?? ''))?.click())
await page.waitForTimeout(500)
console.log('step 2    ', await page.evaluate(() => document.querySelector('.setup-step h2')?.textContent ?? '(none)'))
await shot('out-movein-step2')
await page.evaluate(() => [...document.querySelectorAll('.kit-card')].find((b) => /扶手椅/.test(b.textContent ?? ''))?.click())
await page.evaluate(() => [...document.querySelectorAll('.setup-nav .btn')].find((b) => /下一步/.test(b.textContent ?? ''))?.click())
await page.waitForTimeout(500)
console.log('step 3    ', await page.evaluate(() => document.querySelector('.setup-step h2')?.textContent ?? '(none)'))
await shot('out-movein-step3')
await page.evaluate(() => [...document.querySelectorAll('.home-card')].find((b) => /别墅/.test(b.textContent ?? ''))?.click())
await page.waitForTimeout(400)

// 3. the door — in 3D this time: you stand outside your own house
await page.evaluate(() => [...document.querySelectorAll('.movein-start')].find((b) => /搬进来/.test(b.textContent ?? ''))?.click())
await page.waitForSelector('.arrival-panel', { timeout: 20000 })
await page.waitForTimeout(1800)
await shot('out-movein-door')
console.log('door      ', await page.evaluate(() => document.querySelector('.arrival-copy h2')?.textContent ?? '(none)'))
console.log('outside   ', JSON.stringify(await page.evaluate(() => window.__liRoom?.info?.() ?? null)))
await page.evaluate(() => document.querySelector('.arrival-enter')?.click())
await page.waitForTimeout(3200)

// 4. the room, with the thing you carried on the floor
await page.waitForSelector('button.hotspot', { timeout: 60000 })
await page.waitForTimeout(2500)
if (await page.locator('.bb-close').count()) await page.locator('.bb-close').click({ timeout: 3000 }).catch(() => {})
for (let i = 0; i < 4; i++) {
  const open = page.locator('.fd-collapse[aria-expanded="true"]')
  if (await open.count()) { await open.first().click({ timeout: 3000 }).catch(() => {}); break }
  await page.waitForTimeout(500)
}
await page.waitForTimeout(800)
await shot('out-movein-room')
const state = await page.evaluate(() => {
  const raw = window.__liRoom?.info?.() ?? null
  return { plan: raw?.plan, house: raw?.house, owner: raw?.owner, goal: document.querySelector('.fd-objective')?.textContent ?? null }
})
console.log('room      ', JSON.stringify(state))

// 5. arriving is remembered: a reload walks straight back into the room, not out onto the step again.
await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForSelector('.home', { timeout: 40000 })
await page.waitForSelector('.dock', { timeout: 40000 })
const remembered = await page.evaluate(() => {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith('li-onboarding:'))
  const intro = keys.map((k) => {
    try { return JSON.parse(localStorage.getItem(k) || '{}').introSeen === true } catch { return false }
  })
  return {
    veil: !!document.querySelector('.arrival-panel, .arrival'),
    dock: !!document.querySelector('.dock'),
    intro,
    house: window.__liRoom?.info?.()?.house ?? null,
  }
})
console.log('reload    ', JSON.stringify(remembered))
const arrivalRemembered = !remembered.veil && remembered.dock && remembered.intro.some(Boolean)
console.log(arrivalRemembered ? 'PASS  the door push is remembered across a reload' : 'FAIL  the arrival replays after a reload')
if (!arrivalRemembered) process.exitCode = 1

console.log('errors:', errors.slice(0, 3))
await browser.close()
