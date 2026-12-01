import { chromium } from 'playwright'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * The competition film. Real GPU (headed), real UI, no mock screens.
 * Beats are stamped so the narration and the subtitles can be laid on the same clock afterwards.
 *
 *   node scripts/final-film-v2.mjs
 */
const BASE = (process.env.BASE ?? 'http://127.0.0.1:4660').replace(/\/$/, '')
const OUT = resolve(process.env.OUT ?? 'docs/v8.2/final-film')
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
const timeline = []
const started = Date.now()
const stamp = (label) => timeline.push({ seconds: (Date.now() - started) / 1000, label })
const beat = async (label) => { stamp(label); console.log(((Date.now() - started) / 1000).toFixed(1), label) }

await page.addInitScript(() => {
  localStorage.setItem('li-language', 'en')
  localStorage.setItem('li-guide', '0')
  // Day 1 and day 2 are closed, so the room is not wearing a checklist in the film.
  localStorage.setItem('li-guide-v2', JSON.stringify({ done: {}, closed: { 1: true, 2: true } }))
})
await page.goto(BASE, { waitUntil: 'domcontentloaded' })

// --- A cursor you can actually see: Playwright's pointer is not captured by the video encoder.
// Re-installed after every real navigation, because a reload throws the overlays away with the DOM.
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
      color:#f7ecd8;text-align:center;font-family:Georgia,'Times New Roman',serif;opacity:0;pointer-events:none;transition:opacity 1.1s ease}
    #film-title.on{opacity:1}
    #film-title .in{padding:0 40px}
    #film-title .kicker{font:600 12px/1 ui-sans-serif,system-ui;letter-spacing:.34em;text-transform:uppercase;color:#c8a878;margin:0 0 26px}
    #film-title h1{font-size:52px;line-height:1.18;margin:0 0 20px;font-weight:600;white-space:nowrap}
    #film-title p{font:16px/1.6 ui-sans-serif,system-ui;color:#b9ab97;margin:0}
    #film-card{position:fixed;z-index:2147483646;inset:0;display:none;place-items:center;background:radial-gradient(60% 50% at 50% 30%,#191426,#080a13 70%);
      color:#fff4df;text-align:center;font-family:Georgia,serif}
    #film-card.on{display:grid}
    #film-card .in{max-width:900px;padding:0 40px}
    #film-card h1{font-size:62px;margin:0 0 18px;font-weight:600;letter-spacing:.01em}
    #film-card .line{font:20px/1.6 ui-sans-serif,system-ui;color:#d9c9ae;margin:0 0 34px}
    #film-card .quote{font:italic 24px/1.5 Georgia,serif;color:#f3e2c6;margin:0 auto;max-width:720px}
    #film-card .sig{margin-top:34px;font:600 11px/1 ui-sans-serif,system-ui;letter-spacing:.3em;text-transform:uppercase;color:#a08d74}
  `
  document.head.appendChild(style)
  const c = document.createElement('div')
  c.id = 'film-cursor'
  document.body.appendChild(c)
  const title = document.createElement('div')
  title.id = 'film-title'
  title.innerHTML = '<div class="in"><p class="kicker">Little Internet · Kiro Hackathon 2026</p><h1>The internet used to be a place<br/>we called home.</h1><p>A personal web you can walk into, keep, and hand to a friend.</p></div>'
  document.body.appendChild(title)
  const card = document.createElement('div')
  card.id = 'film-card'
  card.innerHTML = '<div class="in"><h1>Little Internet</h1><p class="line">A quiet corner of the open web — a home, a journal, and a homepage that belong to you.</p><p class="quote">“The internet used to be a place we called home.<br/>Let’s make it ours again.”</p><p class="sig">Built spec-first with Kiro</p></div>'
  document.body.appendChild(card)
}
const installOverlay = () => page.evaluate(OVERLAY)
await installOverlay()

async function cursor(x, y) {
  await page.mouse.move(x, y)
  await page.evaluate(([px, py]) => {
    const c = document.querySelector('#film-cursor')
    if (!c) return
    c.classList.add('on')
    c.style.left = px + 'px'
    c.style.top = py + 'px'
  }, [x, y])
}
async function glide(x, y, steps = 26) {
  const from = await page.evaluate(() => {
    const c = document.querySelector('#film-cursor')
    return c ? [parseFloat(c.style.left) || 640, parseFloat(c.style.top) || 360] : [640, 360]
  })
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const e = t * t * (3 - 2 * t)
    await cursor(from[0] + (x - from[0]) * e, from[1] + (y - from[1]) * e)
    await wait(16)
  }
}
async function tap(x, y) {
  await glide(x, y, 18)
  await page.evaluate(() => document.querySelector('#film-cursor')?.classList.add('tap'))
  await page.mouse.down(); await page.mouse.up()
  await wait(120)
  await page.evaluate(() => document.querySelector('#film-cursor')?.classList.remove('tap'))
}
async function clickText(pattern, { exact = false, nth = 0 } = {}) {
  const el = page.getByText(pattern, { exact }).nth(nth)
  await el.waitFor({ timeout: 30_000 })
  const b = await el.boundingBox()
  if (b) await tap(b.x + b.width / 2, b.y + b.height / 2)
  else await el.click({ force: true })
}
async function clickRole(role, name, { exact = false, nth = 0 } = {}) {
  const el = page.getByRole(role, { name, exact }).nth(nth)
  await el.waitFor({ timeout: 30_000 })
  const b = await el.boundingBox()
  if (b) await tap(b.x + b.width / 2, b.y + b.height / 2)
  else await el.click({ force: true })
}
async function dismiss() {
  await page.keyboard.press('Escape').catch(() => {})
  await wait(350)
  const back = page.locator('.sheet-backdrop')
  if (await back.count()) {
    const b = await back.first().boundingBox()
    if (b) await page.mouse.click(b.x + 18, b.y + b.height - 18)
    await wait(450)
  }
}
const overlay = (id, on) => page.evaluate(([i, o]) => document.querySelector(i)?.classList.toggle('on', o), [id, on])

// ─── 00:00 title ──────────────────────────────────────────────────────────────
await wait(1600)
await overlay('#film-title', true)
await beat('title in')
await wait(9000)
await overlay('#film-title', false)
await beat('title out')
await wait(1200)

// ─── 00:12 the doorstep ───────────────────────────────────────────────────────
await page.locator('.arrival-plate input').waitFor({ timeout: 40_000 })
await beat('doorstep')
await wait(2600)
await cursor(640, 420)
const nameBox = await page.locator('.arrival-plate input').boundingBox()
if (nameBox) await tap(nameBox.x + nameBox.width / 2, nameBox.y + nameBox.height / 2)
await page.locator('.arrival-plate input').fill('Rowan')
await wait(900)
const door = await page.locator('.arrival-door').boundingBox()
if (door) await tap(door.x + door.width / 2, door.y + door.height / 2)
await beat('door')
await page.locator('.home').waitFor({ timeout: 90_000 })
await beat('home')
// Boo's first-run tour is hidden for the film (`.boo-tour` in the overlay), the same way the quest card
// is: the audience is not the first-time user it was written for, and it would sit under the subtitles.
await wait(6200)

// ─── the room ─────────────────────────────────────────────────────────────────
// A slow look around: drag the view a little to the left, then back.
await glide(760, 400, 20)
await page.mouse.down()
for (let i = 0; i < 22; i++) { await cursor(760 - i * 7, 400); await wait(18) }
await page.mouse.up()
await wait(1400)
await page.mouse.down()
for (let i = 0; i < 22; i++) { await cursor(606 + i * 7, 400); await wait(18) }
await page.mouse.up()
await beat('look around')
await wait(1800)

// ─── Star Hill ────────────────────────────────────────────────────────────────
await page.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'map' } })))
await page.getByRole('button', { name: /Star hill/i }).first().waitFor({ timeout: 30_000 })
const hillBtn = await page.getByRole('button', { name: /Star hill/i }).first().boundingBox()
if (hillBtn) await tap(hillBtn.x + hillBtn.width / 2, hillBtn.y + hillBtn.height / 2)
await page.locator('.place').waitFor({ timeout: 30_000 })
await beat('star hill')
await wait(8200)

const sky = page.locator('.hill-sky canvas').first()
await sky.waitFor({ timeout: 30_000 })
const box = await sky.boundingBox()
if (!box) throw new Error('Star Hill canvas has no bounds')
const cx = box.x + box.width * 0.54
const cy = box.y + box.height * 0.40
// A small constellation: five points, drawn slowly, then a loop back to the first.
const pts = [0, 2, 4, 1, 3, 0].map((i) => [cx + 150 * Math.sin((i * Math.PI * 2) / 5), cy - 120 * Math.cos((i * Math.PI * 2) / 5)])
await cursor(...pts[0])
await page.mouse.down()
for (const p of pts.slice(1)) {
  const from = await page.evaluate(() => [parseFloat(document.querySelector('#film-cursor').style.left), parseFloat(document.querySelector('#film-cursor').style.top)])
  for (let i = 1; i <= 22; i++) {
    const t = i / 22
    await cursor(from[0] + (p[0] - from[0]) * t, from[1] + (p[1] - from[1]) * t)
    await wait(15)
  }
}
await page.mouse.up()
await beat('drawn')
await wait(700)
// A firework behind it, so the sky answers.
await glide(cx + 250, cy - 90, 20)
await page.mouse.dblclick(cx + 250, cy - 90)
await wait(1400)
await beat('firework')
await wait(1100)

// Keep the drawing and give it a name.
const nameField = page.getByRole('textbox', { name: 'Artwork name' })
if (await nameField.count()) {
  const nb = await nameField.first().boundingBox()
  if (nb) await tap(nb.x + nb.width / 2, nb.y + nb.height / 2)
  await nameField.first().fill('A star for the way home')
}
await wait(800)
await clickRole('button', /Keep this starlight/i)
await beat('kept')
await page.getByTestId('gesture-saved').waitFor({ timeout: 20_000 }).catch(() => {})
await wait(2200)
await clickRole('button', 'Hang at home', { exact: true })
await page.getByRole('button', { name: 'Hanging at home', exact: true }).waitFor({ timeout: 20_000 }).catch(() => {})
await beat('hung')
await wait(4800)

// ─── back in the room: the print is on the wall ────────────────────────────────
await page.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'home' } })))
await page.locator('.home').waitFor({ timeout: 40_000 })
await beat('home again')
await wait(2600)
await page.reload({ waitUntil: 'domcontentloaded' })
await page.locator('.home').waitFor({ timeout: 60_000 })
await installOverlay()
await beat('reloaded')
await wait(4200)

// ─── journal: make that one entry public, on purpose ──────────────────────────
await page.locator('.dock-four').getByRole('button', { name: /^Bag/ }).click()
await wait(500)
await clickRole('menuitem', /^Journal/)
const entryRow = page.locator('li').filter({ has: page.locator('.entry-main', { hasText: 'A star for the way home' }) }).first()
await entryRow.waitFor({ timeout: 20_000 })
await beat('journal')
await wait(4200)
const eb = await entryRow.locator('.entry-main').first().boundingBox()
if (eb) await glide(eb.x + eb.width * 0.45, eb.y + Math.min(26, eb.height / 2), 24)
await wait(1600)
const lock = entryRow.locator('.entry-door').first()
const lb = await lock.boundingBox()
if (lb) await tap(lb.x + lb.width / 2, lb.y + lb.height / 2)
await wait(1200)
await beat('public')
await wait(1600)
await dismiss()
await dismiss()
await wait(900)

// ─── the CRT, and the site it shows ───────────────────────────────────────────
await dismiss()
await page.locator('.dock-four').getByRole('button', { name: /^World/ }).click()
await wait(600)
await clickRole('menuitem', /^My website/i)
await wait(2600)
await beat('website')
await wait(2400)
await clickRole('button', /Visit my website/i)
await wait(3000)
await beat('site preview')
await wait(6600)
// The same homepage, composed for a phone.
await clickRole('button', 'Done', { exact: true })
await wait(900)
await dismiss()
await wait(700)
await page.locator('.dock-four').getByRole('button', { name: /^Decorate/ }).click()
await wait(500)
await clickRole('menuitem', /^Website atelier/)
await page.getByRole('dialog', { name: /Web Atelier/i }).waitFor({ timeout: 25_000 })
await wait(2000)
await beat('atelier')
await clickRole('button', /Phone/i)
await wait(3200)
await beat('phone')
await wait(2600)
await clickRole('button', /Desktop/i)
await wait(1600)
// Publish: the real publishing service mints the address.
await clickRole('button', /^Publish$/)
await wait(1500)
const publishNow = page.getByRole('button', { name: /Publish now/i }).first()
if (await publishNow.count()) {
  const pb = await publishNow.boundingBox()
  if (pb) await tap(pb.x + pb.width / 2, pb.y + pb.height / 2)
}
await page.getByText(/Published/i).first().waitFor({ timeout: 30_000 }).catch(() => {})
await wait(2600)
const slug = await page.evaluate(() => (document.body.innerText.match(/@[a-z0-9][a-z0-9-]{4,}/i) ?? [''])[0])
console.log('slug', slug)
await beat('published')
await wait(2600)
await dismiss()
await wait(900)

// The visitor address: the same star, seen by someone who is not you.
if (slug) await page.goto(`${BASE}/${slug}/`, { waitUntil: 'domcontentloaded' })
await beat('public url')
await wait(5200)
// A visitor who does not ring the bell can read the page instead.
await clickRole('button', /Skip to website/i)
await wait(3600)
await beat('visitor site')
await wait(5200)
await page.evaluate(() => window.scrollTo({ top: 380, behavior: 'smooth' }))
await wait(3000)
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
await wait(1600)

// ─── Kiro: the spec trail the product was built from ─────────────────────────
await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
await page.locator('.home').waitFor({ timeout: 40_000 })
await installOverlay()
await beat('end home')
await wait(12000)
await page.evaluate(() => {
  const c = document.querySelector('#film-cursor'); c && c.classList.remove('on')
})
await overlay('#film-card', true)
await beat('end card')
await wait(9500)
await overlay('#film-card', false)
await wait(400)
await beat('cut')

const video = page.video()
await context.close()
if (video) await video.saveAs(resolve(OUT, 'little-internet-film-v2.webm'))
await browser.close()
writeFileSync(resolve(OUT, 'timeline.json'), JSON.stringify(timeline, null, 2))
writeFileSync(resolve(OUT, 'timeline.md'), timeline.map((r) => `- ${r.seconds.toFixed(1)}s — ${r.label}`).join('\n') + '\n')
console.log(`Recorded ${timeline.at(-1)?.seconds.toFixed(1)}s → ${OUT}`)
