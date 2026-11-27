// §7 end to end: publish a home, then open its address like a visitor.
// The website must appear first; the 3D room is a deliberate tap ("step inside").
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const browser = await chromium.launch({ channel: 'chrome' })
const owner = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 900 } })
const errors = []
owner.on('pageerror', (e) => errors.push(`owner: ${e.message}`))

await owner.goto(BASE, { waitUntil: 'domcontentloaded' })
await owner.waitForSelector('.setup input', { timeout: 30000 })
await owner.locator('.setup input').first().fill('Visitor Check')
await owner.getByRole('button', { name: /move in/i }).click()
await owner.waitForSelector('.home', { timeout: 30000 })
if (await owner.locator('.arrival').count()) await owner.locator('.arrival').click()
await owner.waitForTimeout(1500)
const slug = await owner.evaluate(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('little-internet'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
  const tx = db.transaction('kv', 'readonly')
  const get = tx.objectStore('kv').get('project')
  return await new Promise((res) => { get.onsuccess = () => res(get.result?.site?.slug ?? null); get.onerror = () => res(null) })
}).catch(() => null)
console.log('slug', slug)

// Open the computer, publish, wait for the confirmation.
await owner.locator('.hotspot[data-id="computer"]').click()
await owner.waitForSelector('.sheet', { timeout: 8000 })
await owner.locator('.sheet button', { hasText: /publish/i }).first().click()
await owner.waitForSelector('.sheet h3, .sheet', { timeout: 15000 })
await owner.waitForTimeout(500)
const publishBtn = owner.locator('.sheet button', { hasText: /publish/i }).first()
if (await publishBtn.count()) {
  await publishBtn.click()
  await owner.waitForTimeout(4000)
}
const body = await owner.locator('.sheet').innerText().catch(() => '')
console.log('publish panel says:', body.replace(/\s+/g, ' ').slice(0, 260))

const address = slug ? `${BASE}/@${slug}/` : null
if (address) {
  const res = await fetch(address)
  const html = await res.text()
  console.log('visitor page', res.status, 'room button:', html.includes('data-room-open'), 'room.js:', html.includes('room.js'), 'hidden:', /data-room-open[^>]*hidden/.test(html))

  const visitor = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 900 } })
  visitor.on('pageerror', (e) => errors.push(`visitor: ${e.message}`))
  await visitor.goto(address, { waitUntil: 'load' })
  await visitor.waitForTimeout(3500)
  console.log('room overlay on load:', await visitor.locator('.li-room').count())
  const btn = visitor.locator('[data-room-open]')
  console.log('step-inside visible:', await btn.isVisible(), 'text:', (await btn.textContent())?.trim())
  await btn.click()
  await visitor.waitForTimeout(2500)
  console.log('room overlay after tap:', await visitor.locator('.li-room').count(), 'intro:', (await visitor.locator('.li-intro').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 90))
  await visitor.screenshot({ path: 'scripts/out-visitor.png' })
  await visitor.keyboard.press('Escape')
  await visitor.waitForTimeout(600)
  console.log('room overlay after Escape:', await visitor.locator('.li-room').count())
}

console.log('errors:', errors.slice(0, 4))
await browser.close()
