import { chromium } from 'playwright'
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

/**
 * The competition film, third cut. Real GPU (headed), real UI, no mock screens.
 *
 * Difference from v2: the two beats the judges could not see before are now in the film — the
 * website leaving the platform as a zip and opening from a folder, and the Kiro spec trail
 * (read straight out of `.kiro/` at record time, not a drawing of one).
 *
 *   BASE=http://localhost:4661 node scripts/final-film-v3.mjs
 */
const BASE = (process.env.BASE ?? 'http://127.0.0.1:4660').replace(/\/$/, '')
const OUT = resolve(process.env.OUT ?? 'docs/v8.2/final-film/v3')
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--hide-scrollbars'] })
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  locale: 'en-US',
  acceptDownloads: true,
  recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
})
const page = await context.newPage()
page.setDefaultNavigationTimeout(Number(process.env.NAV_TIMEOUT ?? 30000))
page.setDefaultTimeout(Number(process.env.OP_TIMEOUT ?? 30000))
page.on('crash', () => console.error('!! renderer crashed'))
page.on('close', () => console.error('!! page closed'))
context.on('close', () => console.error('!! context closed'))
browser.on('disconnected', () => console.error('!! browser disconnected'))
const timeline = []
const started = Date.now()
const stamp = (label) => timeline.push({ seconds: (Date.now() - started) / 1000, label })
const beat = async (label) => { stamp(label); console.log(((Date.now() - started) / 1000).toFixed(1), label) }
/** Hold for a number of seconds, measured from the moment the beat started, not from process start. */
const since = async (label, seconds) => {
  const at = timeline.filter((r) => r.label === label).at(-1)?.seconds ?? 0
  await wait(Math.max(0, seconds * 1000 - (Date.now() - started - at * 1000)))
}

await page.addInitScript(() => {
  localStorage.setItem('li-language', 'en')
  localStorage.setItem('li-guide', '0')
  // Day 1 and day 2 are closed, so the room is not wearing a checklist in the film.
  localStorage.setItem('li-guide-v2', JSON.stringify({ done: {}, closed: { 1: true, 2: true } }))
})
await page.goto(BASE, { waitUntil: 'domcontentloaded' })

