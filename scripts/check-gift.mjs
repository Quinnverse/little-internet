// §13 second half: a heart travels between two real homes, gets kept in the Life Archive,
// and then hangs on a real wall. Every assertion is either the UI the owner sees or IndexedDB.
import { chromium } from 'playwright'
import { moveIn } from './lib/movein.mjs'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
const log = (...a) => console.log(...a)

async function readProject(page) {
  return page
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
}

async function newHome(name) {
  const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1180, height: 900 } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await moveIn(page, { name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) })
  await page.waitForTimeout(600)
  const slug = (await readProject(page))?.site?.slug ?? null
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

const stamp = Date.now() % 1000
const a = await newHome(`Gift A ${stamp}`)
const b = await newHome(`Gift B ${stamp}`)
log('addresses', a.slug, b.slug)

for (const who of [a, b]) {
  await openLetters(who.page)
  await who.page.waitForTimeout(2500)
}

// B asks, A accepts.
await b.page.locator('.sheet [role="tab"]', { hasText: /friends/i }).first().click()
await b.page.locator('.sheet input[placeholder*="address"]').fill(a.slug)
await b.page.locator('.sheet button', { hasText: /send request/i }).click()
await b.page.waitForTimeout(2000)
await a.page.reload({ waitUntil: 'domcontentloaded' })
await a.page.waitForSelector('.home', { timeout: 30000 })
await a.page.waitForTimeout(1500)
await openLetters(a.page)
await a.page.locator('.sheet [role="tab"]', { hasText: /friends/i }).first().click()
await a.page.waitForTimeout(2200)
const accept = a.page.locator('.sheet button', { hasText: /^accept$/i }).first()
log('A sees a request:', await accept.count())
if (await accept.count()) {
  await accept.click()
  await a.page.waitForTimeout(2200)
}
await b.page.reload({ waitUntil: 'domcontentloaded' })
await b.page.waitForSelector('.home', { timeout: 30000 })
await b.page.waitForTimeout(1200)
await openLetters(b.page)
await b.page.waitForTimeout(2200)

// B sends a heart: one tap on the heart, then the normal send screen.
const heart = b.page.locator('.sheet button', { hasText: /send a heart/i }).first()
log('heart button:', await heart.count(), 'enabled:', await heart.isEnabled().catch(() => false))
await heart.click()
await b.page.waitForTimeout(1500)
log('heart template in letter:', await b.page.locator('.letter-editor').count())
await b.page.locator('button', { hasText: /choose who gets it/i }).first().click()
await b.page.waitForTimeout(1200)
const send = b.page.locator('.sheet .sheet-actions button.btn-primary').last()
log('send enabled:', await send.isEnabled().catch(() => false))
await send.click()
await b.page.waitForTimeout(5000)
log('B after send:', (await b.page.locator('.sheet').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120))

// A finds the heart, keeps it, then hangs it on the wall.
await a.page.reload({ waitUntil: 'domcontentloaded' })
await a.page.waitForSelector('.home', { timeout: 30000 })
await a.page.waitForTimeout(1500)
await openLetters(a.page)
await a.page.waitForTimeout(2500)
await a.page.locator('.mail-row').first().waitFor({ timeout: 20000 }).catch(() => {})
const row = a.page.locator('.mail-row').first()
log('A inbox rows:', await a.page.locator('.mail-row').count())
await row.click()
await a.page.waitForTimeout(2200)
const keep = a.page.locator('.sheet button', { hasText: /keep in my archive/i }).first()
log('keep button:', await keep.count(), (await keep.innerText().catch(() => '')).slice(0, 40))
await keep.click()
await a.page.waitForTimeout(2500)
let project = await readProject(a.page)
log('gifts in the archive:', project?.gifts?.length ?? 0)

const frame = a.page.locator('.sheet button', { hasText: /put on my wall/i }).first()
log('frame button:', await frame.count(), 'enabled:', await frame.isEnabled().catch(() => false))
await frame.click()
await a.page.waitForTimeout(2500)
project = await readProject(a.page)
const onWall = (project?.room?.memory ?? []).filter((o) => String(o.slot).startsWith('wall-'))
log('keepsakes on walls:', onWall.length)
log('frame button now:', (await a.page.locator('.sheet button', { hasText: /on your wall/i }).first().innerText().catch(() => '')).slice(0, 40))
await a.page.screenshot({ path: 'scripts/out-gift.png' })

// The same letter must be in the Life Archive, not only on the wall.
// Escape unwinds one layer at a time: the opened letter first, then the mailbox.
for (let i = 0; i < 3 && (await a.page.locator('.sheet').count()); i++) {
  await a.page.keyboard.press('Escape')
  await a.page.waitForTimeout(700)
}
log('all sheets closed:', (await a.page.locator('.sheet').count()) === 0)
const journal = a.page.locator('.dock-btn[aria-label="Journal"]').first()
log('journal button:', await journal.count())
if (await journal.count()) {
  await journal.click()
  await a.page.waitForTimeout(2000)
  const text = (await a.page.locator('.sheet').innerText().catch(() => '')).replace(/\s+/g, ' ')
  log('archive mentions the gift:', /gift/i.test(text), '|', text.slice(0, 200))
  await a.page.screenshot({ path: 'scripts/out-gift-archive.png' })
}

log('errors:', errors.slice(0, 4))
await browser.close()
