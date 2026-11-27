// Moment Studio, checked in a real browser: a day that matters keeps counting down, a rite remembers
// the days you did it, and a reel keeps the note you wrote — all of it after a reload, none of it published.
// Usage: node scripts/check-moments.mjs [base]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { moveIn } from './lib/movein.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const BASE = process.argv[2] ?? 'http://127.0.0.1:4331'

let pass = 0
let fail = 0
const check = (ok, label, extra = '') => {
  if (ok) pass++
  else fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? `  ${extra}` : ''}`)
}

const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US' })
const page = await context.newPage()
page.setDefaultTimeout(60000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const cdp = await context.newCDPSession(page)
const shot = async (name) => {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(ROOT, 'scripts', `${name}.png`), Buffer.from(data, 'base64'))
}

const openStudio = async () => {
  await page.waitForSelector('.dock-more-btn', { state: 'visible' })
  await page.locator('.dock-more-btn').click()
  await page.waitForSelector('.dock-more', { state: 'visible' })
  await page.locator('.dock-more [role="menuitem"]', { hasText: /dates and little rites/i }).click()
  await page.waitForSelector('.moment', { timeout: 20000 })
}

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await moveIn(page, { name: `Moment ${Date.now() % 1000}` })
if (await page.locator('.fd-hide').count()) await page.locator('.fd-hide').click({ timeout: 5000 }).catch(() => {})
await page.waitForTimeout(600)

// ---------------------------------------------------------------- a day that matters
await openStudio()
await shot('out-moments-calendar')
check(await page.locator('.moment-tab').count() === 3, 'three shelves exist: dates, rites, reels')

const tomorrow = new Date()
tomorrow.setDate(tomorrow.getDate() + 3)
const iso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`
await page.locator('.moment-field input[type="text"]').first().fill('搬进这个家的那天')
await page.locator('.moment-field input[type="date"]').fill(iso)
await page.locator('.moment-form button[type="submit"]').click()
await page.waitForSelector('.moment-row', { timeout: 10000 })
const heroNumber = (await page.locator('.moment-hero-n').textContent().catch(() => '')).trim()
check(heroNumber === '3', 'the next day counts down in days', `hero=${heroNumber}`)
const rowText = (await page.locator('.moment-row').first().innerText()).replace(/\s+/g, ' ')
check(/搬进这个家的那天/.test(rowText) && /in 3 days/.test(rowText), 'the day is listed with its own countdown', rowText.slice(0, 80))
await shot('out-moments-day')

// ---------------------------------------------------------------- a rite you keep
await page.locator('.moment-tab', { hasText: /rites/i }).click()
await page.waitForSelector('.rite-card')
check((await page.locator('.rite-card').count()) === 6, 'six small rites are offered')
await page.locator('.rite-card').first().locator('.rite-do').click()
await page.waitForTimeout(400)
check((await page.locator('.rite-card.is-done').count()) === 1, 'the rite marks itself done for today')
const weekLine = (await page.locator('.moment-lede').innerText()).replace(/\s+/g, ' ')
check(/1 day this week/i.test(weekLine), 'the week line tells the truth', weekLine.slice(0, 60))
await page.locator('.rite-card').first().locator('.rite-note').fill('给外婆')
await page.waitForTimeout(500)
await shot('out-moments-rites')

// ---------------------------------------------------------------- a reel on the shelf
await page.locator('.moment-tab', { hasText: /reels/i }).click()
await page.locator('.moment-field input[type="text"]').first().fill('今年夏天反复看的电影')
await page.locator('.moment-form button[type="submit"]').click()
await page.waitForSelector('.reel-spine', { timeout: 10000 })
check((await page.locator('.reel-spine').count()) === 1, 'the reel is on the shelf')
await page.locator('.reel-spine').first().click()
await page.waitForSelector('.reel-card textarea')
await page.locator('.reel-card textarea').fill('看完那天下了很大的雨。')
await page.locator('.reel-card .btn', { hasText: /save the note/i }).click()
await page.waitForTimeout(500)
await shot('out-moments-reels')

// ---------------------------------------------------------------- closing and coming back
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
check((await page.locator('.sheet').count()) === 0, 'Escape closes the studio')

await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForSelector('.dock, .arrival-panel', { timeout: 40000 })
if (await page.locator('.arrival-enter').count()) await page.evaluate(() => document.querySelector('.arrival-enter')?.click())
await page.waitForSelector('.dock', { timeout: 40000 })
await openStudio()
const afterReload = (await page.locator('.moment-row').first().innerText()).replace(/\s+/g, ' ')
check(/搬进这个家的那天/.test(afterReload), 'the day survives a reload', afterReload.slice(0, 60))
await page.locator('.moment-tab', { hasText: /rites/i }).click()
await page.waitForSelector('.rite-card')
check((await page.locator('.rite-card.is-done').count()) === 1, 'the rite still remembers today')
check((await page.locator('.rite-card').first().locator('.rite-note').inputValue()) === '给外婆', 'the rite keeps its note')
await page.locator('.moment-tab', { hasText: /reels/i }).click()
await page.waitForSelector('.reel-spine')
await page.locator('.reel-spine').first().click()
await page.waitForSelector('.reel-card textarea')
check((await page.locator('.reel-card textarea').inputValue()) === '看完那天下了很大的雨。', 'the reel keeps the note you wrote')

// ---------------------------------------------------------------- and it is nobody else's business
const leaked = await page.evaluate(async () => {
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open('little-internet')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  const get = db.transaction('kv', 'readonly').objectStore('kv').get('project')
  const project = await new Promise((res) => {
    get.onsuccess = () => res(get.result ?? null)
    get.onerror = () => res(null)
  })
  return project?.moments ?? null
})
check(!!leaked && leaked.calendar.length === 1 && leaked.reels.length === 1, 'the shelf is saved with the home')

// Take the reel off the shelf again: removing must work, not just adding.
await page.locator('.reel-card .icon-btn').click()
await page.waitForTimeout(500)
check((await page.locator('.reel-spine').count()) === 0, 'a reel can be taken off the shelf')
await page.keyboard.press('Escape')

check(errors.length === 0, 'no page errors', errors.slice(0, 2).join(' | '))

console.log(`\n${pass}/${pass + fail} checks passed`)
await browser.close()
if (fail > 0) process.exitCode = 1
