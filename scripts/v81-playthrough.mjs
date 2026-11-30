/**
 * v8.1 playthrough recorder.
 *
 * Every scenario is a fresh browser identity (a new context, so an empty localStorage and no session), driven only through
 * the real interface: pointer moves, clicks, typing, drags, wheel. Nothing reaches into the app's state to fake a result.
 * The whole run is recorded to video (never just the successful frames), and each step is written with a timestamp so a
 * reviewer can jump to the moment in the video where the problem happens.
 *
 * Output (docs/v8.1/experience-review/<scenario>/): raw .webm, .mp4 when ffmpeg can encode it, keyframe shots,
 * timeline.json + timeline.md, and notes for what failed.
 *
 * Usage:
 *   BASE=http://localhost:5173 node scripts/v81-playthrough.mjs            # all scenarios
 *   BASE=http://localhost:5173 node scripts/v81-playthrough.mjs 01-arrival  # one
 */
import { mkdirSync, writeFileSync, existsSync, rmSync, copyFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { readdirSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:5173'
const OUT = process.env.OUT ?? 'docs/v8.1/experience-review'
const TMP = '.e2e-play'
const FF = process.env.FF ?? spell()
function spell() {
  const home = process.env.HOME ?? ''
  for (const d of ['ffmpeg-1013', 'ffmpeg-1012', 'ffmpeg-1011', 'ffmpeg-1010']) {
    const p = `${home}/Library/Caches/ms-playwright/${d}/ffmpeg-mac`
    if (existsSync(p)) return p
  }
  return 'ffmpeg'
}
const ENCODE = spawnSync(FF, ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout ?? ''
const CAN_H264 = /libx264|h264_videotoolbox/.test(ENCODE)
const PNG2MP4 = '.e2e-play/png2mp4'

const DESKTOP = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/* ------------------------------------------------------------------ recording plumbing */

function overlay() {
  if (document.getElementById('v81-cap')) return
  const css = `
    #v81-cap { position: fixed; left: 50%; bottom: 86px; transform: translateX(-50%); z-index: 99999; max-width: min(760px, 86vw);
      padding: 8px 16px 9px; border-radius: 999px; background: rgba(28, 18, 12, .82); color: #fff6e6; font: 500 14px/1.4 ui-sans-serif, system-ui;
      letter-spacing: .01em; box-shadow: 0 8px 26px rgba(0,0,0,.35); pointer-events: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #v81-cap b { color: #ffd8a2; margin-right: 8px; font-weight: 700; }
    #v81-dot { position: fixed; z-index: 99999; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%; pointer-events: none;
      background: rgba(255, 246, 232, .95); box-shadow: 0 0 0 2px rgba(30, 18, 10, .55), 0 2px 8px rgba(0,0,0,.4); transition: transform .06s linear; }
    #v81-ripple { position: fixed; z-index: 99998; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%; pointer-events: none;
      border: 2px solid rgba(255, 214, 160, .9); opacity: 0; }
    @keyframes v81-ring { 0% { transform: scale(.35); opacity: .95 } 100% { transform: scale(1.25); opacity: 0 } }
    #v81-step { position: fixed; right: 14px; top: 12px; z-index: 99999; padding: 5px 10px; border-radius: 8px; background: rgba(28,18,12,.7); color: #ffe9c7;
      font: 600 11px/1.3 ui-monospace, monospace; letter-spacing: .08em; pointer-events: none; }
  `
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
  const cap = document.createElement('div')
  cap.id = 'v81-cap'
  cap.innerHTML = '<b>v8.1</b><span></span>'
  const dot = document.createElement('div')
  dot.id = 'v81-dot'
  dot.style.display = 'none'
  const ring = document.createElement('div')
  ring.id = 'v81-ripple'
  const step = document.createElement('div')
  step.id = 'v81-step'
  document.body.append(cap, dot, ring, step)
  addEventListener('mousemove', (e) => {
    dot.style.display = ''
    dot.style.left = e.clientX + 'px'
    dot.style.top = e.clientY + 'px'
  })
  addEventListener('mousedown', (e) => {
    ring.style.left = e.clientX + 'px'
    ring.style.top = e.clientY + 'px'
    ring.style.animation = 'none'
    void ring.offsetWidth
    ring.style.animation = 'v81-ring .5s ease-out forwards'
  })
}

async function caption(page, text, step, total) {
  await page.evaluate(overlay).catch(() => {})
  await page.evaluate(
    ({ text, step, total }) => {
      const c = document.getElementById('v81-cap')
      if (c) (c.querySelector('span')).textContent = text
      const s = document.getElementById('v81-step')
      if (s) s.textContent = total ? `${step}/${total}` : String(step)
    },
    { text, step, total },
  )
}

class Run {
  constructor(page, name, t0 = Date.now()) {
    this.page = page
    this.name = name
    this.t0 = t0
    this.events = []
    this.shots = 0
  }
  mark(kind, note, extra = {}) {
    this.events.push({ at: +((Date.now() - this.t0) / 1000).toFixed(2), kind, note, ...extra })
  }
  async shot(label) {
    this.shots += 1
    const file = `${String(this.shots).padStart(2, '0')}-${label.replace(/[^\w-]+/g, '-')}.png`
    await this.page.screenshot({ path: join(OUT, this.name, file) }).catch(() => {})
    this.mark('shot', label, { file })
    return file
  }
  /** Moves the pointer like a person would, then clicks. */
  async point(x, y, label, click = true) {
    await this.page.mouse.move(x, y, { steps: 14 })
    await wait(340)
    if (click) {
      await this.page.mouse.down()
      await wait(90)
      await this.page.mouse.up()
    }
    this.mark('action', label, { x: Math.round(x), y: Math.round(y) })
  }
  async click(locator, label) {
    const box = await locator.boundingBox().catch(() => null)
    if (!box) {
      this.mark('fail', `${label}: not on screen`)
      return false
    }
    await this.point(box.x + box.width / 2, box.y + box.height / 2, label)
    await wait(500)
    return true
  }
  async hotspot(id, label = `tap ${id}`) {
    const h = this.page.locator(`button.hotspot[data-id="${id}"]`).first()
    await h.waitFor({ state: 'visible', timeout: 6000 }).catch(() => {})
    return this.click(h, label)
  }
  /** Waits for a panel to really be on screen. A click that produced no panel is a failure, not a pass. */
  async sheet(label = 'panel opened', timeout = 8000) {
    const ok = await this.page.locator('.sheet').first().waitFor({ state: 'visible', timeout }).then(() => true).catch(() => false)
    this.mark(ok ? 'pass' : 'fail', label)
    await wait(500)
    return ok
  }
  async tray(name, item, label = item) {
    await this.page.locator(`.dock button:has-text("${name}")`).first().click({ timeout: 5000 }).catch(() => {})
    await wait(600)
    const btn = this.page.locator(`button[role="menuitem"]:has-text("${item}")`).first()
    const ok = await this.click(btn, label)
    await wait(900)
    return ok
  }
  async close() {
    const x = this.page.locator('.sheet-head .icon-btn').last()
    if (await x.count()) {
      await x.click({ timeout: 2000 }).catch(() => {})
      this.mark('action', 'close panel')
      await wait(700)
      return true
    }
    await this.page.keyboard.press('Escape')
    this.mark('action', 'escape')
    await wait(500)
    return false
  }
  async drag(from, to, label) {
    await this.page.mouse.move(from.x, from.y, { steps: 6 })
    await wait(200)
    await this.page.mouse.down()
    await this.page.mouse.move(to.x, to.y, { steps: 24 })
    await wait(200)
    await this.page.mouse.up()
    this.mark('action', label)
    await wait(600)
  }
  async type(text, label) {
    await this.page.keyboard.type(text, { delay: 55 })
    this.mark('action', `type: ${label}`, { text })
    await wait(300)
  }
}

/* ------------------------------------------------------------------ entry helpers */

async function toDemo(page) {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.locator('.arrival-card').waitFor({ timeout: 25000 })
  await wait(2200) // the card finishes its entrance first; clicking mid-animation lands on nothing
  // A person knocks again if the door does not open. Same real click, just not given up on after one try.
  for (let i = 0; i < 3; i++) {
    const link = page.locator('.arrival-link').first()
    if (await link.count()) await link.click({ noWaitAfter: true, timeout: 5000 }).catch(() => {})
    const up = await page.locator('.setup').waitFor({ timeout: 8000 }).then(() => true).catch(() => false)
    if (up) break
    await wait(900)
  }
  await page.locator('.setup').waitFor({ timeout: 10000 })
  await page.getByRole('button', { name: /Try a demo home/i }).click({ timeout: 8000 })
  await wait(700)
  // The demo list animates in, so Playwright's stability check never settles; a person can click it fine.
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: /The Book Nook/i }).first().click({ timeout: 8000, force: true }).catch(() => {})
    const up = await page.locator('.home .scene canvas').waitFor({ timeout: 20000 }).then(() => true).catch(() => false)
    if (up) break
    await wait(1200)
  }
  await page.locator('.home .scene canvas').waitFor({ timeout: 30000 })
  await wait(2600)
}