// --- A cursor you can actually see: Playwright's pointer is not captured by the video encoder.
const OVERLAY = () => {
  if (document.querySelector('#film-cursor')) return
  const style = document.createElement('style')
  style.textContent = `
    .guide{display:none!important}
    .boo-tour{display:none!important}
    #film-cursor{position:fixed;z-index:2147483647;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;
      border-radius:50%;pointer-events:none;opacity:0;transition:opacity .3s,transform .06s linear;
      background:radial-gradient(circle at 50% 50%,rgba(255,246,224,.95),rgba(255,214,150,.45) 45%,rgba(255,190,120,0) 70%);
      box-shadow:0 0 14px 4px rgba(255,206,140,.35)}
    #film-cursor.on{opacity:1}
    #film-cursor::after{content:'';position:absolute;inset:9px;border-radius:50%;background:#fff8e8;box-shadow:0 0 8px #ffd9a0}
    #film-cursor.tap{transform:scale(.72)}
    #film-title{position:fixed;z-index:2147483646;inset:0;display:grid;place-items:center;background:#080a13;
      color:#f7ecd8;text-align:center;font-family:Georgia,'Times New Roman',serif;opacity:0;pointer-events:none;transition:opacity 1.2s ease}
    #film-title.on{opacity:1}
    #film-title .in{padding:0 40px}
    #film-title .kicker{font:600 12px/1 ui-sans-serif,system-ui;letter-spacing:.34em;text-transform:uppercase;color:#c8a878;margin:0 0 26px}
    #film-title h1{font-size:50px;line-height:1.16;margin:0 0 20px;font-weight:600;white-space:nowrap}
    #film-title p{font:16px/1.6 ui-sans-serif,system-ui;color:#b9ab97;margin:0}
    #film-card{position:fixed;z-index:2147483646;inset:0;display:none;place-items:center;background:radial-gradient(60% 50% at 50% 30%,#191426,#080a13 70%);
      color:#fff4df;text-align:center;font-family:Georgia,serif}
    #film-card.on{display:grid}
    #film-card .in{max-width:900px;padding:0 40px}
    #film-card h1{font-size:60px;margin:0 0 18px;font-weight:600;letter-spacing:.01em}
    #film-card .line{font:20px/1.6 ui-sans-serif,system-ui;color:#d9c9ae;margin:0 0 30px}
    #film-card .quote{font:italic 23px/1.5 Georgia,serif;color:#f3e2c6;margin:0 auto;max-width:720px}
    #film-card .sig{margin-top:32px;font:600 11px/1 ui-sans-serif,system-ui;letter-spacing:.3em;text-transform:uppercase;color:#a08d74}
    #film-kiro{position:fixed;z-index:2147483646;inset:0;display:none;background:#0b0c10;color:#cfd3dd;
      font:13px/1.62 ui-monospace,SFMono-Regular,Menlo,monospace;padding:52px 64px}
    #film-kiro.on{display:block}
    #film-kiro .kicker{font:600 10px/1 ui-sans-serif,system-ui;letter-spacing:.3em;text-transform:uppercase;color:#7f8aa3;margin:0 0 10px}
    #film-kiro h1{font:600 26px/1.2 Georgia,serif;color:#f2ecdd;margin:0 0 26px}
    #film-kiro .cols{display:grid;grid-template-columns:1fr 1fr 1fr;gap:26px}
    #film-kiro .col{background:#111319;border:1px solid #1d2130;border-radius:8px;padding:16px 18px;height:392px;overflow:hidden}
    #film-kiro .file{font-size:11px;color:#c9a36a;margin:0 0 10px;letter-spacing:.04em}
    #film-kiro pre{margin:0;white-space:pre-wrap;font-size:11.5px;line-height:1.58;color:#aab1c2}
    #film-kiro .line2{opacity:0;transition:opacity .5s}
    #film-kiro .foot{margin-top:22px;font:12px/1.6 ui-sans-serif,system-ui;color:#7d869c}
  `
  document.head.appendChild(style)
  const c = document.createElement('div'); c.id = 'film-cursor'; document.body.appendChild(c)
  const title = document.createElement('div'); title.id = 'film-title'
  title.innerHTML = '<div class="in"><p class="kicker">Little Internet · Kiro Hackathon 2026</p><h1>The internet used to be a place<br/>we called home.</h1><p>GeoCities, revived as a home you can walk into — and truly own.</p></div>'
  document.body.appendChild(title)
  const card = document.createElement('div'); card.id = 'film-card'
  card.innerHTML = '<div class="in"><h1>Little Internet</h1><p class="line">A quiet corner of the open web — a home, a journal, and a homepage that belong to you.</p><p class="quote">“The internet used to be a place we called home.<br/>Let’s make it ours again.”</p><p class="sig">Spec-first, built with Kiro</p></div>'
  document.body.appendChild(card)
  const kiro = document.createElement('div'); kiro.id = 'film-kiro'
  document.body.appendChild(kiro)
}
const installOverlay = () => page.evaluate(OVERLAY)
await installOverlay()

async function cursor(x, y) {
  await page.mouse.move(x, y)
  await page.evaluate(([px, py]) => {
    const c = document.querySelector('#film-cursor')
    if (!c) return
    c.classList.add('on'); c.style.left = px + 'px'; c.style.top = py + 'px'
  }, [x, y])
}
async function glide(x, y, steps = 24) {
  const from = await page.evaluate(() => {
    const c = document.querySelector('#film-cursor')
    return c ? [parseFloat(c.style.left) || 640, parseFloat(c.style.top) || 360] : [640, 360]
  })
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, e = t * t * (3 - 2 * t)
    await cursor(from[0] + (x - from[0]) * e, from[1] + (y - from[1]) * e)
    await wait(16)
  }
}
async function tap(x, y) {
  await glide(x, y, 16)
  await page.evaluate(() => document.querySelector('#film-cursor')?.classList.add('tap'))
  await page.mouse.down(); await page.mouse.up()
  await wait(110)
  await page.evaluate(() => document.querySelector('#film-cursor')?.classList.remove('tap'))
}
async function clickText(pattern, { exact = false, nth = 0 } = {}) {
  const el = page.getByText(pattern, { exact }).nth(nth)
  await el.waitFor({ timeout: 30_000 })
  const b = await el.boundingBox()
  if (b) await tap(b.x + b.width / 2, b.y + b.height / 2); else await el.click({ force: true })
}
async function clickRole(role, name, { exact = false, nth = 0 } = {}) {
  const el = page.getByRole(role, { name, exact }).nth(nth)
  await el.waitFor({ timeout: 30_000 })
  const b = await el.boundingBox()
  if (b) await tap(b.x + b.width / 2, b.y + b.height / 2); else await el.click({ force: true })
}
async function dismiss() {
  await page.keyboard.press('Escape').catch(() => undefined)
  await wait(320)
  const back = page.locator('.sheet-backdrop')
  if (await back.count()) {
    const b = await back.first().boundingBox()
    if (b) await page.mouse.click(b.x + 14, b.y + b.height - 14)
    await wait(420)
  }
}
const overlay = (id, on) => page.evaluate(([i, o]) => document.querySelector(i)?.classList.toggle('on', o), [id, on])

