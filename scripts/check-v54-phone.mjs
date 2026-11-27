// Eleven hotspots is a lot on a phone. Measure them at 390×760: on screen, not under the bottom bar, not on top of
// each other, and each one still big enough to hit with a thumb.
// Usage: node scripts/check-v54-phone.mjs [base]
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'

const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({
  viewport: { width: 390, height: 760 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'en-US',
})
const page = await context.newPage()
page.setDefaultTimeout(120000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const cdp = await context.newCDPSession(page)
const shot = async (name) => {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(`scripts/${name}.png`, Buffer.from(data, 'base64'))
}

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input')
await page.locator('.setup input').first().fill('Pocket Probe')
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home')
if (await page.locator('.arrival').count()) await page.locator('.arrival').click({ timeout: 4000 }).catch(() => {})
await page.waitForTimeout(1200)
// Clear the two cards that sit over the room on a small screen, so the dots are measured as a person would meet them.
if (await page.locator('.bb-close').count()) await page.locator('.bb-close').click({ timeout: 3000 }).catch(() => {})
// The card mounts after the arrival beat, so give it a beat and try again rather than clicking nothing.
for (let i = 0; i < 4; i++) {
  const open = page.locator('.fd-collapse[aria-expanded="true"]')
  if (await open.count()) {
    await open.first().click({ timeout: 3000 }).catch(() => {})
    break
  }
  await page.waitForTimeout(500)
}
await page.waitForTimeout(600)

const read = () =>
  page.evaluate(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const dock = document.querySelector('.dock, .bar, nav')?.getBoundingClientRect()
    return {
      vw,
      vh,
      dockTop: dock ? Math.round(dock.top) : null,
      spots: [...document.querySelectorAll('button.hotspot')].map((el) => {
        const r = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        return {
          id: el.dataset.id ?? '',
          label: el.getAttribute('aria-label') ?? '',
          cx: Math.round(r.x + r.width / 2),
          cy: Math.round(r.y + r.height / 2),
          w: Math.round(r.width),
          h: Math.round(r.height),
          x: Math.round(r.x),
          y: Math.round(r.y),
          onScreen: r.width > 0 && r.x >= 0 && r.y >= 0 && r.x + r.width <= vw && r.y + r.height <= vh,
          hidden: s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 0.35,
        }
      }),
    }
  })

const { vw, vh, dockTop, spots } = await read()
const primary = spots.filter((s) => !s.id.startsWith('memory:'))
console.log('viewport  ', `${vw}×${vh}`, '| dock top', dockTop)
console.log('hotspots  ', primary.length, '|', primary.map((s) => `${s.id}(${s.w}×${s.h})`).join(' '))
console.log('off-screen', primary.filter((s) => !s.onScreen).map((s) => `${s.id}@${s.x},${s.y}`).join(' ') || '(none)')
console.log('hidden    ', primary.filter((s) => s.hidden).map((s) => s.id).join(' ') || '(none)')
console.log('under bar ', primary.filter((s) => dockTop !== null && s.y + 30 > dockTop).map((s) => `${s.id}@${s.cy}`).join(' ') || '(none)')
const small = primary.filter((s) => s.w < 28 || s.h < 28)
console.log('tiny dots ', small.map((s) => `${s.id} ${s.w}×${s.h}`).join(' ') || '(none)')
const close = []
for (let i = 0; i < primary.length; i++)
  for (let j = i + 1; j < primary.length; j++) {
    const d = Math.hypot(primary[i].cx - primary[j].cx, primary[i].cy - primary[j].cy)
    if (d < 24) close.push(`${primary[i].id}~${primary[j].id} ${Math.round(d)}px`)
  }
console.log('overlap   ', close.join(' ') || '(none)')

// A dot on screen is not the same as a dot a thumb can reach: ask what is actually on top of its centre.
const covered = await page.evaluate(() =>
  [...document.querySelectorAll('button.hotspot')]
    .filter((el) => !el.dataset.id?.startsWith('memory:') && getComputedStyle(el).display !== 'none')
    .map((el) => {
      const r = el.getBoundingClientRect()
      const hit = document.elementFromPoint(Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2))
      const ok = hit === el || el.contains(hit) || (hit?.contains(el) ?? false)
      const owner = hit?.closest?.('button.hotspot')?.dataset.id ?? hit?.className?.toString().slice(0, 24) ?? 'nothing'
      return ok ? null : `${el.dataset.id}←${owner}`
    })
    .filter(Boolean),
)
console.log('covered   ', covered.join(' ') || '(none)')
await shot('out-v54-phone')

// The four new ones must actually be tappable, not just on screen: tap with touch, then read the sheet.
for (const id of ['wardrobe', 'album', 'cabinet', 'mailbox']) {
  const spot = primary.find((s) => s.id === id)
  const tapped = await page
    .locator(`button.hotspot[data-id="${id}"]`)
    .tap({ force: true, timeout: 5000 })
    .then(() => 'tap')
    .catch(() => page.locator(`button.hotspot[data-id="${id}"]`).evaluate((el) => el.click()).then(() => 'dom'))
  await page.waitForTimeout(700)
  const opened = await page.evaluate(() => {
    const dlg = document.querySelector('.sheet')
    const tabs = [...document.querySelectorAll('.kind-tabs [role="tab"]')].map((t) => `${t.textContent?.trim()}${t.getAttribute('aria-selected') === 'true' ? '*' : ''}`)
    const mail = [...document.querySelectorAll('.choice-row [role="tab"]')].map((t) => `${t.textContent?.trim()}${t.getAttribute('aria-selected') === 'true' ? '*' : ''}`)
    const box = dlg?.getBoundingClientRect()
    return { title: dlg?.getAttribute('aria-label') ?? null, tabs, mail, boxFits: box ? box.top >= 0 && box.bottom <= window.innerHeight + 1 : null }
  })
  console.log(`tap ${id.padEnd(9)} ${tapped} @${spot?.cx},${spot?.cy} → "${opened.title}" | ${JSON.stringify(opened.tabs.length ? opened.tabs : opened.mail)} | fits ${opened.boxFits}`)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
}
console.log('errors:', errors.slice(0, 3))
await browser.close()