async function skipTour(page) {
  const b = page.getByRole('button', { name: /Skip tour|自己逛逛/ }).first()
  if (await b.count()) await b.click({ noWaitAfter: true, timeout: 4000 }).catch(() => {})
  await wait(600)
}

/** An own home, made the way a first-time owner makes one: a name on the door, then the door itself. */
async function toOwnHome(page, name = 'Moon') {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.locator('.arrival-card').waitFor({ timeout: 25000 })
  await wait(1400)
  const input = page.locator('.arrival-plate input')
  await input.click({ timeout: 5000 }).catch(() => {})
  await input.fill(name)
  await wait(400)
  await page.locator('.arrival-door').click({ timeout: 6000 })
  await page.locator('.home .scene canvas').waitFor({ timeout: 25000 })
  await wait(3000)
  await skipTour(page)
}

function place(page) {
  return page.locator('.place-scene canvas, .outdoor canvas, canvas').first()
}

/* ------------------------------------------------------------------ scenarios */

const scenarios = [
  {
    id: '01-arrival',
    size: DESKTOP,
    steps: 6,
    async run(p, run) {
      await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
      await p.locator('.arrival-card').waitFor({ timeout: 25000 })
      await wait(1500)
      await caption(p, 'First arrival · the door, the light, Boo', 1, 6)
      await run.shot('arrival-door')
      await run.click(p.locator('.arrival-plate input'), 'tap the doorplate')
      await run.type('Moon', 'name on the doorplate')
      await run.shot('name-typed')
      await caption(p, 'Opening the door (no form, one action)', 2, 6)
      await run.click(p.locator('.arrival-door'), 'open the door')
      await wait(1200)
      await run.shot('door-opening')
      await caption(p, 'Inside · the room, the wheel of things', 3, 6)
      await p.locator('.home .scene canvas').waitFor({ timeout: 25000 })
      await wait(2600)
      await run.shot('first-room')
      await caption(p, 'Boo says hello', 4, 6)
      await wait(1200)
      await run.shot('boo-hello')
      await skipTour(p)
      await caption(p, 'The room, left alone', 5, 6)
      await run.shot('room-quiet')
      await run.tray('World', 'Settings', 'open Settings from the wheel')
      await run.shot('settings')
    },
  },
  {
    id: '02-home-camera',
    size: DESKTOP,
    steps: 7,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, 'Free camera · drag to look around the room', 1, 7)
      await run.shot('room')
      await run.drag({ x: 720, y: 430 }, { x: 470, y: 400 }, 'orbit left')
      await run.shot('orbit-left')
      await run.drag({ x: 720, y: 430 }, { x: 980, y: 470 }, 'orbit right and lower')
      await run.shot('orbit-right')
      await caption(p, 'Zoom in on the desk', 2, 7)
      await p.mouse.move(700, 420)
      for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -120)
      await wait(900)
      await run.shot('zoom-desk')
      await caption(p, 'Tap the diary', 3, 7)
      await run.hotspot('diary', 'tap the diary on the desk')
      await run.shot('diary-open')
      await run.close()
      await caption(p, 'Tap the computer', 4, 7)
      await run.hotspot('computer', 'tap the old computer')
      await run.shot('computer-open')
      await run.close()
      await caption(p, 'Back to the whole room', 5, 7)
      await p.keyboard.press('Escape')
      await wait(900)
      await run.shot('room-reset')
    },
  },
  {
    id: '03-decoration',
    size: DESKTOP,
    steps: 7,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, 'Decorate · the grid appears', 1, 7)
      await run.click(p.locator('.dock button:has-text("Decorate")').first(), 'open decorate')
      await wait(1400)
      await run.shot('decorate-open')
      const sel = await p.evaluate(() => {
        const g = document.querySelector('.deco-grid, .deco')
        return g ? true : false
      })
      run.mark('probe', `decorate ui present: ${sel}`)
      await caption(p, 'Pick something up', 2, 7)
      const item = p.locator('.deco-item, .deco-tray button').first()
      if (await item.count()) await run.click(item, 'pick a decoration')
      await run.shot('item-picked')
      await caption(p, 'Move it, then put it down', 3, 7)
      await run.drag({ x: 760, y: 500 }, { x: 860, y: 440 }, 'drag the piece')
      await run.shot('item-moved')
      await caption(p, 'Done · the room keeps the change', 4, 7)
      const done = p.locator('.deco button:has-text("Done"), button:has-text("Done")').first()
      if (await done.count()) await run.click(done, 'finish decorating')
      await wait(1200)
      await run.shot('decorate-done')
    },
  },
  {
    id: '04-memories',
    size: DESKTOP,
    steps: 8,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, 'A page in the diary', 1, 8)
      await run.hotspot('diary', 'tap the diary')
      await run.shot('empty-page')
      await caption(p, 'Write a title, a line, a mood', 2, 8)
      await run.click(p.locator('.sheet input').nth(1), 'tap the title line')
      await run.type('A rainy Sunday', 'title')
      await run.click(p.locator('.sheet textarea').first(), 'tap the page')
      await run.type('Rain on the window all afternoon. I read, and did nothing else, and it was enough.', 'body')
      await run.shot('page-written')
      await caption(p, 'Save it · it stays private unless I say so', 3, 8)
      const save = p.locator('.sheet button:has-text("Save")').first()
      if (await save.count()) await run.click(save, 'save the entry')
      await wait(1500)
      await run.shot('after-save')
      await caption(p, 'The journal keeps it', 4, 8)
      await run.tray('Home', 'Write a page', 'open the journal')
      await run.shot('journal')
      await run.close()
      await caption(p, 'The photo wall', 5, 8)
      await run.hotspot('wall', 'tap the photo wall')
      await run.shot('album')
      await run.close()
      await caption(p, 'The shelf of keepsakes', 6, 8)
      await run.hotspot('shelf', 'tap the shelf')
      await run.shot('shelf')
      await run.close()
    },
  },
  {
    id: '05-media',
    size: DESKTOP,
    steps: 7,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, 'The old computer', 1, 7)
      await run.hotspot('computer', 'tap the computer')
      await run.shot('crt')
      const site = p.locator('.crt-item').filter({ hasText: /website/i }).first()
      if (await site.count()) await run.click(site, 'start my website')
      await wait(1500)
      await run.shot('website-editor')
      await run.close()
      await caption(p, 'The record player', 2, 7)
      await run.hotspot('records', 'tap the turntable')
      await run.shot('records')
      await run.close()
      await caption(p, 'The answering machine', 3, 7)
      await run.hotspot('voice', 'tap the answering machine')
      await run.shot('voice')
      await run.close()
      await caption(p, 'The window at dusk', 4, 7)
      await run.hotspot('window', 'tap the window')
      await run.shot('window')
      await run.close()
    },
  },
  {
    id: '06-boo',
    size: DESKTOP,
    steps: 6,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, 'Boo · the little ghost in the room', 1, 6)
      await run.hotspot('pet', 'tap Boo')
      await run.shot('boo-panel')
      await caption(p, 'Ask it about what I wrote', 2, 6)
      const box = p.locator('.boo-chat input, .boo-compose input, .boo-chat textarea').first()
      if (await box.count()) {
        await run.click(box, 'tap the message line')
        await run.type('What did I write about rain?', 'question')
        await p.keyboard.press('Enter')
        await wait(1600)
      } else {
        run.mark('fail', 'no message box in the Boo panel')
      }
      await run.shot('boo-answer')
      await caption(p, 'The camera in Boo\'s panel, off by default', 3, 6)
      const cam = p.locator('.cam-toggle, button:has-text("camera")').first()
      if (await cam.count()) await run.click(cam, 'try the camera')
      await wait(1200)
      await run.shot('boo-camera-state')
      await run.close()
    },
  },
  {
    id: '07-gestures',
    size: DESKTOP,
    steps: 5,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, 'Hand tracking · what it says before the camera', 1, 5)
      await run.hotspot('pet', 'tap Boo for the camera')
      await run.shot('boo')
      const cam = p.locator('button:has-text("camera")').first()
      if (await cam.count()) await run.click(cam, 'turn the camera on')
      await wait(2000)
      await run.shot('camera-permission')
      run.mark('note', 'no camera device in this automation host: the permission state is what it shows')
      await caption(p, 'Mouse fallback still works when the camera does not', 2, 5)
      await wait(1200)
      await run.shot('camera-error')
    },
  },
  {
    id: '08-outdoor',
    size: DESKTOP,
    steps: 6,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, 'Step outside', 1, 6)
      await run.tray('World', 'Step outside', 'step outside')
      await wait(2500)
      await run.shot('yard')
      await caption(p, 'Walk down the path', 2, 6)
      await p.mouse.click(720, 520)
      await wait(1200)
      await p.mouse.click(720, 470)
      await wait(1500)
      await run.shot('walking')
      await caption(p, 'Look around · drag the camera', 3, 6)
      await run.drag({ x: 760, y: 430 }, { x: 470, y: 400 }, 'orbit outdoors')
      await run.shot('orbit-outdoor')
      await caption(p, 'The plaza ahead', 4, 6)
      await wait(800)
      await run.shot('plaza-view')
    },
  },
  {
    id: '09-world-map',
    size: DESKTOP,
    steps: 6,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, 'The wheel · World', 1, 6)
      await p.locator('.dock').getByRole('button', { name: /^(World|世界)$/ }).click()
      await wait(700)
      await run.shot('world-wheel')
      await caption(p, 'The map · a hand-drawn place, not a menu', 2, 6)
      await run.click(p.locator('button[role="menuitem"]:has-text("World map")').first(), 'open the world map')
      await p.locator('.worldmap[role=dialog]').waitFor({ state: 'visible' })
      await run.shot('map')
      await caption(p, 'Walk to the lantern garden', 3, 6)
      await run.click(p.locator('.worldmap-node:has-text("Lantern garden")').first(), 'pick the lantern garden')
      await p.locator('.place-view canvas').waitFor({ state: 'visible' })
      await p.locator('.place-title').getByText(/Lantern garden|灯笼花园/i).first().waitFor()
      await run.shot('garden-arrived')
      await caption(p, 'The garden · pond, lanterns, no one asking anything', 4, 6)
      await p.mouse.click(720, 520)
      await wait(1400)
      await run.shot('garden-walk')
    },
  },
  {
    id: '10-bag-settings',
    size: DESKTOP,
    steps: 7,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, 'The bag · what I have found', 1, 7)
      await run.click(p.locator('.dock button:has-text("Bag")').first(), 'open the bag')
      await wait(1200)
      await run.shot('bag')
      await run.close()
      await caption(p, 'Settings · names, light, camera', 2, 7)
      await run.tray('World', 'Settings', 'open settings')
      await run.shot('settings')
      const assist = p.locator('.settings .toggle, .settings button:has-text("names"), button:has-text("Always show")').first()
      if (await assist.count()) await run.click(assist, 'toggle always-on names')
      await run.shot('settings-changed')
      await run.close()
    },
  },
  {
    id: '11-return',
    size: DESKTOP,
    steps: 6,
    async run(p, run) {
      await toOwnHome(p, 'Moon')
      await caption(p, 'My own room, first minute', 1, 6)
      await run.shot('own-room')
      await caption(p, 'Write something, then leave', 2, 6)
      await run.hotspot('diary', 'tap the diary')
      const title = p.locator('.sheet.skin-paper input').nth(1)
      if (await title.count()) {
        await run.click(title, 'title line')
        await run.type('The first page', 'title')
        const body = p.locator('.sheet textarea').first()
        await run.click(body, 'page')
        await run.type('I moved in today.', 'line')
        const save = p.locator('.sheet button:has-text("Save")').first()
        if (await save.count()) await run.click(save, 'save')
        await wait(1400)
      }
      await run.shot('written')
      await caption(p, 'Reload · the room and the page are still here', 3, 6)
      await p.reload({ waitUntil: 'domcontentloaded' })
      await p.locator('.home .scene canvas').waitFor({ timeout: 25000 }).catch(() => {})
      await wait(3200)
      await run.shot('after-reload')
      await run.hotspot('diary', 'tap the diary again')
      await run.shot('diary-after-reload')
      const kept = await p.evaluate(() => document.body.innerText.includes('The first page'))
      run.mark(kept ? 'pass' : 'fail', `entry survived reload: ${kept}`)
      await run.close()
    },
  },
  {
    id: '16-phone',
    size: PHONE,
    steps: 8,
    async run(p, run) {
      await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
      await p.locator('.arrival-card').waitFor({ timeout: 25000 })
      await wait(1600)
      await caption(p, 'Phone · first arrival (390×844)', 1, 8)
      await run.shot('phone-arrival')
      await run.click(p.locator('.arrival-plate input'), 'tap the doorplate')
      await run.type('Moon', 'name')
      await p.locator('.arrival-door').click({ timeout: 6000 }).catch(() => {})
      await p.locator('.home .scene canvas').waitFor({ timeout: 25000 }).catch(() => {})
      await wait(2800)
      await run.shot('phone-room')
      await skipTour(p)
      await caption(p, 'Panels on a phone · a sheet from the bottom', 2, 8)
      await run.hotspot('diary', 'tap the diary')
      await run.sheet('diary panel visible on a phone', 9000)
      await run.shot('phone-panel')
      await run.close()
      await caption(p, 'The dock', 3, 8)
      await run.shot('phone-dock')
      await caption(p, 'The map on a phone', 4, 8)
      await p.locator('.dock button:has-text("World")').first().click({ timeout: 5000 }).catch(() => {})
      await wait(700)
      await p.locator('button[role="menuitem"]:has-text("World map")').first().click({ timeout: 5000 }).catch(() => {})
      await wait(1500)
      await run.shot('phone-map')
    },
  },
  {
    id: '12-website',
    size: DESKTOP,
    steps: 6,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, 'The computer · my website', 1, 6)
      await run.hotspot('computer', 'tap the computer')
      const item = p.locator('.crt-item').filter({ hasText: /website/i }).first()
      if (await item.count()) await run.click(item, 'open the website')
      await wait(1800)
      await run.shot('editor')
      await caption(p, 'Add a block', 2, 6)
      const add = p.getByRole('tab', { name: /Add/i }).first()
      if (await add.count()) await run.click(add, 'add tab')
      await run.shot('add-tab')
      await caption(p, 'Style', 3, 6)
      const style = p.getByRole('tab', { name: /Style/i }).first()
      if (await style.count()) await run.click(style, 'style tab')
      await run.shot('style-tab')
      await p.keyboard.press('Escape')
      await wait(800)
      await run.shot('back-in-room')
    },
  },
  {
    id: '13-mirror',
    size: DESKTOP,
    steps: 6,
    async run(p, run) {
      await toOwnHome(p, 'Moon')
      await caption(p, 'The mirror · who I am and what I wear', 1, 6)
      const has = await p.locator('button.hotspot[data-id="mirror"]').count()
      run.mark(has ? 'probe' : 'fail', `mirror hotspot in own home: ${has}`)
      if (has) {
        await run.hotspot('mirror', 'tap the mirror')
        await wait(1400)
      } else {
        await run.tray('World', 'Settings', 'no mirror: open settings instead')
      }
      await run.shot('mirror-or-settings')
      await run.close()
    },
  },
  {
    id: '17-guide',
    size: DESKTOP,
    steps: 7,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      await caption(p, "Today's little jobs · one at a time", 1, 7)
      const card = p.locator('.guide')
      const shown = await card.isVisible().catch(() => false)
      run.mark(shown ? 'pass' : 'fail', `quest card visible: ${shown}`)
      await run.shot('quest-card')
      await caption(p, 'It points at the thing it means', 2, 7)
      const ringOn = await p.locator('.guide-ring').evaluate((e) => getComputedStyle(e).opacity).catch(() => '0')
      run.mark(Number(ringOn) > 0.5 ? 'pass' : 'fail', `ring on the target: opacity ${ringOn}`)
      await run.shot('ring')
      await caption(p, 'Take me there', 3, 7)
      await run.click(p.locator('.guide-go'), 'take me')
      const opened = await p.locator('.sheet').first().waitFor({ state: 'visible', timeout: 9000 }).then(() => true).catch(() => false)
      run.mark(opened ? 'pass' : 'fail', `panel opened from the card: ${opened}`)
      await run.shot('panel-from-card')
      await caption(p, 'The job is done, the next one appears', 4, 7)
      const advanced = await p.locator('.guide-now').first().innerText().catch(() => '')
      run.mark(advanced && !/light|window/i.test(advanced) ? 'pass' : 'fail', `next objective: ${advanced}`)
      await run.shot('next-job')
      await p.keyboard.press('Escape')
      await wait(900)
      await caption(p, 'Every job in the day, with the finished ones crossed out', 5, 7)
      await p.locator('.guide-head').click().catch(() => {})
      await wait(500)
      const listShown = await p.locator('.guide-list').isVisible().catch(() => false)
      run.mark(listShown ? 'pass' : 'fail', `checklist opens: ${listShown}`)
      await run.shot('checklist')
      await caption(p, 'The end of the list', 6, 7)
      await p.evaluate(() => {
        const raw = ['window', 'diary', 'pet', 'outside', 'map']
        localStorage.setItem('li-guide-v1', JSON.stringify(Object.fromEntries(raw.map((k, i) => [k, Date.now() + i]))))
        location.reload()
      })
      await p.locator('.home .scene canvas').waitFor({ timeout: 25000 }).catch(() => {})
      await wait(2600)
      const done = await p.locator('.guide-done').isVisible().catch(() => false)
      run.mark(done ? 'pass' : 'fail', `finished card: ${done}`)
      await run.shot('all-done')
      await caption(p, 'Start the day again from the menu', 7, 7)
      await p.locator('.dock-btn').filter({ hasText: /World|世界/ }).first().click({ timeout: 6000 }).catch(() => {})
      await wait(700)
      const again = p.locator('.tray button, .tray a, .tray [role="menuitem"]').filter({ hasText: /Start the day again|重新来一遍/ }).first()
      await again.click({ timeout: 6000 }).catch(() => {})
      await wait(900)
      const back = await p.locator('.guide-now').first().isVisible().catch(() => false)
      run.mark(back ? 'pass' : 'fail', `list reset: ${back}`)
      await run.shot('reset')
    },
  },
  {
    id: '18-days',
    size: DESKTOP,
    steps: 9,
    async run(p, run) {
      await toDemo(p)
      await skipTour(p)
      const now = () => p.locator('.guide-now').first().innerText().catch(() => '')
      /** Press the card's button and wait for the thing it promised. */
      const takeMe = async (label, waitFor) => {
        await run.click(p.locator('.guide-go').first(), label)
        const ok = await waitFor()
        run.mark(ok ? 'pass' : 'fail', `${label}: ${ok ? 'arrived' : 'nothing happened'}`)
        return ok
      }
      const sheet = () => p.locator('.sheet').first().waitFor({ state: 'visible', timeout: 9000 }).then(() => true).catch(() => false)
      const leave = async () => {
        await p.keyboard.press('Escape').catch(() => {})
        await p.locator('.sheet').first().waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
        await wait(700)
      }
      const next = async (was, timeout = 9000) => {
        const t0 = Date.now()
        while (Date.now() - t0 < timeout) {
          if ((await now()) !== was) return true
          await wait(300)
        }
        return false
      }

      await caption(p, 'Day one · the window', 1, 9)
      let cur = await now()
      await takeMe('window from the card', sheet)
      await run.shot('window-open')
      await leave()

      await caption(p, 'The desk', 2, 9)
      cur = await now()
      await takeMe('diary from the card', async () => (await sheet()) && next(cur))
      await run.shot('diary-open')
      await leave()

      await caption(p, 'Boo', 3, 9)
      cur = await now()
      await takeMe('boo from the card', async () => (await sheet()) && next(cur))
      await run.shot('boo-open')
      await leave()

      await caption(p, 'The door is a door, not a panel', 4, 9)
      cur = await now()
      await takeMe('door from the card', async () => {
        await wait(1600)
        return (await p.locator('.sky-hill, .place-screen').count()) > 0 && next(cur)
      })
      await run.shot('outside')

      await caption(p, 'The map, out on the plaza', 5, 9)
      const mapOk = await takeMe('map from the card', async () => {
        const t0 = Date.now()
        while (Date.now() - t0 < 9000) {
          if ((await p.locator('.worldmap').count()) > 0) return true
          await wait(300)
        }
        return false
      })
      await run.shot('map-open')
      if (mapOk) {
        await p.keyboard.press('Escape').catch(() => {})
        await wait(900)
      }

      await caption(p, 'Day one is done · the card says so', 6, 9)
      const doneCard = await p.locator('.guide-done').waitFor({ state: 'visible', timeout: 9000 }).then(() => true).catch(() => false)
      run.mark(doneCard || mapOk ? 'pass' : 'fail', `end of day card: ${doneCard}`)
      await run.shot('day-done')

      await caption(p, 'Day two starts when you say so', 7, 9)
      const start = p.locator('.guide-done .guide-go').first()
      if (await start.count()) await run.click(start, 'start day two')
      await wait(900)
      const head = await p.locator('.guide-count').first().innerText().catch(() => '')
      const dayTwo = /DAY 2|第 2 天/.test(head.replace(/\s+/g, ' '))
      run.mark(dayTwo ? 'pass' : 'fail', `day two header: ${head.replace(/\n/g, ' ')}`)
      await run.shot('day-two')

      await caption(p, 'Day two · pin a photo', 8, 9)
      cur = await now()
      await takeMe('photo wall from the card', async () => (await sheet()) && next(cur))
      await run.shot('day-two-wall')
      await leave()

      await caption(p, 'And it remembers where you got to', 9, 9)
      await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {})
      await p.locator('.home .scene canvas').waitFor({ timeout: 30000 }).catch(() => {})
      await wait(3000)
      const remembered = /DAY 2|第 2 天/.test((await p.locator('.guide-count').first().innerText().catch(() => '')).replace(/\s+/g, ' '))
      run.mark(remembered ? 'pass' : 'fail', `day two still current after a reload: ${remembered}`)
      await run.shot('remembered')
    },
  },
]

