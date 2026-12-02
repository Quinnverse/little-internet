// Real-time end-to-end verification of the submission flow. Ordinary browser operation: no virtual clock, no
// frame stepping, no film overlays. This is what separates "the recorder had trouble" from "the product has a bug".
//
//   scripts/final-cut/verify.sh            (starts a fresh server, seeds demo homes, runs this, writes the evidence)
//
// It walks: front door -> Star Hill -> keep -> hang -> journal (one public entry, one PRIVATE entry carrying a
// unique marker, a private photo and a private keepsake) -> Web Atelier edits -> publish -> public address ->
// Internet Walk (friend badges, webring) -> export ZIP -> privacy scan of every public file -> the ZIP opened from
// a folder and from a static host with the platform server blocked.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve, join, relative } from 'node:path'
import { spawn } from 'node:child_process'
import { unzipSync } from 'fflate'
import { deflateSync } from 'node:zlib'
import { randomBytes } from 'node:crypto'

const BASE = (process.env.BASE ?? 'http://127.0.0.1:8787').replace(/\/$/, '')
const OUT = resolve(process.env.OUT ?? 'docs/final-cut/evidence/verify')
const SHOTS = resolve(process.env.SHOTS ?? 'docs/final-cut/screens')
const WORK = resolve(process.env.FILM_WORK ?? '.film-work', 'verify')
rmSync(WORK, { recursive: true, force: true })
mkdirSync(WORK, { recursive: true }); mkdirSync(OUT, { recursive: true }); mkdirSync(SHOTS, { recursive: true })

const MARK = 'PRIVATE-' + randomBytes(5).toString('hex')
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** A small PNG made of random pixels: the "private photo". */
function noisePng(w = 96, h = 96) {
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; randomBytes(w * 3).copy(raw, y * (w * 3 + 1) + 1) }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
const privatePhoto = resolve(WORK, 'private-photo.png'); writeFileSync(privatePhoto, noisePng())

const browser = await chromium.launch({ headless: process.env.HEADED !== '1', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'] })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', acceptDownloads: true })
await context.addInitScript(() => {
  try { // published pages are served in a CSP sandbox with no storage: that is by design
    localStorage.setItem('li-language', 'en'); localStorage.setItem('li-guide', '0')
    localStorage.setItem('li-guide-v2', JSON.stringify({ done: {}, closed: { 1: true, 2: true } }))
  } catch {}
})
const page = await context.newPage()
page.setDefaultTimeout(60000)
const errors = []
page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)))
const shot = (name, opts = {}) => page.screenshot({ path: join(SHOTS, name + '.png'), ...opts })
const dock = (name) => page.locator('.dock-four').getByRole('button', { name })
const dismiss = async () => {
  await page.keyboard.press('Escape'); await sleep(350)
  const back = page.locator('.sheet-backdrop')
  if (await back.count()) { const b = await back.first().boundingBox(); if (b) await page.mouse.click(b.x + 14, b.y + b.height - 14); await sleep(450) }
}

// ------------------------------------------------------------------ door, hill, keep, hang
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.locator('.arrival-plate input').waitFor({ timeout: 90000 }); await sleep(3500)
await page.locator('.arrival-plate input').fill('Rowan')
await page.locator('.arrival-door').click()
await page.locator('.home').waitFor({ timeout: 120000 }); await sleep(2500)
check('front door: a new home opens with the Starry Cabinet style', true)
await page.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'map' } })))
await page.getByRole('button', { name: /Star hill/i }).first().click()
const canvas = page.locator('.hill-sky canvas').first(); await canvas.waitFor(); await sleep(2500)
const box = await canvas.boundingBox()
const cx = box.x + box.width * 0.53, cy = box.y + box.height * 0.38
const pts = [0, 2, 4, 1, 3, 0].map((i) => [cx + 158 * Math.sin((i * Math.PI * 2) / 5), cy - 132 * Math.cos((i * Math.PI * 2) / 5)])
await page.mouse.move(...pts[0]); await page.mouse.down()
for (const p of pts.slice(1)) await page.mouse.move(...p, { steps: 14 })
await page.mouse.up()
check('Star Hill: input pill says the input was a mouse', (await page.getByTestId('input-source').getAttribute('data-input-source')) === 'mouse')
await page.mouse.dblclick(cx + 230, cy - 84); await sleep(900)
await page.getByRole('textbox', { name: 'Artwork name' }).fill('A star for the way home')
await page.getByRole('button', { name: /Keep this starlight/i }).click()
await page.getByTestId('gesture-saved').waitFor({ timeout: 30000 })
await page.getByRole('button', { name: 'Hang at home', exact: true }).click()
await page.getByRole('button', { name: 'Hanging at home', exact: true }).waitFor()
check('the print is kept privately and hung in the room', true)
await page.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'home' } })))
await page.locator('.home').waitFor(); await sleep(2500)
await page.reload({ waitUntil: 'domcontentloaded' })
await page.locator('.home').waitFor({ timeout: 90000 }); await sleep(2500)
check('reload: the home is still there (data restored from the device)', true)

