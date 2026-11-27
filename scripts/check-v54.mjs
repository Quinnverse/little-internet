// Two new things, checked against the running build in one pass.
//   A. The four furniture entrances: eleven hotspots on screen, and each one opens the shelf it names.
//   B. "Not me": a real fire can be disowned within a few seconds, and the numbers change accordingly.
// Usage: node scripts/check-v54.mjs [base] [fake-camera-file]
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const VIDEO = process.argv[3] ?? '/tmp/hand.mjpeg'

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${VIDEO}`],
})
const context = await browser.newContext({ permissions: ['camera'], locale: 'en-US', viewport: { width: 1280, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(240000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

const cdp = await context.newCDPSession(page)
const shot = async (name) => {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(`scripts/${name}.png`, Buffer.from(data, 'base64'))
}

const waitFor = async (fn, ms, label) => {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (await fn()) return Math.round((Date.now() - t0) / 1000)
    await page.waitForTimeout(800)
  }
  console.log(`  (gave up waiting for ${label})`)
  return null
}

// ------------------------------------------------------------------ A. furniture
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input')
await page.locator('.setup input').first().fill('Furniture Probe')
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home')
if (await page.locator('.arrival').count()) await page.locator('.arrival').click({ timeout: 4000 }).catch(() => {})
await page.waitForTimeout(1200)
if (await page.locator('.fd-hide').count()) await page.locator('.fd-hide').click({ timeout: 4000 }).catch(() => {})

const spots = await page.evaluate(() => {
  const vw = window.innerWidth
  const vh = window.innerHeight
  return [...document.querySelectorAll('button.hotspot')].map((el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return {
      id: el.dataset.id ?? '',
      label: el.getAttribute('aria-label') ?? '',
      x: Math.round(r.x),
      y: Math.round(r.y),
      w: Math.round(r.width),
      cx: Math.round(r.x + r.width / 2),
      cy: Math.round(r.y + r.height / 2),
      onScreen: r.width > 0 && r.x >= 0 && r.y >= 0 && r.x + r.width <= vw && r.y + r.height <= vh,
      hidden: s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 0.35,
    }
  })
})
const primary = spots.filter((s) => !s.id.startsWith('memory:'))
console.log('hotspots  ', primary.length, '|', primary.map((s) => s.id).join(' '))
const missing = ['diary', 'computer', 'voice', 'pet', 'window', 'door', 'shelf', 'wardrobe', 'album', 'cabinet', 'mailbox'].filter(
  (id) => !primary.some((s) => s.id === id),
)
console.log('missing   ', missing.length ? missing.join(' ') : '(none)')
console.log('off-screen', primary.filter((s) => !s.onScreen || s.hidden).map((s) => `${s.id}@${s.x},${s.y}`).join(' ') || '(none)')
// Two dots on top of each other means one of them is unreachable with a thumb.
const close = []
for (let i = 0; i < primary.length; i++)
  for (let j = i + 1; j < primary.length; j++) {
    const d = Math.hypot(primary[i].cx - primary[j].cx, primary[i].cy - primary[j].cy)
    if (d < 24) close.push(`${primary[i].id}~${primary[j].id} ${Math.round(d)}px`)
  }
console.log('overlap   ', close.join(' ') || '(none)')
console.log('four      ', ['wardrobe', 'album', 'cabinet', 'mailbox'].map((id) => {
  const s = primary.find((p) => p.id === id)
  return s ? `${id} "${s.label}" @${s.x},${s.y}` : `${id} MISSING`
}).join(' | '))

const sheet = () =>
  page.evaluate(() => {
    const dlg = document.querySelector('.sheet')
    const tabs = [...document.querySelectorAll('.kind-tabs [role="tab"]')].map(
      (t) => `${t.textContent?.trim()}${t.getAttribute('aria-selected') === 'true' ? '*' : ''}`,
    )
    const mail = [...document.querySelectorAll('.choice-row [role="tab"]')].map(
      (t) => `${t.querySelector(':scope')?.textContent?.trim() ?? ''}${t.getAttribute('aria-selected') === 'true' ? '*' : ''}`,
    )
    return { title: dlg?.getAttribute('aria-label') ?? null, tabs, mail }
  })

// Journal tab strip: all, diary, reading, collection, outfit, memo, photo, travel, gift.
const expect = { wardrobe: 4, album: 6, cabinet: 3 }
for (const id of ['wardrobe', 'album', 'cabinet', 'mailbox']) {
  const opened = await page
    .locator(`button.hotspot[data-id="${id}"]`)
    .click({ timeout: 5000 })
    .then(() => 'click')
    .catch(() => page.locator(`button.hotspot[data-id="${id}"]`).evaluate((el) => el.click()).then(() => 'dom'))
  await page.waitForTimeout(700)
  const s = await sheet()
  if (id === 'mailbox') {
    const first = s.mail[0] ?? ''
    console.log(`open ${id.padEnd(9)} via ${opened} → "${s.title}" | tabs ${JSON.stringify(s.mail)} | inbox on: ${/\*$/.test(first)}`)
  } else {
    const at = s.tabs.findIndex((t) => t.endsWith('*'))
    console.log(`open ${id.padEnd(9)} via ${opened} → "${s.title}" | tab ${at} "${s.tabs[at] ?? '-'}" | want ${expect[id]} `)
  }
  await shot(`out-v54-${id}`)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
}
console.log('sheets gone', (await sheet()).title === null)

// ------------------------------------------------------------------ B. a fire you can disown
await page.locator('button[aria-label="Boo perception"]').click()
await page.waitForSelector('.home-perception')
await page.evaluate(() => [...document.querySelectorAll('.home-perception button')].find((b) => /try your hands/i.test(b.textContent ?? ''))?.click())
await page.waitForTimeout(400)
await page.evaluate(() => document.querySelector('.gg-off .btn')?.click())
const on = await waitFor(async () => (await page.evaluate(() => document.querySelector('.gesture-stage')?.getAttribute('data-state'))) === 'on', 240000, 'the tracker')
console.log('tracker on', on, 's')

// The fake camera is a photo of two open palms, so a fire is due without anyone moving.
const fired = await waitFor(
  async () => (await page.evaluate(() => document.querySelector('.gs-fire')?.textContent ?? '')) !== '',
  60000,
  'a fire',
)
const strip = await page.evaluate(() => ({
  now: document.querySelector('.gs-now')?.textContent ?? '',
  what: document.querySelector('.gs-fire-what')?.textContent ?? '',
  button: document.querySelector('.gs-fire-no')?.textContent ?? '',
}))
console.log('fire      ', fired !== null, '|', JSON.stringify(strip))
// The strip only lives for five seconds, so read it and press it before touching anything else.
await shot('out-v54-disown')
const savedBefore = await page.evaluate(() => localStorage.getItem('li-gesture-calib'))
const clicked = await page
  .locator('.gs-fire-no')
  .click({ timeout: 5000 })
  .then(() => 'click')
  .catch(() => 'gone')
console.log('disown    ', clicked, '| strip after:', JSON.stringify(await page.evaluate(() => document.querySelector('.gs-fire')?.textContent ?? '(none)')))

// Now read the numbers: same panel, second tab.
await page.evaluate(() => {
  const tabs = [...document.querySelectorAll('.gs-tab')]
  tabs[1]?.click()
})
await page.waitForTimeout(500)
const row = () =>
  page.evaluate(() => {
    const r = [...document.querySelectorAll('.gc-row')].find((x) => /palm/i.test(x.querySelector('strong')?.textContent ?? ''))
    return r
      ? {
          detail: r.querySelector('em')?.textContent ?? '',
          rate: r.querySelector('.gc-score b')?.textContent ?? '',
          prec: r.querySelector('.gc-score i')?.textContent ?? '',
          noBtnDisabled: r.querySelector('.gc-no')?.disabled ?? null,
        }
      : null
  })
const after = await row()
console.log('palm row  ', JSON.stringify(after))
console.log('saved     ', savedBefore, '→', await page.evaluate(() => localStorage.getItem('li-gesture-calib')))
console.log('summary   ', JSON.stringify(await page.evaluate(() => document.querySelector('.gc-sum')?.textContent ?? '')))
await shot('out-v54-disowned')

console.log('errors:', errors.slice(0, 3))
await browser.close()
