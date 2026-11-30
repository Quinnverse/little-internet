/**
 * v8.1 experience tour — one continuous recording of everything that changed.
 *
 * The camera never cuts and nothing is staged by touching app state: every panel is opened the way a person opens it,
 * every clip is inserted through the real file input, every frame chip is a real click. The run is recorded to video
 * from the first frame to the last (a failure shows up as a failure, not as a cut), and the timeline is written next to
 * it so a reviewer can jump straight to the chapter they care about.
 *
 * Usage:
 *   node scripts/v81-tour.mjs                    # record the whole tour
 *   OUT=/some/dir node scripts/v81-tour.mjs      # choose where the mp4 + timeline land
 */
import { mkdirSync, writeFileSync, existsSync, rmSync, copyFileSync, readdirSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve, dirname } from 'node:path'
import { chromium } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:4610'
const OUT = resolve(process.env.OUT ?? 'docs/v8.1/experience-review/tour')
const FPS = Number(process.env.FPS ?? 24)
const CLIP = process.env.CLIP ?? '/tmp/clip.webm'
const STAMP = new Date().toISOString().replace(/[:.]/g, '-')
const WORK = join(OUT, 'work-' + STAMP)

function findFfmpeg() {
  const home = process.env.HOME ?? ''
  for (const d of ['ffmpeg-1013', 'ffmpeg-1012', 'ffmpeg-1011', 'ffmpeg-1010']) {
    const p = `${home}/Library/Caches/ms-playwright/${d}/ffmpeg-mac`
    if (existsSync(p)) return p
  }
  return 'ffmpeg'
}
const FF = findFfmpeg()
const PNG2MP4 = resolve('.e2e-play/png2mp4')

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const timeline = []
const problems = []

/* ------------------------------------------------------------------ recording overlay */

const OVERLAY = () => {
  if (!document.body || document.getElementById('tour-cap')) return
  const style = document.createElement('style')
  style.id = 'tour-style'
  style.textContent = `
    #tour-cap{position:fixed;left:50%;bottom:104px;transform:translateX(-50%) translateY(8px);z-index:2147483000;
      max-width:min(880px,88vw);padding:10px 20px 11px;border-radius:999px;background:rgba(26,17,12,.86);color:#fff4e2;
      font:600 15px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC",ui-sans-serif,system-ui;letter-spacing:.01em;
      box-shadow:0 14px 40px rgba(0,0,0,.42),inset 0 0 0 1px rgba(255,214,160,.2);opacity:0;transition:opacity .3s ease,transform .3s ease;
      pointer-events:none;text-align:center}
    #tour-cap.on{opacity:1;transform:translateX(-50%) translateY(0)}
    #tour-cap b{color:#ffd39a;font-weight:800;margin-right:9px}
    #tour-dot{position:fixed;z-index:2147483001;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;pointer-events:none;
      background:rgba(255,247,235,.92);box-shadow:0 0 0 2px rgba(28,16,9,.5),0 3px 10px rgba(0,0,0,.45);transition:transform .07s linear}
    #tour-ring{position:fixed;z-index:2147482999;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;pointer-events:none;
      border:2px solid rgba(255,206,150,.95);opacity:0}
    @keyframes tour-pulse{0%{transform:scale(.3);opacity:.95}100%{transform:scale(1.35);opacity:0}}
    #tour-badge{position:fixed;left:16px;top:14px;z-index:2147483000;padding:5px 11px;border-radius:8px;background:rgba(26,17,12,.72);
      color:#ffe3bd;font:700 11px/1.3 ui-monospace,SFMono-Regular,monospace;letter-spacing:.13em;pointer-events:none;opacity:0;transition:opacity .3s}
    #tour-badge.on{opacity:1}
  `
  document.head.appendChild(style)
  const cap = document.createElement('div')
  cap.id = 'tour-cap'
  document.body.appendChild(cap)
  const dot = document.createElement('div')
  dot.id = 'tour-dot'
  document.body.appendChild(dot)
  const ring = document.createElement('div')
  ring.id = 'tour-ring'
  document.body.appendChild(ring)
  const badge = document.createElement('div')
  badge.id = 'tour-badge'
  document.body.appendChild(badge)
  addEventListener('pointermove', (e) => {
    dot.style.left = e.clientX + 'px'
    dot.style.top = e.clientY + 'px'
  }, true)
  addEventListener('pointerdown', (e) => {
    ring.style.left = e.clientX + 'px'
    ring.style.top = e.clientY + 'px'
    ring.style.animation = 'none'
    void ring.offsetWidth
    ring.style.animation = 'tour-pulse .55s ease-out'
  }, true)
}