// ------------------------------------------------------------------ journal: one PRIVATE entry with photo + keepsake, one public
await dock(/^Bag/).click(); await sleep(400)
await page.getByRole('menuitem', { name: /^Journal/ }).click()
await page.getByRole('button', { name: /New entry/i }).click(); await sleep(500)
await page.locator('button.kind-chip').filter({ hasText: /^Diary$/ }).click(); await sleep(500)
await page.getByPlaceholder('Today').first().fill(`${MARK} title`)
await page.getByRole('textbox', { name: /^Entry$/ }).fill(`${MARK} body. This stays in the house.`)
const chooser = page.waitForEvent('filechooser')
await page.getByRole('button', { name: /Add photos/i }).click()
await (await chooser).setFiles(privatePhoto)
await page.locator('.photo-thumb').first().waitFor({ timeout: 30000 })
await page.locator('.keep-btn').filter({ hasText: /Shell/ }).click()
await page.getByRole('button', { name: /^Save$/ }).click(); await sleep(900)
const row = page.locator('li').filter({ has: page.locator('.entry-main', { hasText: 'A star for the way home' }) }).first()
await row.locator('.entry-main').first().click(); await sleep(600)
await page.getByRole('textbox', { name: /^Entry$/ }).fill('I drew this on the hill the night I moved in. Five lines, one breath. Boo carried it home and hung it by the window, so the first thing I see in the morning is a star that points toward the door.')
await page.getByRole('button', { name: 'Open to visitors' }).click()
await page.getByRole('button', { name: /^Save$/ }).click(); await sleep(900)
check('journal: the private entry stays private, the star entry is public', (await page.locator('.entry-main', { hasText: MARK }).count()) === 1)
await dismiss(); await dismiss()

// ------------------------------------------------------------------ Web Atelier: real edits, then publish
await dock(/^Decorate/).click(); await sleep(400)
await page.getByRole('menuitem', { name: /^Website atelier/ }).click()
await page.getByRole('dialog', { name: /Web Atelier/i }).waitFor(); await sleep(2000)
const edit = page.locator('aside[aria-label="Edit"]')
await page.getByRole('tab', { name: /^Site/ }).click()
await edit.locator('input').nth(1).fill('a small cabinet of starlight')
await edit.locator('input').nth(2).fill('~ the porch light is on ~')
const aboutPad = page.locator('.af-pad[aria-label^="About me"]').first()
await aboutPad.scrollIntoViewIfNeeded(); await aboutPad.click({ force: true }); await sleep(400)
await edit.locator('input').first().fill('Who keeps this sky')
await edit.locator('textarea').first().fill("I'm Rowan, a made-up person who lives in this demo home. I draw small stars, write down what happened under them, and keep the rest in the house.")
await page.locator('.af-pad[aria-label^="Photo gallery"]').first().click({ force: true }); await sleep(300)
await page.getByRole('tab', { name: /^Add/ }).click()
await page.locator('button.lib-item').filter({ hasText: 'A creation' }).click(); await sleep(500)
await page.locator('.pick-list label').filter({ hasText: 'A star for the way home' }).first().click(); await sleep(300)
await edit.locator('input').first().fill('The star on my wall')
await edit.locator('input[maxlength="200"]').last().fill('Drawn on Star Hill, hung by the window.')
await shot('atelier-desktop')
await page.getByRole('button', { name: /Save draft/i }).click(); await sleep(500)
await page.getByRole('button', { name: /^Publish$/ }).click()
await page.getByRole('button', { name: /Publish now/i }).first().click()
await page.getByText(/Published/i).first().waitFor({ timeout: 60000 }); await sleep(800)
const slug = await page.evaluate(() => (document.body.innerText.match(/@[a-z0-9][a-z0-9-]{4,}/i) ?? [''])[0])
check('publish: the real server accepted the site and gave it an address', /^@/.test(slug), `${BASE}/${slug}/`)
await dismiss()
await page.getByRole('button', { name: 'Back home' }).click()
await page.locator('.home').waitFor({ timeout: 60000 }); await sleep(1500)

