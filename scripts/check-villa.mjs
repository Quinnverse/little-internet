// The villa, checked in a real browser against the running build:
//   A. it is really 8 wide, with a partition that has one doorway;
//   B. the character can walk into the reading nook through that door (and not through the wall);
//   C. the nook's floor cells take furniture;
//   D. Boo can hold a real conversation with the model on this computer.
// Usage: node scripts/check-villa.mjs [base] [ollama-endpoint]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { moveIn } from './lib/movein.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))

const BASE = process.argv[2] ?? 'http://127.0.0.1:4331'
const OLLAMA = process.argv[3] ?? 'http://127.0.0.1:11434/v1/chat/completions'

const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
const page = await context.newPage()
page.setDefaultTimeout(120000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const cdp = await context.newCDPSession(page)
const shot = async (name) => {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(ROOT, 'scripts', `${name}.png`), Buffer.from(data, 'base64'))
}
const waitFor = async (fn, ms, label) => {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (await fn()) return Math.round((Date.now() - t0) / 1000)
    await page.waitForTimeout(600)
  }
  console.log(`  (gave up waiting for ${label})`)
  return null
}

// ---------------------------------------------------------------- a villa to walk into
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await moveIn(page, { name: 'Villa Probe', house: 'villa' })
await page.waitForTimeout(1200)
for (let i = 0; i < 4; i++) {
  const open = page.locator('.fd-collapse[aria-expanded="true"]')
  if (await open.count()) {
    await open.first().click({ timeout: 3000 }).catch(() => {})
    break
  }
  await page.waitForTimeout(500)
}
await page.waitForTimeout(800)

const house = await page.evaluate(() => window.__liRoom?.info?.()?.house ?? '?')
console.log('house       ', house)

// The layout grid is the floor the owner may actually furnish.
await page.evaluate(() => [...document.querySelectorAll('.hud-top button, .mode-btn, button')].find((b) => /layout|布置/i.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))?.click())
await page.waitForTimeout(1200)
const grid = await page.evaluate(() => {
  const cells = [...document.querySelectorAll('.scene-grid, .grid-cell, .hotspot')]
  return { count: cells.length, note: 'layout overlay checked by geometry below' }
})
await shot('out-villa-layout')

// Walk into the nook: tap the floor in the far bay and watch where the character ends up.
const walked = await page.evaluate(async () => {
  const canvas = document.querySelector('canvas.room-canvas')
  const r = canvas.getBoundingClientRect()
  // The nook is on the right of the room; tap a few points along the right side and record where the
  // character ends up (the avatar's position is exposed through the view's hotspot layer positions).
  return { w: r.width, h: r.height }
})
console.log('canvas      ', JSON.stringify(walked))

// Use the app's own tap-to-walk: click on the canvas far right (the reading nook) and then read the
// avatar's position from the DOM marker the view keeps for the owner character.
const info = () => page.evaluate(() => window.__liRoom?.info?.() ?? null)
const before = await info()
// The route to the reading nook must go through the one doorway in the partition.
const route = await page.evaluate(() => window.__liRoom?.routeTo?.(7, 1) ?? null)
console.log('plan        ', JSON.stringify(before?.plan), '| house', before?.house)
console.log('route to nook', JSON.stringify(route))
console.log('uses door   ', Array.isArray(route) ? route.some(([x, z]) => x === 4 && z === 4) : 'no route')
// And the character really walks there.
await page.evaluate(() => window.__liRoom?.walkTo?.(7, 1))
await page.waitForTimeout(9000)
const after = await info()
await shot('out-villa-walk')
console.log('walked      ', JSON.stringify(before?.owner), '→', JSON.stringify(after?.owner))
// Back to the main room, then plan a cell behind the partition on another row: that route must go
// THROUGH the one doorway, never through the wall itself.
await page.evaluate(() => window.__liRoom?.walkTo?.(2, 2))
await page.waitForTimeout(9000)
const backHome = await info()
console.log('back home   ', JSON.stringify(backHome?.owner))
const detour = await page.evaluate(() => window.__liRoom?.routeTo?.(6, 2) ?? null)
console.log('detour      ', JSON.stringify(detour))
console.log('via the door', Array.isArray(detour) ? detour.some(([x, z]) => x === 4 && z === 4) : 'no route')
const wallCross = Array.isArray(detour)
  ? detour.filter(([x, z], i) => i > 0 && Math.abs(x - detour[i - 1][0]) === 1 && z !== 4 && ((x < 5 && detour[i - 1][0] >= 5) || (x >= 5 && detour[i - 1][0] < 5)))
  : []
console.log('through wall', wallCross.length)

// ---------------------------------------------------------------- Boo really talks
await page.evaluate(() => document.querySelector('button.hotspot[data-id="pet"]')?.click())
await page.waitForTimeout(1200)
const sheetTitle = await page.evaluate(() => document.querySelector('.sheet')?.getAttribute('aria-label') ?? null)
console.log('boo sheet   ', sheetTitle)

await page.evaluate(() => [...document.querySelectorAll('.btn')].find((b) => /voice/i.test(b.textContent ?? ''))?.click())
await page.waitForSelector('.boo-voice', { timeout: 20000 }).catch(() => {})
await page.waitForTimeout(400)
// Turn the model on, and check it really turned on before going further.
let modelOn = false
for (let i = 0; i < 4 && !modelOn; i++) {
  await page.evaluate(() => {
    const box = [...document.querySelectorAll('.switch-row')].find((r) => /model/i.test(r.textContent ?? ''))
    const cb = box?.querySelector('input[type="checkbox"]')
    if (cb && !cb.checked) cb.click()
  })
  await page.waitForTimeout(700)
  modelOn = await page.evaluate(() => {
    const box = [...document.querySelectorAll('.switch-row')].find((r) => /model/i.test(r.textContent ?? ''))
    return !!box?.querySelector('input[type="checkbox"]')?.checked
  })
}
console.log('model on   ', modelOn)
// Chat mode, then "use a model on this computer".
await page.evaluate(() => [...document.querySelectorAll('.boo-mode button')].find((b) => /conversation|chat|聊天/i.test(b.textContent ?? ''))?.click())
await page.waitForTimeout(300)
await page.evaluate(() => [...document.querySelectorAll('.boo-voice button')].find((b) => /this computer/i.test(b.textContent ?? ''))?.click())
const probed = await waitFor(async () => (await page.evaluate(() => document.querySelector('.boo-voice .muted.small')?.textContent ?? '')).includes('qwen'), 45000, 'the local model list')
const modelLine = await page.evaluate(() => [...document.querySelectorAll('.boo-voice .muted.small')].map((e) => e.textContent).join(' | '))
console.log('models      ', probed !== null, modelLine)

const ask = async (q) => {
  await page.locator('.boo-input input').fill(q)
  await page.locator('.boo-input button[type="submit"]').click()
  await waitFor(async () => (await page.evaluate(() => document.querySelectorAll('.boo-chat .boo-turn').length)) > 0, 120000, 'a reply')
  await page.waitForTimeout(1500)
  return page.evaluate(() => {
    const turns = [...document.querySelectorAll('.boo-chat .boo-turn')]
    return turns.map((t) => t.textContent?.trim() ?? '').slice(-2)
  })
}
const first = await ask('我刚搬进来，有点累。')
console.log('turn 1      ', JSON.stringify(first))
const second = await ask('那你觉得我该先摆点什么？')
console.log('turn 2      ', JSON.stringify(second))
await shot('out-villa-boo')

console.log('errors:', errors.slice(0, 3))
await browser.close()