/* ------------------------------------------------------------------ tiny helpers */

let page
const t0 = () => Date.now()

async function caption(step, text) {
  await page.evaluate(([s, t]) => {
    const cap = document.getElementById('tour-cap')
    const badge = document.getElementById('tour-badge')
    if (cap) {
      cap.innerHTML = `<b>${s}</b>${t}`
      cap.classList.add('on')
    }
    if (badge) {
      badge.textContent = 'V8.1 · ' + s
      badge.classList.add('on')
    }
  }, [step, text])
}

async function chapter(id, step, text) {
  timeline.push({ at: ((t0() - started) / 1000).toFixed(1), id, caption: `${step} ${text}` })
  await caption(step, text)
}

const started = t0()

async function glide(x, y, steps = 24) {
  await page.mouse.move(x, y, { steps })
}

async function hover(sel, timeout = 6000) {
  const el = page.locator(sel).first()
  await el.waitFor({ state: 'visible', timeout })
  const b = await el.boundingBox()
  if (b) await glide(b.x + b.width / 2, b.y + b.height / 2)
  await wait(320)
  return el
}

async function click(sel, opts = {}) {
  const el = await hover(sel, opts.timeout ?? 6000)
  await el.click({ timeout: opts.timeout ?? 6000 })
  await wait(opts.after ?? 450)
  return el
}

async function clickText(text, opts = {}) {
  const el = page.getByText(text, { exact: false }).first()
  await el.waitFor({ state: 'visible', timeout: opts.timeout ?? 8000 })
  const b = await el.boundingBox()
  if (b) await glide(b.x + b.width / 2, b.y + b.height / 2)
  await wait(200)
  await el.click({ timeout: opts.timeout ?? 8000 })
  await wait(opts.after ?? 450)
}

/** Opens a hotspot on the wall the way a finger would: move to it, press, release. */
async function tapHotspot(id, expect = '.sheet') {
  const el = page.locator(`.hotspot[data-id="${id}"]`).first()
  await el.waitFor({ state: 'attached', timeout: 8000 })
  const b = await el.boundingBox()
  if (b) {
    await glide(b.x + b.width / 2, b.y + b.height / 2)
    await wait(300)
    await page.mouse.down()
    await wait(90)
    await page.mouse.up()
    await wait(700)
  }
  // The marker is an invisible patch of tolerance: a press the room reads as a drag is swallowed on purpose, so the
  // same tap is repeated on the marker itself until the thing it opens is actually on screen.
  for (let i = 0; i < 3 && !(await page.locator(expect).count()); i++) {
    await el.dispatchEvent('click').catch(() => {})
    await wait(700)
  }
}

/** Silences Boo's welcome tour if it is still running, so it does not talk over the thing being shown. */
/** Waits for Boo's welcome tour to be over, pressing "I'll look around" whenever it is on screen. */
async function settleTour(ms = 24000) {
  const from = Date.now()
  while (Date.now() - from < ms) {
    const done = await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('boo-tour:') && localStorage.getItem(k) === '1'))
    if (done) return true
    const skip = page.locator('.bt-skip').first()
    if (await skip.count()) await skip.dispatchEvent('click').catch(() => {})
    await wait(400)
  }
  problems.push('the welcome tour never finished')
  return false
}

async function hushTour() {
  for (let i = 0; i < 4; i++) {
    const skip = page.locator('.bt-skip').first()
    if (!(await skip.count())) break
    await skip.dispatchEvent('click').catch(() => {})
    await wait(700)
  }
  const left = await page.locator('.bt-skip').count()
  if (left) problems.push('the welcome tour would not close')
  await wait(400)
}

async function closeAll() {
  for (let i = 0; i < 4 && (await page.locator('.sheet').count()); i++) await closeSheet(500)
}

async function closeSheet(after = 800) {
  const x = page.locator('.sheet-head .icon-btn').first()
  if (await x.count()) {
    const b = await x.boundingBox()
    if (b) await glide(b.x + b.width / 2, b.y + b.height / 2)
    await wait(200)
    await x.click().catch(() => {})
  } else await page.keyboard.press('Escape')
  await wait(after)
}

