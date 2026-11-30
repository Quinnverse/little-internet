// E2E driver for the Little garden (workstream G). Headless Chromium, software GL, synthetic input only: this is NOT a real-device test.
// usage (from the repo root): node docs/v8/evidence/growth/e2e-growth.mjs <build-dir> [port]
// The clock is the machine's real clock; "later" stages are shown ONLY through the in-memory demo clock.
import { chromium } from '../../../../node_modules/playwright/index.mjs'
import { spawn } from 'node:child_process'
import fs from 'node:fs'

const [dist, port = '8797'] = process.argv.slice(2)
if (!dist) throw new Error('usage: e2e-growth.mjs <build-dir> [port]')
const out = new URL('./', import.meta.url).pathname
const data = '/projects/sandbox/shots-growth/data'
fs.rmSync(data, { recursive: true, force: true })
const srv = spawn('node', ['server/index.ts'], { cwd: new URL('../../../../', import.meta.url).pathname, env: { ...process.env, APP_DIR: dist, PORT: port, DATA_DIR: data }, stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 2500))
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] })
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail) }
const log = []
try {
  const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  page.on('crash', () => log.push('PAGE CRASHED'))
  page.on('close', () => log.push('page closed'))
  page.on('pageerror', (e) => log.push(`pageerror ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') log.push(`console.error ${m.text().slice(0, 160)}`) })
  const shot = async (n) => { await page.locator('.sheet-body').evaluate((e) => { e.scrollTop = 0 }).catch(() => {}); await page.screenshot({ path: `${out}${n}.png` }); console.log('shot', n) }
  const readGrowth = () => page.evaluate(() => new Promise((res, rej) => {
    const r = indexedDB.open('little-internet')
    r.onerror = () => rej(r.error)
    r.onsuccess = () => {
      const g = r.result.transaction('kv').objectStore('kv').get('project')
      g.onerror = () => rej(g.error)
      g.onsuccess = () => {
        const p = g.result
        res(p ? JSON.parse(JSON.stringify({ growth: p.privateHome?.growth ?? null, memory: p.room.memory, posts: p.posts.filter((x) => (x.tags ?? []).includes('find')).map((x) => ({ id: x.id, title: x.title, kind: x.kind, visibility: x.visibility, tags: x.tags })) })) : null)
      }
    }
  }))
  const openGarden = async () => {
    await page.locator('.dock-four').getByRole('button', { name: /^Bag/ }).click()
    await page.getByRole('menuitem', { name: /^Little garden/ }).click()
    await page.getByTestId('gp-sheet').waitFor({ timeout: 20000 })
    await page.waitForTimeout(500)
  }
  const stageOf = async () => Number(await page.getByTestId('gp-plant').first().getAttribute('data-stage'))

  await page.goto(`http://127.0.0.1:${port}/`)
  await page.waitForTimeout(3000)
  await page.getByRole('button', { name: /show me a demo/ }).click({ timeout: 60000 })
  await page.getByRole('button', { name: 'Try a demo home' }).click()
  await page.getByRole('button', { name: 'The Midnight Internet' }).click()
  await page.locator('.room-canvas').waitFor({ timeout: 90000 })
  await page.getByRole('button', { name: 'Skip tour' }).click().catch(() => {})
  await page.waitForTimeout(5000)
  await page.evaluate(() => window.__view.resetView()); await page.waitForTimeout(1500)
  await shot('01-room-before-planting')
  const g0 = await readGrowth()
  check('before planting: no growth field is stored', g0 && g0.growth === null)

  // ---- plant a seed
  await openGarden()
  await shot('02-garden-empty')
  await page.getByTestId('gp-species-sunflower').click()
  await page.getByTestId('gp-name').fill('Sunny')
  await page.getByTestId('gp-plant-go').click()
  await page.waitForTimeout(1500)
  check('planted: the sheet shows stage 0 (seed)', (await stageOf()) === 0, `data-stage=${await stageOf()}`)
  await shot('03-garden-seed-stage0')
  const age0 = await page.getByTestId('gp-age').innerText()
  check('age line is true for a just-planted seed', /^Seed, less than an hour old$/.test(age0), age0)
  await page.waitForTimeout(1500)
  const g1 = await readGrowth()
  const planted = g1.growth.plants[0]
  check('stored: one plant with real plantedAt, species and name', g1.growth.plants.length === 1 && planted.species === 'sunflower' && planted.name === 'Sunny' && Math.abs(Date.now() - Date.parse(planted.plantedAt)) < 5 * 60_000, JSON.stringify(planted))
  const note0 = await page.getByTestId('gp-boo-note').innerText()
  console.log('Boo note (real time):', note0)
  check('Boo note exists and does not mention others', note0.length > 5 && !/friend|visitor|neighbo|someone/i.test(note0), note0)

  // ---- the demo room has a cactus but no 'plant' decor, so the garden offers to set one in the room (existing addDecor)
  check('the garden offers to put the plant in a room that has none', (await page.getByTestId('gp-put-in-room').count()) === 1)
  await page.getByTestId('gp-put-in-room').click()
  await page.waitForTimeout(1200)
  check('after that the offer is gone', (await page.getByTestId('gp-put-in-room').count()) === 0)
  // ---- the room with the seed-stage plant
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500)
  await page.evaluate(() => window.__view.resetView()); await page.waitForTimeout(1500)
  await shot('04-room-plant-seed-stage')

  // ---- demo time
  await openGarden()
  await page.getByTestId('gp-demo').locator('summary').click()
  await shot('05-garden-demo-section-open')
  const shots = [['06-demo-plus3-small-stage2', 3, 2], ['07-demo-plus7-leafy-stage3', 7, 3], ['08-demo-plus7-more-blooming-stage4', 7, 4]]
  const stagesSeen = [0]
  for (const [name, days, expect] of shots) {
    await page.getByTestId(`gp-demo-${days}`).click()
    await page.waitForTimeout(700)
    const st = await stageOf()
    stagesSeen.push(st)
    const line = await page.getByTestId('gp-age').innerText()
    const status = await page.getByTestId('gp-demo-status').innerText()
    check(`demo time: stage ${expect} shown`, st === expect, `${line} | ${status}`)
    check('demo time is labelled on screen', /demo time/i.test(line) && /Demo time is on/.test(status), `${line} | ${status}`)
    await shot(name)
    const g = await readGrowth()
    check(`stored data unchanged after demo (${name})`, JSON.stringify(g.growth) === JSON.stringify(g1.growth), `plantedAt=${g.growth.plants[0].plantedAt}`)
  }
  check('stages only ever increased while advancing demo time', stagesSeen.every((v, i) => i === 0 || v >= stagesSeen[i - 1]), stagesSeen.join('>'))
  const noteDemo = await page.getByTestId('gp-boo-note').innerText()
  check('Boo note is marked as demo time', /^\(Demo time\)/.test(noteDemo), noteDemo)
  // the room at the blooming demo stage (chip visible)
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500)
  await page.evaluate(() => window.__view.resetView()); await page.waitForTimeout(1500)
  check('demo chip is visible over the room while demo time is on', await page.getByTestId('gp-demo-chip').isVisible())
  await shot('09-room-plant-blooming-DEMO-TIME')
  // back to real time
  await page.getByTestId('gp-demo-chip').getByRole('button').click()
  await page.waitForTimeout(800)
  check('reset returns to real time (chip gone)', !(await page.getByTestId('gp-demo-chip').isVisible().catch(() => false)))
  await shot('10-room-plant-back-to-real-time')

  // ---- today's find
  await openGarden()
  const findName = await page.getByTestId('gp-find-name').innerText()
  await shot('11-garden-find-card-before-keeping')
  await page.getByTestId('gp-find-keep').click()
  await page.waitForTimeout(1200)
  const g2 = await readGrowth()
  check('kept find: one record and one private collection entry tagged find', g2.growth.finds.length === 1 && g2.posts.length === 1 && g2.posts[0].visibility === 'private' && g2.posts[0].kind === 'collection', JSON.stringify(g2.growth.finds) + JSON.stringify(g2.posts))
  check('kept find: the keep button is gone (once per date)', (await page.getByTestId('gp-find-keep').count()) === 0)
  await shot('12-garden-find-kept-not-yet-placed')
  const placeBtn = page.getByTestId('gp-find-place')
  if (await placeBtn.count()) {
    await placeBtn.click(); await page.waitForTimeout(1200)
    check('placed in the room via the existing setPostObject', (await page.getByTestId('gp-find-placed').count()) === 1)
  } else {
    check('placed in the room via the existing setPostObject', false, 'no Place button: ' + (await page.getByTestId('gp-find-noslot').innerText().catch(() => '?')))
  }
  await shot('13-garden-find-placed')
  const g3 = await readGrowth()
  const placed = g3.memory.find((m) => m.postId === g3.posts[0]?.id)
  check('stored: the find has an object in room.memory', !!placed, JSON.stringify(placed))
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500)
  await page.evaluate(() => window.__view.resetView()); await page.waitForTimeout(2000)
  await shot('14-room-with-placed-find')

  // ---- reload
  const before = JSON.stringify((await readGrowth()).growth)
  await page.reload()
  await page.waitForTimeout(3500)
  const home = await page.locator('.room-canvas').waitFor({ timeout: 90000 }).then(() => true).catch(() => false)
  await page.getByRole('button', { name: 'Skip tour' }).click().catch(() => {})
  await page.waitForTimeout(4000)
  check('after reload the home opens', home)
  const after = await readGrowth()
  const lastSeenMoved = after.growth.lastSeen && after.growth.lastSeen !== JSON.parse(before).lastSeen
  const strip = (g) => ({ ...g, lastSeen: undefined })
  check('after reload: plants and finds are identical (only lastSeen may move)', JSON.stringify(strip(after.growth)) === JSON.stringify(strip(JSON.parse(before))), `lastSeenMoved=${!!lastSeenMoved}`)
  check('after reload: demo time is gone (it was never saved)', !(await page.getByTestId('gp-demo-chip').isVisible().catch(() => false)))
  await page.evaluate(() => window.__view.resetView()); await page.waitForTimeout(1500)
  await shot('15-room-after-reload')
  await openGarden()
  check('after reload: the plant is still there at its real stage', (await stageOf()) === 0, `stage=${await stageOf()}`)
  check('after reload: today\u2019s find still shows as placed', (await page.getByTestId('gp-find-placed').count()) === 1)
  await shot('16-garden-after-reload')
  const finalG = await readGrowth()
  check('plantedAt never changed through the whole run', finalG.growth.plants[0].plantedAt === planted.plantedAt, finalG.growth.plants[0].plantedAt)

  // ---- visible return (SIMULATED by editing the stored timestamps: real multi-day waiting is not verified here)
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  const DAY = 86_400_000
  await page.evaluate(({ plantedAt, lastSeen }) => new Promise((res, rej) => {
    const r = indexedDB.open('little-internet')
    r.onsuccess = () => {
      const tx = r.result.transaction('kv', 'readwrite')
      const st = tx.objectStore('kv')
      const g = st.get('project')
      g.onsuccess = () => { const p = g.result; p.privateHome.growth.plants[0].plantedAt = plantedAt; p.privateHome.growth.lastSeen = lastSeen; st.put(p, 'project') }
      tx.oncomplete = () => res(true)
      tx.onerror = () => rej(tx.error)
    }
  }), { plantedAt: new Date(Date.now() - 9 * DAY).toISOString(), lastSeen: new Date(Date.now() - 8 * DAY).toISOString() })
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.locator('.room-canvas').waitFor({ timeout: 90000 })
  await page.getByRole('button', { name: 'Skip tour' }).click().catch(() => {})
  await page.waitForTimeout(7000)
  console.log('stored after reload:', JSON.stringify((await readGrowth()).growth))
  const ret = page.getByTestId('gp-return')
  const retVisible = await ret.isVisible().catch(() => false)
  const retText = retVisible ? await ret.innerText() : ''
  check('return: ONE true line appears when the stored plant is a stage further than at the last stored visit (simulated timestamps)', retVisible && /Sunny has grown into a leafy plant/.test(retText), retText)
  await shot('17-room-return-line-simulated-timestamps')
  const afterReturn = await readGrowth()
  check('return: the visit was recorded (lastSeen moved to now)', Date.now() - Date.parse(afterReturn.growth.lastSeen) < 5 * 60_000, afterReturn.growth.lastSeen)
  await openGarden()
  const boo = await page.getByTestId('gp-boo-note').innerText()
  console.log('Boo note after return:', boo)
  check('Boo note after the simulated 8-day absence is one of the true lines (away line first)', /^You were away 8 days; it kept growing\.$/.test(boo), boo)
  await shot('18-garden-after-simulated-return')
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.locator('.room-canvas').waitFor({ timeout: 90000 })
  await page.getByRole('button', { name: 'Skip tour' }).click().catch(() => {})
  await page.waitForTimeout(7000)
  check('return: nothing is shown on the next open (nothing changed)', !(await page.getByTestId('gp-return').isVisible().catch(() => false)))
} finally {
  await browser.close()
  srv.kill()
  fs.writeFileSync(`${out}e2e-results.json`, JSON.stringify({ at: new Date().toISOString(), results, log }, null, 2))
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed`)
  if (log.length) console.log('NOTES\n' + log.join('\n'))
}
