// §13: two independent identities, one real letter. Everything goes through the real server.
import { chromium } from 'playwright'
import { moveIn } from './lib/movein.mjs'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
const log = (...a) => console.log(...a)

async function newHome(name) {
  const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1180, height: 900 } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await moveIn(page, { name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) })
  await page.waitForTimeout(600)
  const slug = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('little-internet'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
    const get = db.transaction('kv', 'readonly').objectStore('kv').get('project')
    return await new Promise((res) => { get.onsuccess = () => res(get.result?.site?.slug ?? null); get.onerror = () => res(null) })
  }).catch(() => null)
  return { ctx, page, slug }
}

async function openLetters(page) {
  // After a reload the door veil can come back, and the dock only exists on the home screen.
  await page.waitForSelector('.dock, .sheet', { timeout: 40000 })
  if (await page.locator('.sheet').count()) return
  if (await page.locator('.arrival-enter').count()) {
    await page.evaluate(() => document.querySelector('.arrival-enter')?.click())
    await page.waitForTimeout(900)
  }
  await page.waitForSelector('.dock-btn[aria-label="Letters"]', { timeout: 30000 })
  await page.locator('.dock-btn[aria-label="Letters"]').first().click()
  await page.waitForSelector('.sheet', { timeout: 20000 })
}

const a = await newHome(`Mail A ${Date.now() % 1000}`)
const b = await newHome(`Mail B ${Date.now() % 1000}`)
log('addresses', a.slug, b.slug)

// Both open Letters once: the server is contacted only after this, and each home claims its address.
for (const who of [a, b]) {
  await openLetters(who.page)
  await who.page.waitForTimeout(2500)
}
log('letters opened on both sides')

// B asks A to be friends, A accepts.
await b.page.locator('.sheet button', { hasText: /friends/i }).first().click().catch(() => {})
await b.page.locator('.sheet input[placeholder*="address"]').fill(a.slug)
await b.page.locator('.sheet button', { hasText: /send request/i }).click()
await b.page.waitForTimeout(2500)
log('request sent, B says:', (await b.page.locator('.sheet [role="status"]').innerText().catch(() => '')).slice(0, 80))

// A did not know about the request yet: the panel does not poll, so A reloads the home.
await a.page.reload({ waitUntil: 'domcontentloaded' })
await a.page.waitForSelector('.home', { timeout: 30000 })
await a.page.waitForTimeout(1500)
await openLetters(a.page)
await a.page.waitForTimeout(2000)
await a.page.locator('.sheet button', { hasText: /friends/i }).first().click().catch(() => {})
await a.page.waitForTimeout(2500)
const accept = a.page.locator('.sheet button', { hasText: /^accept$/i }).first()
log('A sees a request:', await accept.count())
if (await accept.count()) {
  await accept.click()
  await a.page.waitForTimeout(2500)
}
log('A friends list:', (await a.page.locator('.sheet').innerText()).replace(/\s+/g, ' ').slice(0, 200))

// A writes to B: pick a template, choose the recipient, send.
await a.page.locator('.sheet button', { hasText: /write/i }).first().click()
await a.page.waitForTimeout(2000)
const chips = a.page.locator('.letter-editor .chip')
log('templates offered:', await chips.count())
if (await chips.count()) await chips.first().click()
await a.page.waitForTimeout(800)
const next = a.page.locator('button', { hasText: /choose who gets it/i }).first()
log('next enabled:', await next.isEnabled().catch(() => false))
if (await next.isEnabled().catch(() => false)) await next.click()
await a.page.waitForTimeout(1500)
const friend = a.page.locator('.sheet label.switch-row', { hasText: new RegExp(`@${b.slug}`, 'i') }).first()
log('recipient offered:', await friend.count())
if (await friend.count()) await friend.click()
await a.page.waitForTimeout(600)
const checked = await a.page.locator('.sheet label.switch-row input[type="radio"]:checked').count()
log('recipient checked:', checked)
const send = a.page.locator('.sheet .sheet-actions button.btn-primary').last()
log('send enabled:', await send.isEnabled().catch(() => false))
if (await send.isEnabled().catch(() => false)) await send.click()
await a.page.waitForTimeout(6000)
log('A after send:', (await a.page.locator('.sheet').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 180))

// B reloads and looks for the letter.
await b.page.reload({ waitUntil: 'domcontentloaded' })
await b.page.waitForSelector('.home', { timeout: 30000 })
await b.page.waitForTimeout(3000)
await openLetters(b.page)
await b.page.waitForTimeout(3000)
const inbox = (await b.page.locator('.sheet').innerText()).replace(/\s+/g, ' ')
log('B inbox:', inbox.slice(0, 240))
await b.page.screenshot({ path: 'scripts/out-mail.png' })

console.log('errors:', errors.slice(0, 4))
await browser.close()