// ─── 00:00 title ─────────────────────────────────────────────────────────────
await wait(900)
await overlay('#film-title', true)
await beat('title')
await wait(7600)
await overlay('#film-title', false)
await wait(900)

// ─── 00:10 the doorstep ──────────────────────────────────────────────────────
await page.locator('.arrival-plate input').waitFor({ timeout: 40_000 })
await beat('doorstep')
await wait(1300)
const nameBox = await page.locator('.arrival-plate input').boundingBox()
if (nameBox) await tap(nameBox.x + nameBox.width / 2, nameBox.y + nameBox.height / 2)
await page.locator('.arrival-plate input').fill('Rowan')
await wait(700)
const door = await page.locator('.arrival-door').boundingBox()
if (door) await tap(door.x + door.width / 2, door.y + door.height / 2)
await beat('door')
await page.locator('.home').waitFor({ timeout: 90_000 })
await beat('home')
await wait(5200)

// A slow look around: the room is the product, give it four seconds of quiet.
await glide(770, 402, 18)
await page.mouse.down()
for (let i = 0; i < 16; i++) { await cursor(770 - i * 8, 402); await wait(20) }
await page.mouse.up()
await wait(900)
await page.mouse.down()
for (let i = 0; i < 16; i++) { await cursor(642 + i * 8, 402); await wait(20) }
await page.mouse.up()
await beat('look around')

// ─── Star Hill ──────────────────────────────────────────────────────────────
await page.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'map' } })))
await page.getByRole('button', { name: /Star hill/i }).first().waitFor({ timeout: 30_000 })
const hillBtn = await page.getByRole('button', { name: /Star hill/i }).first().boundingBox()
if (hillBtn) await tap(hillBtn.x + hillBtn.width / 2, hillBtn.y + hillBtn.height / 2)
await page.locator('.place').waitFor({ timeout: 30_000 })
await beat('star hill')
await wait(3600)

const sky = page.locator('.hill-sky canvas').first()
await sky.waitFor({ timeout: 30_000 })
const box = await sky.boundingBox()
if (!box) throw new Error('Star Hill canvas has no bounds')
const cx = box.x + box.width * 0.53
const cy = box.y + box.height * 0.38
const pts = [0, 2, 4, 1, 3, 0].map((i) => [cx + 158 * Math.sin((i * Math.PI * 2) / 5), cy - 132 * Math.cos((i * Math.PI * 2) / 5)])
await cursor(...pts[0])
await page.mouse.down()
for (const p of pts.slice(1)) {
  const from = await page.evaluate(() => [parseFloat(document.querySelector('#film-cursor').style.left), parseFloat(document.querySelector('#film-cursor').style.top)])
  for (let i = 1; i <= 16; i++) {
    const t = i / 16
    await cursor(from[0] + (p[0] - from[0]) * t, from[1] + (p[1] - from[1]) * t)
    await wait(16)
  }
}
await page.mouse.up()
await beat('drawn')
await wait(900)
// Two fireworks, one either side, so the whole sky answers the drawing.
await page.mouse.dblclick(cx + 230, cy - 84)
await wait(1350)
await page.mouse.dblclick(cx - 250, cy + 34)
await beat('firework')
await wait(1500)

