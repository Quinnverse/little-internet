// The gesture guide, part one: everything that does not need the camera. Six lines, the count, passing on a line,
// the two tuning sliders and their memory, a reload, and the same guide on a phone.
// Usage: node scripts/check-guide-off.mjs [base]
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(60000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

const cdp = await context.newCDPSession(page)
const shot = async (name) => {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(`scripts/${name}.png`, Buffer.from(data, 'base64'))
}

const snap = () =>
  page.evaluate(() => {
    const gg = document.querySelector('.gg')
    const box = gg?.getBoundingClientRect()
    return {
      guides: document.querySelectorAll('.gg').length,
      inCard: !!document.querySelector('.gesture-stage .gg'),
      count: document.querySelector('.gg-count')?.textContent ?? '',
      ticks: document.querySelectorAll('.gg-item.is-done').length,
      skipped: document.querySelectorAll('.gg-item.is-skipped').length,
      current: document.querySelector('.gg-item.is-now strong')?.textContent ?? '',
      rows: [...document.querySelectorAll('.gg-item strong')].map((e) => e.textContent),
      offersStart: !!document.querySelector('.gg-off .btn'),
      offText: document.querySelector('.gg-off')?.textContent?.trim() ?? '',
      sliders: [...document.querySelectorAll('.gg-slider code')].map((e) => e.textContent),
      tune: localStorage.getItem('li-gesture-tuning'),
      box: box ? { top: Math.round(box.top), bottom: Math.round(box.bottom), h: Math.round(box.height) } : null,
      listScrolls: (() => {
        const l = document.querySelector('.gg-list')
        return l ? { scrollH: l.scrollHeight, clientH: l.clientHeight } : null
      })(),
    }
  })

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input')
await page.locator('.setup input').first().fill('Guide Probe')
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home')
if (await page.locator('.arrival').count()) await page.locator('.arrival').click({ timeout: 4000 }).catch(() => {})
await page.waitForTimeout(1200)
if (await page.locator('.fd-hide').count()) await page.locator('.fd-hide').click({ timeout: 4000 }).catch(() => {})

await page.locator('button[aria-label="Boo perception"]').click()
await page.waitForSelector('.home-perception')
console.log('panel offers guide:', await page.evaluate(() => [...document.querySelectorAll('.home-perception button')].some((b) => /try your hands/i.test(b.textContent ?? ''))))
await page.evaluate(() => [...document.querySelectorAll('.home-perception button')].find((b) => /try your hands/i.test(b.textContent ?? ''))?.click())
await page.waitForTimeout(300)

const s0 = await snap()
console.log('rows       ', s0.rows.length, s0.rows)
console.log('count      ', s0.count, '| current', JSON.stringify(s0.current), '| in card', s0.inCard)
console.log('asks for cam', s0.offersStart, '|', JSON.stringify(s0.offText))
await shot('out-guide-off')

// Pass on the line being invited: it must stop being "next" without pretending it was done.
await page.evaluate(() => document.querySelector('.gg-skip')?.click())
await page.waitForTimeout(300)
const s1 = await snap()
console.log('after skip ', s1.count, '| skipped', s1.skipped, '| next', JSON.stringify(s1.current))

// Both sliders reach storage, and the numbers shown are the numbers saved.
await page.evaluate(() => document.querySelector('.gg-tune summary')?.click())
await page.waitForTimeout(200)
// Dragged the way a person drags: valid steps only, through the real input event.
await page.locator('.gg-slider input').first().fill('74')
await page.locator('.gg-slider input').nth(1).fill('450')
await page.waitForTimeout(300)
const s2 = await snap()
console.log('tuning     ', s2.tune, '| shown', s2.sliders.join(' '))

// A reload keeps both, and does not silently reset the guide.
await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForSelector('.home')
await page.locator('button[aria-label="Boo perception"]').click()
await page.waitForSelector('.home-perception')
await page.evaluate(() => [...document.querySelectorAll('.home-perception button')].find((b) => /try your hands/i.test(b.textContent ?? ''))?.click())
await page.waitForTimeout(400)
const s3 = await snap()
console.log('after reload', s3.count, '| skipped', s3.skipped, '| tune', s3.tune, '| sliders', s3.sliders.join(' '))

// Phone: the list stays inside the card and scrolls instead of pushing the sheet off screen.
await page.setViewportSize({ width: 390, height: 760 })
await page.waitForTimeout(600)
const s4 = await snap()
console.log('phone      ', JSON.stringify(s4.box), '| list', JSON.stringify(s4.listScrolls), '| within 760:', s4.box.top >= 0 && s4.box.bottom <= 760)
await shot('out-guide-phone')

console.log('errors:', errors.slice(0, 3))
await browser.close()
