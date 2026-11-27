// Owner journey check (V5.3): first-run card, twelve steps, pause/replay/skip,
// camera card takeover, decorate panel house specs, walls/closer controls.
// Run: node scripts/check-journey.mjs [baseUrl]
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const out = []
const log = (k, v) => { out.push([k, v]); console.log(k.padEnd(34), typeof v === 'string' ? v : JSON.stringify(v)) }

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 860 }, permissions: ['camera'] })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input', { timeout: 30000 })
await page.locator('.setup input').first().fill('Journey Probe')
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home', { timeout: 30000 })

// 1. Arrival veil, then the journey card.
const veil = await page.locator('.arrival').count()
if (veil) await page.locator('.arrival').click()
await page.waitForSelector('.first-day', { timeout: 20000 })
await page.waitForTimeout(400)
log('arrival veil shown', veil ? 'yes' : 'no')
log('journey card', await page.locator('.first-day').isVisible())
log('count badge', (await page.locator('.fd-count').textContent()) ?? '')
log('steps rendered', await page.locator('.fd-steps li').count())
log('next step highlighted', await page.locator('.fd-steps li.is-next .fd-label').first().textContent())
log('skip buttons', await page.locator('.fd-skip').count())

// 2. Pause / resume really changes the card state.
await page.locator('.fd-act', { hasText: /pause/i }).click()
log('paused class', await page.locator('.first-day.is-paused').count())
const nextWhilePaused = await page.locator('.fd-steps li.is-next').count()
await page.locator('.fd-act', { hasText: /resume/i }).click()
log('next highlight while paused', nextWhilePaused)
log('resumed class', await page.locator('.first-day.is-paused').count())

// 3. A step button goes to the real place (write -> entry sheet).
await page.locator('.fd-step', { hasText: /Write your first record/i }).click()
await page.waitForSelector('.sheet', { timeout: 8000 })
log('entry sheet opened by step', await page.locator('.sheet').isVisible())
await page.locator('.sheet-head .icon-btn').click()
await page.waitForTimeout(500)
log('sheet closed', (await page.locator('.sheet').count()) === 0)
log('card back', await page.locator('.first-day').isVisible())

// 4. Skip one step, then replay keeps progress.
await page.locator('.fd-skip').first().click()
log('skipped steps', await page.locator('.fd-steps li.is-skipped').count())
await page.locator('.fd-act', { hasText: /show again/i }).click()
log('card still visible after replay', await page.locator('.first-day').isVisible())

// 5. Camera card takes over the bottom of the screen (and can be stopped).
await page.locator('.hud-actions button[aria-label="Boo perception"]').click()
await page.waitForSelector('.home-perception', { timeout: 8000 })
log('camera consent card', await page.locator('.home-perception .muted.small').first().textContent())
await page.locator('.home-perception button', { hasText: /use camera/i }).click()
// The hand model is ~18 MB; on this tunnel it takes minutes. The lifecycle is what we check here:
// the track goes live at once, and Stop really releases it. Accuracy is an owner retest on a fast link.
await page.waitForSelector('.gesture-stage[data-state="loading"], .gesture-stage[data-state="on"]', { timeout: 60000 })
log('home has-camera', await page.locator('.home.has-camera').count())
log('stage state', await page.locator('.gesture-stage').getAttribute('data-state'))
log('camera stats live', await page.evaluate(() => window.__liCamera?.stats?.() ?? null))
await page.locator('.gs-stop').click()
await page.waitForTimeout(900)
log('camera stats after stop', await page.evaluate(() => window.__liCamera?.stats?.() ?? null))
log('stage hidden after stop', await page.locator('.gesture-stage').isVisible().catch(() => false))

// 6. Decorate panel: the two homes state their real capacity.
await page.locator('.dock-btn[aria-label="Decorate"]').click()
await page.waitForSelector('.deco', { timeout: 8000 })
log('cabin spec', (await page.locator('.deco-spec').first().textContent())?.trim())
await page.locator('.deco .chip', { hasText: /villa/i }).click()
await page.waitForTimeout(500)
log('villa spec', (await page.locator('.deco-spec').first().textContent())?.trim())
await page.locator('.deco .chip', { hasText: /cabin/i }).click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: /done/i }).click()

// 7. Look closer / cut the walls / reset never throw and change the view.
await page.locator('.dock-more-btn').click()
await page.locator('.dock-more button', { hasText: /cut the walls/i }).click()
log('walls cut pressed', await page.locator('.dock-more button[aria-pressed="true"]').count())
await page.locator('.dock-more button', { hasText: /look closer/i }).click()
await page.waitForTimeout(500)
log('menu still open after closer', await page.locator('.dock-more').count())

log('console errors', errors.slice(0, 5))
await page.screenshot({ path: 'scripts/out-journey.png', fullPage: false })
await browser.close()
console.log('\nSummary:', JSON.stringify(Object.fromEntries(out), null, 2))