const nameField = page.getByRole('textbox', { name: 'Artwork name' })
if (await nameField.count()) {
  const nb = await nameField.first().boundingBox()
  if (nb) await tap(nb.x + nb.width / 2, nb.y + nb.height / 2)
  await nameField.first().fill('A star for the way home')
}
await wait(600)
await clickRole('button', /Keep this starlight/i)
await beat('kept')
await page.getByTestId('gesture-saved').waitFor({ timeout: 20_000 }).catch(() => undefined)
await wait(1500)
await clickRole('button', 'Hang at home', { exact: true })
await page.getByRole('button', { name: 'Hanging at home', exact: true }).waitFor({ timeout: 20_000 }).catch(() => undefined)
await beat('hung')
await wait(2600)

// ─── back in the room: the print is on the wall, and survives a reload ───────
await page.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'home' } })))
await page.locator('.home').waitFor({ timeout: 40_000 })
await beat('home again')
await wait(2000)
await page.reload({ waitUntil: 'domcontentloaded' })
await page.locator('.home').waitFor({ timeout: 60_000 })
await installOverlay()
await beat('reloaded')
await wait(3000)

// ─── journal: make that one entry public, on purpose ────────────────────────
await page.locator('.dock-four').getByRole('button', { name: /^Bag/ }).click()
await wait(450)
await clickRole('menuitem', /^Journal/)
const entryRow = page.locator('li').filter({ has: page.locator('.entry-main', { hasText: 'A star for the way home' }) }).first()
await entryRow.waitFor({ timeout: 20_000 })
await beat('journal')
await wait(3000)
const eb = await entryRow.locator('.entry-main').first().boundingBox()
if (eb) await glide(eb.x + eb.width * 0.45, eb.y + Math.min(26, eb.height / 2), 20)
await wait(1100)
const lock = entryRow.locator('.entry-door').first()
const lb = await lock.boundingBox()
if (lb) await tap(lb.x + lb.width / 2, lb.y + lb.height / 2)
await wait(900)
await beat('public')
await wait(1200)
await dismiss()
await dismiss()
await wait(500)

// ─── the CRT, and the site it shows ─────────────────────────────────────────
await page.locator('.dock-four').getByRole('button', { name: /^World/ }).click()
await wait(500)
await clickRole('menuitem', /^My website/i)
await wait(1500)
await clickText(/^Visit my website/i)
await wait(2400)
await beat('site preview')
await wait(2600)
// Scroll the homepage: the photographs, the notebook, the guestbook.
const frame = page.frames().find((f) => f.url().includes('/preview/'))
if (frame) {
  await frame.evaluate(() => window.scrollTo({ top: 420, behavior: 'smooth' }))
  await wait(1800)
  await frame.evaluate(() => window.scrollTo({ top: 1180, behavior: 'smooth' }))
  await wait(2200)
  await frame.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
  await wait(900)
}
await beat('scrolled')

// ─── publish ────────────────────────────────────────────────────────────────
await clickRole('button', 'Done', { exact: true })
await wait(600)
await dismiss()
await wait(500)
await page.locator('.dock-four').getByRole('button', { name: /^Decorate/ }).click()
await wait(450)
await clickRole('menuitem', /^Website atelier/)
await page.getByRole('dialog', { name: /Web Atelier/i }).waitFor({ timeout: 25_000 })
await wait(1200)
await beat('atelier')
await clickRole('button', /Phone/i)
await wait(2200)
await beat('phone')
await clickRole('button', /Desktop/i)
await wait(900)
await clickRole('button', /^Publish$/)
await wait(1100)
const publishNow = page.getByRole('button', { name: /Publish now/i }).first()
if (await publishNow.count()) {
  const pb = await publishNow.boundingBox()
  if (pb) await tap(pb.x + pb.width / 2, pb.y + pb.height / 2)
}
await page.getByText(/Published/i).first().waitFor({ timeout: 30_000 }).catch(() => undefined)
await wait(1600)
const slug = await page.evaluate(() => (document.body.innerText.match(/@[a-z0-9][a-z0-9-]{4,}/i) ?? [''])[0])
console.log('slug', slug)
await beat('published')
await wait(1000)
await dismiss()
await wait(600)

// ─── the visitor address ────────────────────────────────────────────────────
if (slug) await page.goto(`${BASE}/${slug}/`, { waitUntil: 'domcontentloaded' })
await installOverlay()
await beat('public url')
await wait(2200)
await clickRole('button', /Skip to website/i)
await wait(2200)
await beat('visitor site')
await wait(2600)
await page.evaluate(() => window.scrollTo({ top: 460, behavior: 'smooth' }))
await wait(2200)
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
await wait(700)

