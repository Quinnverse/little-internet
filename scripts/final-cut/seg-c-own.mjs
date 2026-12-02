// Segment C: the public address, a neighbour, the ZIP leaving the platform, and opening it with the platform blocked.
// Continues from the state after segment B2 (published, webring joined).
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { unzipSync } from 'fflate'
import { Film, BASE, WORK } from './rec.mjs'

const film = await new Film({ name: 'c-own' }).start()
const { page } = film
const slug = existsSync(resolve(WORK, 'slug.txt')) ? readFileSync(resolve(WORK, 'slug.txt'), 'utf8').trim() : '@rowan'
const siteUrl = `${BASE}/${slug}/`

// ---------------------------------------------------------------- the public address
await film.quiet(async () => { await page.goto(siteUrl, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3500) })
await film.say('n07')
await film.note(`Public address: ${siteUrl}`)
film.mark('public url')
await film.hold(2.2)
const skip = page.getByRole('button', { name: /Skip to website/i })
if (await skip.isVisible().catch(() => false)) await film.click(skip, 0.7)
await film.hold(1.4)
film.mark('visitor site')
// A slow read down the page: the star, the diary, the neighbours.
async function scroll(dy, sec) { const k = Math.round(sec * 25); await film.cursorTo(640, 400); for (let i = 0; i < k; i++) { await page.mouse.wheel(0, dy / k); await film.frame() } }
await scroll(900, 3.2)
await film.hold(0.8)
await scroll(1100, 3.4)
await film.hold(0.8)
// A neighbour, through the webring: no algorithm, just the next home in the ring.
const ringNext = page.locator('.ring a, .ring-btn').filter({ hasText: /next/i }).first()
if (await ringNext.isVisible().catch(() => false)) {
  await film.click(ringNext, 0.7)
  await film.quiet(async () => { await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(2500) })
  film.mark('neighbour')
  await film.hold(2.2)
}
await film.finishSpeech(0.2)
await film.note('')

// ---------------------------------------------------------------- take it with you
await film.quiet(async () => { await page.goto(BASE, { waitUntil: 'domcontentloaded' }); await page.locator('.home').waitFor({ timeout: 120000 }); await page.waitForTimeout(3500) })
await film.click(page.locator('.dock-four').getByRole('button', { name: /^World/ }), 0.6)
await film.click(page.getByRole('menuitem', { name: /^My website/i }), 0.5)
await film.hold(0.4)
await film.click(page.getByText(/Move my home/i).first(), 0.6)
await film.say('n08')
await film.hold(2.8)
film.mark('move sheet')
const download = page.waitForEvent('download', { timeout: 90000 })
await film.click(page.getByRole('button', { name: /Download website ZIP/i }), 0.7)
const dl = await download
const zipPath = resolve(WORK, 'export', 'rowan-site.zip'); mkdirSync(resolve(WORK, 'export'), { recursive: true })
await dl.saveAs(zipPath)
const files = unzipSync(new Uint8Array(readFileSync(zipPath)))
const folder = resolve(WORK, 'export', 'rowan-site')
for (const [n, data] of Object.entries(files)) { const dest = resolve(folder, n); mkdirSync(resolve(dest, '..'), { recursive: true }); writeFileSync(dest, data) }
film.mark('exported')
await film.note(`rowan-site.zip: ${Object.keys(files).length} plain files, public content only`)
await film.hold(2.2)

// The platform is switched off for this tab: every request to it is refused and counted.
let hits = 0
await film.ctx.route((url) => url.origin === new URL(BASE).origin, (route) => { hits++; return route.abort() })
await film.quiet(async () => { await page.goto('file://' + resolve(folder, 'index.html'), { waitUntil: 'load' }); await page.waitForTimeout(3000) })
await film.note('Opened from a folder. Little Internet is blocked for this page.')
film.mark('offline open')
await film.hold(1.8)
const skip2 = page.getByRole('button', { name: /Skip to website/i })
if (await skip2.isVisible().catch(() => false)) await film.click(skip2, 0.7)
await film.hold(1.6)
film.mark('offline site')
await scroll(800, 2.8)
await film.hold(1.0)
await film.note(`Opened from a folder. Requests to Little Internet: ${hits}.`)
await film.hold(2.2)
await film.finishSpeech(0.3)
await film.note('')
await film.hideCursor()
writeFileSync(resolve(WORK, 'export', 'platform-requests.txt'), `${hits}\n`)
await film.finish()
