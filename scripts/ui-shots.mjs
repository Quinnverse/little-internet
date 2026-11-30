// Same scenes, same viewport, same clock, two builds: `node scripts/ui-shots.mjs <build-dir> <label> [port]`.
// Writes docs/v8/evidence/ui/<label>/<viewport>-<scene>.png. Headless Chromium with software GL only: this is a layout and
// styling comparison, not a device test. The clock is frozen so the HUD shows the same text in both builds.
import { chromium } from '../node_modules/playwright/index.mjs'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { go } from './lib/nav.mjs'

const [dist, label, port = '8794'] = process.argv.slice(2)
if (!dist || !label) throw new Error('usage: ui-shots.mjs <build-dir> <label> [port]')
const out = new URL(`../docs/v8/evidence/ui/${label}/`, import.meta.url).pathname
fs.mkdirSync(out, { recursive: true })
const data = `/projects/sandbox/shots/data-ui-${label}`
fs.rmSync(data, { recursive: true, force: true })
const srv = spawn('node', ['server/index.ts'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, APP_DIR: dist, PORT: port, DATA_DIR: data }, stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 2500))
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] })
const log = []
const ALL = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } }
// ONLY=07,20-object-records limits the scenes; VIEW=phone limits the viewport (quick iterations).
const only = process.env.ONLY?.split(',')
const want = (n) => !only || only.some((o) => n.includes(o))
const VIEWS = Object.fromEntries(Object.entries(ALL).filter(([k]) => !process.env.VIEW || process.env.VIEW === k))
try {
  for (const [vname, viewport] of Object.entries(VIEWS)) {
    const ctx = await browser.newContext({ locale: 'en-US', viewport, hasTouch: vname === 'phone', isMobile: vname === 'phone', deviceScaleFactor: 1 })
    await ctx.addInitScript(() => {
      const fixed = new Date('2026-11-30T23:40:00').getTime()
      const RealDate = Date
      // eslint-disable-next-line no-global-assign
      Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(fixed) } static now() { return fixed } }
    })
    // First visit, in its own browser context: the arrival, then through the door to the form that makes a home.
    if (want('01')) {
      const c1 = await browser.newContext({ locale: 'en-US', viewport, hasTouch: vname === 'phone', isMobile: vname === 'phone', deviceScaleFactor: 1 })
      const p1 = await c1.newPage()
      const shot1 = async (n) => { await p1.screenshot({ path: `${out}${vname}-${n}.png` }); console.log(vname, n) }
      await p1.goto(`http://127.0.0.1:${port}/`)
      await p1.waitForTimeout(6500)
      await shot1('01-first-run')
      await p1.locator('.arrival-door').click({ timeout: 20000 }).catch((e) => log.push(`${vname} door: ${String(e.message).slice(0, 80)}`))
      await p1.waitForTimeout(6500)
      await shot1('01b-setup')
      await c1.close()
    }
    const page = await ctx.newPage()
    page.on('pageerror', (e) => log.push(`${vname} pageerror ${e.message}`))
    const shot = async (n) => { await page.screenshot({ path: `${out}${vname}-${n}.png` }); console.log(vname, n) }
    const back = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(500) }
    await page.goto(`http://127.0.0.1:${port}/`)
    await page.waitForTimeout(3000)
    await page.getByRole('button', { name: /show me a demo/ }).click({ timeout: 60000 })
    await page.waitForTimeout(800)
    await shot('02-demo-picker')
    await page.getByRole('button', { name: 'Try a demo home' }).click()
    await page.getByRole('button', { name: 'The Midnight Internet' }).click()
    await page.waitForTimeout(600)
    await shot('03-loading')
    await page.locator('.room-canvas').waitFor({ timeout: 90000 })
    await shot('04-arrival-tour')
    await page.getByRole('button', { name: 'Skip tour' }).click().catch(() => {})
    await page.waitForTimeout(5000)
    await shot('05-home-hud')
    const scenes = [
      ['06-tray-bag', async () => { await page.locator('.dock-four').getByRole('button', { name: /^Bag/ }).click() }],
      ['07-archive', async () => { await go(page, 'Journal') }],
      ['08-world-tray', async () => { await page.locator('.dock-four').getByRole('button', { name: /^World/ }).click() }],
      ['09-settings', async () => { await go(page, 'Settings') }],
      ['10-neighbours', async () => { await go(page, 'Neighbours') }],
      ['11-decorate', async () => { await go(page, 'Decorate', { force: true }) }],
      ['12-friends-letters', async () => { await go(page, 'Letters') }],
      ['13-write-diary', async () => { await go(page, 'Write') }],
      ['14-website', async () => { await go(page, 'Website') }],
    ]
    for (const [name, run] of scenes) {
      if (!want(name)) continue
      try {
        await run(); await page.waitForTimeout(1600); await shot(name)
        await page.keyboard.press('Escape'); await page.waitForTimeout(400)
        // A tray closes on the first Escape; a sheet on the second.
        await page.keyboard.press('Escape'); await page.waitForTimeout(500)
        if (name === '11-decorate') await page.getByRole('button', { name: /Done/ }).first().click({ force: true }).catch(() => {})
      } catch (e) { log.push(`${vname} ${name}: ${String(e.message).slice(0, 120)}`) }
    }
    // The room's own objects, through the real tap path.
    for (const id of ['records', 'wall', 'calendar', 'voice', 'diary', 'window']) {
      if (!want(`20-object-${id}`)) continue
      try {
        await page.evaluate(() => window.__view.resetView()); await page.waitForTimeout(1500)
        await page.evaluate((i) => window.__view.choose(i), id)
        await page.locator('.sheet').first().waitFor({ timeout: 60000 })
        await page.waitForTimeout(2200)
        await shot(`20-object-${id}`)
        await page.keyboard.press('Escape'); await page.waitForTimeout(1500)
      } catch (e) { log.push(`${vname} object ${id}: ${String(e.message).slice(0, 120)}`) }
    }
    await ctx.close()
  }
} finally {
  await browser.close()
  srv.kill()
  if (log.length) console.log('NOTES\n' + log.join('\n'))
}