// ─── ownership: the site leaves the platform ────────────────────────────────
await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
await page.locator('.home').waitFor({ timeout: 40_000 })
await installOverlay()
await wait(2200)
await page.locator('.dock-four').getByRole('button', { name: /^World/ }).click()
await wait(500)
await clickRole('menuitem', /^My website/i)
await wait(1300)
await clickText(/Move my home/i)
await wait(1200)
await beat('move sheet')
const downloadPromise = page.waitForEvent('download', { timeout: 60_000 })
await clickRole('button', /Download website ZIP/i)
const dl = await downloadPromise
const zipPath = resolve(OUT, 'rowan-site.zip')
await dl.saveAs(zipPath)
await wait(900)
const unzipped = resolve(OUT, 'rowan-site')
rmSync(unzipped, { recursive: true, force: true })
execFileSync('unzip', ['-o', '-q', zipPath, '-d', unzipped])
await beat('exported')
// Opened from a folder, with no Little Internet server anywhere: the same homepage.
await page.goto('file://' + resolve(unzipped, 'index.html'), { waitUntil: 'load' })
await installOverlay()
await wait(2600)
await beat('offline open')
await wait(2400)
await clickRole('button', /Skip to website/i)
await wait(2200)
await beat('offline site')
await wait(3000)
await page.evaluate(() => window.scrollTo({ top: 520, behavior: 'smooth' }))
await wait(2400)

// ─── Kiro: the spec trail, read out of the repository ───────────────────────
// A blank page, not the exported site: the export ships a strict CSP (`style-src 'self'`), so an
// injected stylesheet there is blocked and the panel would be an unstyled div below the fold.
await page.goto('about:blank', { waitUntil: 'domcontentloaded' })
await installOverlay()
const read = (p) => readFileSync(resolve(p), 'utf8')
const specs = [
  ['final-polish · requirements', '.kiro/specs/final-polish/requirements.md'],
  ['site-core · requirements', '.kiro/specs/site-core/requirements.md'],
  ['room3d · design', '.kiro/specs/room3d/design.md'],
]
const kiroCols = specs.map(([name, path]) => {
  const body = read(path).split('\n').filter((l) => l.trim()).slice(0, 26).join('\n')
  return { name, body }
})
const hook = read('.kiro/hooks/typecheck-before-stop.json')
await page.evaluate(({ cols, hookText }) => {
  const k = document.querySelector('#film-kiro')
  if (!k) return
  k.innerHTML = `<p class="kicker">The repository, not a mock · .kiro/</p>
    <h1>Every room in this film began as a spec.</h1>
    <div class="cols">${cols.map((c) => `<div class="col"><p class="file">.kiro/specs · ${c.name}</p><pre>${c.body.replace(/[<>&]/g, (m) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[m]))}</pre></div>`).join('')}</div>
    <p class="foot">hooks/typecheck-before-stop.json — every stop runs the type checker before the agent may finish: ${hookText.trim().split('\n').length} lines, unedited.</p>`
}, { cols: kiroCols, hookText: hook })
await overlay('#film-kiro', true)
await beat('kiro')
await wait(9000)
await overlay('#film-kiro', false)
await wait(600)

// ─── end card ───────────────────────────────────────────────────────────────
await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
await page.locator('.home').waitFor({ timeout: 40_000 })
await installOverlay()
await beat('end home')
await wait(3200)
await page.evaluate(() => document.querySelector('#film-cursor')?.classList.remove('on'))
await overlay('#film-card', true)
await beat('end card')
await wait(7000)
await overlay('#film-card', false)
await wait(400)
await beat('cut')

const video = page.video()
await context.close()
if (video) await video.saveAs(resolve(OUT, 'little-internet-film-v3.webm'))
await browser.close()
writeFileSync(resolve(OUT, 'timeline.json'), JSON.stringify(timeline, null, 2))
writeFileSync(resolve(OUT, 'timeline.md'), timeline.map((r) => `- ${r.seconds.toFixed(1)}s — ${r.label}`).join('\n') + '\n')
console.log(`Recorded ${timeline.at(-1)?.seconds.toFixed(1)}s → ${OUT}`)