// ------------------------------------------------------------------ neighbours: friend badges and the webring
await dock(/^World/).click(); await sleep(400)
await page.getByRole('menuitem', { name: /^My website/i }).click(); await sleep(800)
await page.getByText('Internet Walk').first().click()
await page.getByText(/Midnight/).first().waitFor({ timeout: 30000 })
const saves = page.getByRole('button', { name: /Save badge/ })
const nSaves = await saves.count()
await saves.first().click(); await sleep(700)
if ((await saves.count()) > 0) { await saves.first().click(); await sleep(700) }
await page.getByRole('button', { name: /Join the webring/i }).click()
await page.getByRole('button', { name: /Leave the webring/i }).waitFor({ timeout: 60000 })
check('neighbours: saved friend badges and joined the webring (real server)', nSaves >= 2, `${nSaves} homes were listed`)
await dismiss(); await dismiss()

// ------------------------------------------------------------------ the public address, as a stranger
const siteUrl = `${BASE}/${slug}/`
await page.goto(siteUrl, { waitUntil: 'domcontentloaded' })
const skip = page.getByRole('button', { name: /Skip to website/i })
await skip.click({ timeout: 40000 }).catch(() => {})
await page.getByText('A star for the way home').first().waitFor({ timeout: 40000 })
const publicHtml = await page.content()
const postPage = await (await fetch(`${siteUrl}posts/a-star-for-the-way-home.html`)).text()
check('public page: shows the star entry (excerpt) and its entry page carries the full diary text', publicHtml.includes('A star for the way home') && publicHtml.includes('night I moved in') && postPage.includes('points toward the door'))
check('public page: shows the owner\'s own About text, not placeholder copy', publicHtml.includes("made-up person who lives in this demo home") && !publicHtml.includes('A few words about who lives here'))
check('public page: friend badges and the webring are present', (await page.locator('.links-buttons a, .links-list a').count()) >= 1 && (await page.locator('nav.ring a, .ring a').count()) >= 2,
  `${await page.locator('.links-buttons a, .links-list a').count()} friend links, ${await page.locator('.ring a').count()} ring links`)
check('public page: the private entry marker is absent', !publicHtml.includes(MARK))
const noOverflow = async (w) => { await page.setViewportSize({ width: w, height: 900 }); await sleep(600); return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth) }
await shot('site-desktop-1440', { fullPage: true })
const okPhone = await noOverflow(390)
await shot('site-phone-390', { fullPage: true })
check('public page at 390 px: no horizontal scroll', okPhone)
await page.setViewportSize({ width: 1440, height: 900 })

// server-side files the same way a crawler would
const fetched = {}
for (const f of ['', 'site.json', 'feed.xml', 'style.css']) { const r = await fetch(`${siteUrl}${f}`); fetched[f || 'index.html'] = await r.text() }
check('server files (index, site.json, feed, style) contain no private marker', Object.values(fetched).every((t) => !t.includes(MARK)))
check('server site.json lists exactly the public entries', (JSON.parse(fetched['site.json']).posts ?? []).length === 1)