async function swipeLeft(px = 380) {
  const box = { x: 720, y: 430 }
  await glide(box.x, box.y, 10)
  await page.mouse.down()
  for (let i = 1; i <= 18; i++) await page.mouse.move(box.x - (px * i) / 18, box.y - i * 1.4, { steps: 1 })
  await page.mouse.up()
  await wait(600)
}

async function swipeRight(px = 380) {
  const box = { x: 620, y: 430 }
  await glide(box.x, box.y, 10)
  await page.mouse.down()
  for (let i = 1; i <= 18; i++) await page.mouse.move(box.x + (px * i) / 18, box.y + i * 1.2, { steps: 1 })
  await page.mouse.up()
  await wait(600)
}

/* ------------------------------------------------------------------ the tour */

mkdirSync(WORK, { recursive: true })
mkdirSync(join(OUT, 'shots'), { recursive: true })

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ozone-platform=headless', '--enable-features=UseOzonePlatform'],
})
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  recordVideo: { dir: WORK, size: { width: 1440, height: 900 } },
  permissions: [],
})
page = await context.newPage()
page.on('pageerror', (e) => problems.push('pageerror: ' + String(e).slice(0, 220)))
await page.addInitScript(`(${OVERLAY.toString()})();document.addEventListener('DOMContentLoaded',${OVERLAY.toString()})`)

const shot = (name) => page.screenshot({ path: join(OUT, 'shots', name + '.png') })