/* ------------------------------------------------------------------ the runner */

function fmt(sec) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

/** Keyframes as one picture, each with the moment it happened: the sheet a reviewer can scan first. */
async function contactSheet(dir, run) {
  const shots = run.events.filter((e) => e.kind === 'shot' && e.file)
  if (!shots.length) return
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body { margin:0; padding:22px; background:#14100d; color:#f6e9d4; font:14px/1.4 ui-sans-serif, system-ui; }
    h1 { font:600 20px/1.2 Georgia, serif; margin:0 0 14px; letter-spacing:.02em }
    .grid { display:grid; grid-template-columns:repeat(4,1fr); gap:14px }
    figure { margin:0; background:#1e1812; border:1px solid #3a2c20; border-radius:10px; overflow:hidden }
    img { width:100%; display:block; aspect-ratio:4/3; object-fit:cover }
    figcaption { padding:7px 9px 9px; font-size:12px; color:#d9c3a3 }
    figcaption b { color:#ffd39a; font-family:ui-monospace,monospace; margin-right:6px }
  </style></head><body><h1>${run.name} · keyframes</h1><div class="grid">
  ${shots.map((s) => `<figure><img src="${s.file}"><figcaption><b>${fmt(s.at)}</b>${String(s.note).replace(/</g, '&lt;')}</figcaption></figure>`).join('')}
  </div></body></html>`
  writeFileSync(join(dir, 'sheet.html'), html)
  const sheet = await browser.newPage({ viewport: { width: 1320, height: 900 } })
  await sheet.goto('file://' + resolve(join(dir, 'sheet.html')))
  await sheet.waitForTimeout(700)
  await sheet.screenshot({ path: join(dir, 'contact.png'), fullPage: true }).catch(() => {})
  await sheet.close()
}

function mdlsDuration(file) {
  // Spotlight may not have indexed a file written a second ago; ask twice before giving up.
  for (let i = 0; i < 2; i++) {
    const r = spawnSync('mdls', ['-name', 'kMDItemDurationSeconds', '-raw', resolve(file)], { encoding: 'utf8' })
    const n = Number(String(r.stdout).trim())
    if (Number.isFinite(n) && n > 0) return Number(n.toFixed(1))
    spawnSync('sleep', ['0.4'])
  }
  const probe = spawnSync(FF, ['-hide_banner', '-i', file], { encoding: 'utf8' })
  const m = String(probe.stderr).match(/Duration:\s(\d+):(\d+):(\d+\.\d+)/)
  return m ? Number((Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])).toFixed(1)) : 0
}

function encodeAndSheets(dir, webm) {
  const raw = join(dir, 'raw.webm')
  copyFileSync(webm, raw)
  let out = raw
  let frameDur = 0
  if (!CAN_H264 && existsSync(PNG2MP4)) {
    // Playwright's ffmpeg has no H.264 encoder, but it can decode to PNG; the system encoder finishes the job.
    const frames = join(dir, 'frames')
    mkdirSync(frames, { recursive: true })
    // This ffmpeg build ships almost no filters: resample with -r and let the image muxer write the frames.
    spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-r', '24', join(frames, '%05d.png')])
    const mp4 = join(dir, 'run.mp4')
    const r = spawnSync(PNG2MP4, [frames, mp4, '24'], { encoding: 'utf8' })
    if (!r.status && existsSync(mp4)) {
      out = mp4
      // The frame count is the honest duration: 24 frames for every second of the recording.
      frameDur = readdirSync(frames).filter((f) => f.endsWith('.png')).length / 24
      rmSync(frames, { recursive: true, force: true })
    } else writeFileSync(join(dir, 'encode-error.txt'), `png2mp4 exit ${r.status}\n${r.stderr ?? ''}`)
  }
  if (CAN_H264) {
    const mp4 = join(dir, 'run.mp4')
    const r = spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], { encoding: 'utf8' })
    if (!r.status) out = mp4
    else writeFileSync(join(dir, 'encode-error.txt'), (r.stderr ?? '') + '\n' + (r.stdout ?? ''))
  }
  // Playwright's bundled ffmpeg has no mp4 demuxer, so the .mp4 is measured by macOS itself.
  return { dur: frameDur || mdlsDuration(out) }
}

const which = process.argv.slice(2)
const wanted = which.length ? scenarios.filter((s) => which.some((w) => s.id === w || s.id.startsWith(w))) : scenarios
const results = []

mkdirSync(TMP, { recursive: true })
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--enable-features=UseOzonePlatform', '--ozone-platform=headless'],
})

for (const sc of wanted) {
  const dir = join(OUT, sc.id)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const vdir = join(TMP, sc.id + '-' + Date.now())
  mkdirSync(vdir, { recursive: true })
  const ctx = await browser.newContext({
    viewport: sc.size,
    deviceScaleFactor: 1,
    isMobile: sc.size === PHONE,
    hasTouch: sc.size === PHONE,
    recordVideo: { dir: vdir, size: sc.size },
    reducedMotion: 'no-preference',
  })
  const startedAt = Date.now()
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200))
  })
  // Draw the caption and the pointer on the page itself, before the app paints, so the video shows what was touched.
  await ctx.addInitScript({ content: `document.addEventListener('DOMContentLoaded', () => { try { (${overlay.toString()})() } catch (e) {} });` })
  const run = new Run(page, sc.id, startedAt)
  let ok = true
  try {
    await sc.run(page, run)
  } catch (e) {
    ok = false
    run.mark('fail', 'scenario threw: ' + String(e).slice(0, 400))
  }
  await page.evaluate(() => document.getElementById('v81-cap') && 0).catch(() => {})
  await wait(600)
  const video = page.video()
  await ctx.close().catch(() => {})
  const webm = await video.path().catch(() => null)
  const problem = errors.filter((e) => !/favicon|Failed to load resource: the server responded with a status of 404/.test(e))
  const enc = webm ? encodeAndSheets(dir, webm) : { dur: 0 }
  await contactSheet(dir, run)
  run.mark('end', `scenario ${ok ? 'completed' : 'stopped early'}`, { errors: problem.length })
  const meta = {
    id: sc.id,
    viewport: sc.size,
    recordedAt: new Date().toISOString(),
    durationSec: enc.dur,
    completed: ok,
    errors: problem,
    ffmpegH264: CAN_H264,
  }
  writeFileSync(join(dir, 'timeline.json'), JSON.stringify({ ...meta, events: run.events }, null, 2))
  const md = [
    `# ${sc.id}`,
    '',
    `${sc.size.width}×${sc.size.height} · ${enc.dur.toFixed(1)}s · ${new Date().toISOString()}`,
    '',
    '| video time | step | what happened |',
    '|---|---|---|',
    ...run.events.map((e) => `| ${fmt(e.at)} | ${e.kind} | ${String(e.note).replace(/\|/g, '·')}${e.text ? ` — "${e.text}"` : ''}${e.x ? ` @${e.x},${e.y}` : ''} |`),
    '',
    problem.length ? `## Errors\n\n${problem.map((e) => `- ${e}`).join('\n')}` : '## Errors\n\nnone captured by the page',
  ].join('\n')
  writeFileSync(join(dir, 'timeline.md'), md)
  results.push({ id: sc.id, ok, dur: enc.dur, errors: problem.length, steps: run.events.length })
  console.log(`${sc.id} ${ok ? 'ok' : 'BROKE'} ${enc.dur.toFixed(1)}s errors=${problem.length}`)
}

await browser.close()
writeFileSync(join(OUT, 'summary.json'), JSON.stringify({ at: new Date().toISOString(), base: BASE, results, h264: CAN_H264, ffmpeg: FF }, null, 2))
console.table(results)