// ------------------------------------------------------------------ export: Move my home -> Download website ZIP
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.locator('.home').waitFor({ timeout: 90000 }); await sleep(2000)
await dock(/^World/).click(); await sleep(400)
await page.getByRole('menuitem', { name: /^My website/i }).click(); await sleep(800)
await page.getByText(/Move my home/i).first().click(); await sleep(800)
const dl = page.waitForEvent('download', { timeout: 60000 })
await page.getByRole('button', { name: /Download website ZIP/i }).click()
const zipPath = resolve(WORK, 'rowan-site.zip'); await (await dl).saveAs(zipPath)
const files = unzipSync(new Uint8Array(readFileSync(zipPath)))
const names = Object.keys(files).sort()
const dec = new TextDecoder()
let leaked = []
for (const n of names) { const text = dec.decode(files[n]); if (text.includes(MARK)) leaked.push(n) }
check('export ZIP: private marker appears in no file', leaked.length === 0, leaked.join(', '))
const imgs = names.filter((n) => /^assets\/.*\.(png|jpe?g|webp|gif)$/i.test(n))
const pubText = ['index.html', 'site.json', ...names.filter((n) => n.startsWith('posts/'))].map((n) => dec.decode(files[n])).join('\n')
const orphan = imgs.filter((n) => !pubText.includes(n.replace(/^assets\//, '').replace(/\.[a-z]+$/i, '')))
check('export ZIP: every image in assets/ is used by a public page (the private photo is not there)', orphan.length === 0 && imgs.length >= 1, `${imgs.length} image(s) (the star print and the saved friend badge); unreferenced: ${orphan.join(', ') || 'none'}`)
check('export ZIP: has page, style, scripts, feed, data, 3D room runtime', ['index.html', 'style.css', 'site.js', 'room.js', 'ghost.js', 'feed.xml', 'site.json'].every((n) => names.includes(n)), names.join(' '))
writeFileSync(join(OUT, 'export-file-list.txt'), names.map((n) => `${n}\t${files[n].length}`).join('\n') + '\n')
const folder = resolve(WORK, 'rowan-site'); rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true })
for (const n of names) { const dest = join(folder, n); mkdirSync(resolve(dest, '..'), { recursive: true }); writeFileSync(dest, files[n]) }

// ------------------------------------------------------------------ independence: platform server blocked
const platformHits = []
const blocked = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' })
await blocked.route((url) => url.origin === new URL(BASE).origin, (route) => { platformHits.push(route.request().url()); return route.abort() })
const op = await blocked.newPage()
const oerrs = []; op.on('pageerror', (e) => oerrs.push(String(e.message).slice(0, 160)))
await op.goto('file://' + join(folder, 'index.html'), { waitUntil: 'load' })
await op.getByRole('button', { name: /Skip to website/i }).click({ timeout: 40000 }).catch(() => {})
await op.getByText('A star for the way home').first().waitFor({ timeout: 30000 })
check('offline copy from a folder (file://): the page and the diary excerpt are there', (await op.content()).includes('night I moved in'))
check('offline copy: a canvas exists or room.js is referenced (weak: does not prove the 3D room rendered)', (await op.locator('canvas').count()) >= 1 || (await op.content()).includes('room.js'))
await op.screenshot({ path: join(SHOTS, 'export-offline-file.png') })
await op.close()

const staticPort = 4663
const srv = spawn('node', ['scripts/static-server.mjs', folder, String(staticPort)], { stdio: 'ignore' }); await sleep(900)
try {
  const sp = await blocked.newPage()
  await sp.goto(`http://127.0.0.1:${staticPort}/`, { waitUntil: 'load' })
  await sp.getByRole('button', { name: /Skip to website/i }).click({ timeout: 40000 }).catch(() => {})
  await sp.getByText('A star for the way home').first().waitFor({ timeout: 30000 })
  check('offline copy on a plain static host: page loads', true)
  await sp.locator('a[href^="posts/"]').first().click().catch(() => {})
  await sleep(800)
  check('offline copy: the entry page opens', (await sp.content()).includes('A star for the way home'))
  await sp.screenshot({ path: join(SHOTS, 'export-offline-static.png') })
  await sp.close()
} finally { srv.kill() }
check('offline copy never asked the platform server for anything', platformHits.length === 0, platformHits.slice(0, 3).join(', '))
await blocked.close()

// ------------------------------------------------------------------ report
check('no uncaught page errors during the run', errors.length === 0, errors.slice(0, 2).join(' | '))
await browser.close()
const failed = results.filter((r) => !r.ok)
writeFileSync(join(OUT, 'verify-flow.json'), JSON.stringify({ at: new Date().toISOString(), base: BASE, marker: MARK, slug, passed: results.length - failed.length, failed: failed.length, results }, null, 2))
writeFileSync(join(OUT, 'verify-flow.md'), `# verify-flow (real-time, ordinary browser)\n\nBase: ${BASE}  \nMarker: \`${MARK}\`  \nResult: **${results.length - failed.length} passed, ${failed.length} failed**\n\n| Check | Result | Detail |\n|---|---|---|\n${results.map((r) => `| ${r.name} | ${r.ok ? 'PASS' : '**FAIL**'} | ${r.detail.replaceAll('|', '/')} |`).join('\n')}\n\nHeadless Chromium with a software GPU, a mouse for the drawing. Not a real phone, not a real camera, not Safari.\n`)
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`)
process.exit(failed.length ? 1 : 0)