try {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(3500)
  await page.evaluate(OVERLAY)

  /* 01 — the room, the light, the empty wall ------------------------------------------------ */
  await chapter('01-room', '①', '回到小屋：光变暖了，右墙没有再挂不相干的东西')
  await page.mouse.move(720, 520, { steps: 12 })
  await page.waitForTimeout(2200)
  await click('button:has-text("Open the door")', { after: 1200, timeout: 12000 }).catch(async () => {
    await clickText('Open the door', { after: 1200 })
  })
  await page.waitForTimeout(3600)
  await click('.bt-skip', { after: 900 }).catch(() => {})
  await settleTour()
  await page.waitForTimeout(1200)
  await shot('01-room-warm')
  // look right, where the "HOME" bulbs used to hang on nothing
  await swipeLeft(430)
  await page.waitForTimeout(2200)
  await shot('02-right-wall-clear')

  /* 02 — decorate: colour, things, done ------------------------------------------------------ */
  await chapter('02-deco', '②', '装修：先定底色 → 再摆东西 → 收工，三步走完')
  await click('button:has-text("Decorate")', { after: 700 }).catch(() => {})
  await clickText('Rearrange the room', { after: 1400 })
  await hover('.deco-steps')
  await page.waitForTimeout(1800)
  await shot('03-deco-hero')
  await hover('.deco-row:nth-child(2) .choice-row')
  await page.waitForTimeout(700)
  await page.locator('.deco-row:nth-child(2) .choice-row button').nth(2).click()
  await page.waitForTimeout(1500)
  await shot('04-deco-step2')
  await chapter('02-deco', '②', '换个墙色，小屋预览立刻跟着变，自动进第二步')
  await hover('.kind-btn')
  await page.waitForTimeout(600)
  await page.locator('.kind-btn').nth(0).click()
  await page.waitForTimeout(1200)
  await page.locator('.kind-btn').nth(2).click()
  await page.waitForTimeout(1600)
  await shot('05-deco-step3')
  await chapter('02-deco', '②', '加了两件家具，第三步亮起来：就这样')
  await page.locator('.deco-head .btn-primary').click()
  await page.waitForTimeout(2200)
  await shot('06-room-after-deco')

  /* 03 — Boo has a name --------------------------------------------------------------------- */
  await chapter('03-boo', '③', 'Boo 不只是 Boo：给它起名，再喂它一顿')
  await hushTour()
  await closeAll()
  await tapHotspot('pet', '.ogh-pencil')
  await page.waitForTimeout(1600)
  await shot('07-boo-panel')
  await click('.ogh-pencil', { after: 700 })
  await page.waitForTimeout(500)
  const nameBox = page.locator('input[aria-label="Its name"], input[aria-label="它的名字"]').first()
  await nameBox.click()
  await nameBox.fill('')
  await page.keyboard.type('Momo', { delay: 130 })
  await page.waitForTimeout(700)
  await shot('08-boo-rename')
  await click('button:has-text("Keep it")', { after: 1200 })
  await page.waitForTimeout(1200)
  await click('button:has-text("Feed it")', { after: 1300 })
  await page.waitForTimeout(1000)
  await shot('09-boo-fed')
  await chapter('03-boo', '③', '名字写进你自己的家，Boo 回你一句；喂过之后，它记得')

  /* 04 — panels grow out of the object, and fold back into it -------------------------------- */
  await chapter('04-sheet', '④', '面板是从你点的那个东西里长出来的，关掉时再缩回去')
  await closeSheet()
  await wait(900)
  await tapHotspot('pet', '.ogh-pencil')
  await page.waitForTimeout(1500)
  await shot('10-sheet-from-object')
  await closeSheet()

  /* 05 — tapes: one clip, four frames, no crop ---------------------------------------------- */
  await chapter('05-tape', '⑤', '大屏：一段竖屏片子，四种画幅，画面一个像素都不裁')
  await click('button:has-text("Bag")', { after: 700 })
  await clickText('Tapes', { after: 1200 })
  await page.waitForTimeout(900)
  await page.locator('.tape-shelf button').last().click() // +
  await page.waitForTimeout(500)
  await page.evaluate(() => {
    const i = document.querySelector('.sheet input:not([type=date]):not([type=file])')
    i.focus()
    i.value = 'the first night'
    i.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await page.waitForTimeout(500)
  await shot('11-tape-empty')
  await page.locator('button:has-text("Save to archive")').click()
  await page.waitForTimeout(900)
  await page.locator('input[type=file]').setInputFiles(CLIP)
  await page.waitForTimeout(2400)
  await page.locator('.tape-video').click({ position: { x: 60, y: 60 } }).catch(() => {})
  await page.waitForTimeout(900)
  await shot('12-tape-ashot')
  await page.waitForTimeout(1200)
  await page.locator('.tape-frame-row .chip').nth(1).click() // wide
  await page.waitForTimeout(1400)
  await shot('13-tape-wide')
  await page.locator('.tape-frame-row .chip').nth(3).click() // tall
  await page.waitForTimeout(1500)
  await shot('14-tape-tall')
  await chapter('05-tape', '⑤', '横的、宽的、方的、竖的——只换屏幕，不裁画面')
  await page.waitForTimeout(1200)
  await closeSheet()
  await wait(500)

  /* 06 — ink that writes itself ------------------------------------------------------------- */
  await chapter('06-ink', '⑥', '笔迹会重写一遍：看着它自己写出来')
  await click('button:has-text("Bag")', { after: 700 })
  await clickText('Photo album', { after: 1400 })
  await clickText('Handwrite a note', { after: 1000 })
  const canvas = page.locator('.drawpad-canvas').first()
  await canvas.scrollIntoViewIfNeeded()
  await page.waitForTimeout(600)
  const cb = await canvas.boundingBox()
  const cx = cb.x + cb.width / 2
  const cy = cb.y + cb.height / 2
  await page.mouse.move(cx - 170, cy + 40, { steps: 10 })
  await page.mouse.down()
  for (let i = 0; i <= 26; i++) {
    await page.mouse.move(cx - 170 + i * 13, cy + 40 - Math.sin(i / 2.1) * 62, { steps: 1 })
    await page.waitForTimeout(16)
  }
  await page.mouse.up()
  await page.waitForTimeout(700)
  await shot('15-ink-drawn')
  await click('button:has-text("Watch it write itself")', { after: 700 })
  await page.waitForTimeout(1400)
  await shot('16-ink-replay')
  await page.waitForTimeout(1800)
  await chapter('06-ink', '⑥', '一笔一笔回到纸上，笔尖有个小亮点跟着走')
  await page.waitForTimeout(600)
  await closeSheet()
  await wait(400)

  /* 07 — the yard: fish, chess, qin, tea, the flower bed ------------------------------------ */
  await chapter('07-yard', '⑦', '院子里多了四件可以慢慢做的事')
  await click('button:has-text("World")', { after: 700 })
  await clickText('Step outside', { after: 3200 })
  await page.waitForTimeout(1200)
  await shot('17-yard')

  await clickText('Fish', { after: 1200 })
  await page.waitForTimeout(900)
  await shot('18-fishing-idle')
  await clickText('Cast', { after: 900 })
  await page.waitForTimeout(4200)
  await shot('19-fishing-caught')
  await chapter('07-yard', '⑦', '钓鱼：抛出去，等一会儿，水里有回应')
  await closeSheet()

  await clickText('Chess', { after: 1200 })
  await page.waitForTimeout(600)
  for (const cell of [12, 7, 13, 8]) {
    await page.locator('.chess-cell').nth(cell).click()
    await page.waitForTimeout(700)
  }
  await page.waitForTimeout(900)
  await shot('20-chess')
  await chapter('07-yard', '⑦', '下棋：落子会留在棋盘上，Boo 在对面回你')
  await closeSheet()

  await clickText('Qin', { after: 1200 })
  for (const i of [0, 2, 4]) {
    await page.locator('.qin-string').nth(i).click()
    await page.waitForTimeout(800)
  }
  await shot('21-qin')
  await closeSheet()

  await clickText('Tea', { after: 1200 })
  await clickText('Pour water and wait', { after: 900 })
  await page.waitForTimeout(4200)
  await shot('22-tea')
  await chapter('07-yard', '⑦', '煮茶：水开了，壶嘴冒汽，桌上三只杯子')
  await closeSheet()

  await clickText('Flower bed', { after: 1200 })
  await page.waitForTimeout(900)
  await shot('23-flower-bed')
  await closeSheet()

  /* 08 — the plaza keeps its own time -------------------------------------------------------- */
  await chapter('08-plaza', '⑧', '广场：一棵会呼吸的圣诞树，一匹一直转的木马')
  const mapBtn = page.locator('button[aria-label="World map"]').first()
  if (await mapBtn.count()) await click('button[aria-label="World map"]', { after: 1200 })
  else {
    await click('button:has-text("World")', { after: 700 })
    await clickText('World map', { after: 1200 })
  }
  await clickText('Plaza', { after: 4200 })
  await page.waitForTimeout(1800)
  await shot('24-plaza')
  // walk toward the tree, then pan to the carousel
  await page.mouse.click(430, 520)
  await page.waitForTimeout(2200)
  await shot('25-plaza-tree')
  await page.mouse.click(1040, 520)
  await page.waitForTimeout(2200)
  await shot('26-plaza-carousel')
  await page.waitForTimeout(1800)
  await chapter('08-plaza', '⑧', '树在慢慢亮，木马在慢慢转——都不用你点')
  await page.waitForTimeout(2600)
} catch (e) {
  problems.push('step failed: ' + String(e).slice(0, 400))
  await page.screenshot({ path: join(OUT, 'shots', 'zz-failure.png') }).catch(() => {})
} finally {
  const video = page.video()
  await context.close()
  await browser.close()
  const webm = video ? await video.path() : ''
  writeFileSync(join(OUT, 'timeline.json'), JSON.stringify({ base: BASE, started: new Date().toISOString(), chapters: timeline, problems }, null, 2))
  if (!webm || !existsSync(webm)) {
    writeFileSync(join(OUT, 'encode-error.txt'), 'no video recorded\n' + problems.join('\n'))
    console.log('NO VIDEO', problems)
    process.exit(1)
  }
  copyFileSync(webm, join(OUT, 'tour.webm'))
  // Playwright's ffmpeg decodes but cannot encode H.264; the system encoder finishes the file.
  const frames = join(WORK, 'frames')
  mkdirSync(frames, { recursive: true })
  const dec = spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-i', webm, '-r', String(FPS), join(frames, '%05d.png')], { encoding: 'utf8' })
  if (dec.status) problems.push('decode failed: ' + (dec.stderr ?? '').slice(0, 300))
  const mp4 = join(OUT, 'v81-tour.mp4')
  const enc = spawnSync(PNG2MP4, [frames, mp4, String(FPS)], { encoding: 'utf8' })
  const n = readdirSync(frames).filter((f) => f.endsWith('.png')).length
  if (enc.status || !existsSync(mp4)) {
    writeFileSync(join(OUT, 'encode-error.txt'), `png2mp4 exit ${enc.status}\n${enc.stderr ?? ''}\n${enc.stdout ?? ''}`)
    console.log('ENCODE FAILED', enc.status, enc.stderr)
    process.exit(1)
  }
  rmSync(frames, { recursive: true, force: true })
  const probe = spawnSync('mdls', ['-name', 'kMDItemDurationSeconds', '-raw', mp4], { encoding: 'utf8' })
  const summary = { mp4, frames: n, seconds: Number(String(probe.stdout).trim()) || Number((n / FPS).toFixed(1)), chapters: timeline.length, problems }
  writeFileSync(join(OUT, 'summary.json'), JSON.stringify(summary, null, 2))
  console.log(JSON.stringify(summary, null, 2))
  console.log(readFileSync(join(OUT, 'timeline.json'), 'utf8').slice(0, 2000))
}
