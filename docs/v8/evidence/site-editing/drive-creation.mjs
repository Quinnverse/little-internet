// Drives the "creation" component end to end in headless Chromium: consent step, publish, export, static host.
// Run through /projects/sandbox/shots-site/with-server.sh. Not a real device test.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { unzipSync } from 'fflate'
import { chromium } from '/projects/sandbox/li-v7/node_modules/playwright/index.mjs'
import { go } from '/projects/sandbox/wt-site/scripts/lib/nav.mjs'

const APP = 'http://127.0.0.1:8791/'
const STATIC_PORT = 8792
const OUT = process.env.OUT ?? '/projects/sandbox/wt-site/docs/v8/evidence/site-editing'
const SITE_DIR = '/projects/sandbox/shots-site/exported'
const PHOTO = join(OUT, 'sample-photo.png')
const results = []
const check = (name, ok, extra = '') => {
  results.push({ name, ok: !!ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`)
}
/** The visitor's 3D room overlays the page after loading; skip it and wait until it is gone. */
async function skipRoom(pg) {
  const room = pg.locator('.li-room')
  try {
    await room.waitFor({ timeout: 60000 })
  } catch {
    return
  }
  await pg.getByRole('button', { name: /Skip to website/ }).click({ timeout: 10000 }).catch(() => {})
  await room.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {})
}
const wait = (page, ms = 900) => page.waitForTimeout(ms)

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] })
const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 900 }, acceptDownloads: true })
const page = await ctx.newPage()
page.on('pageerror', (e) => console.log('pageerror', e.message))

const project = () =>
  page.evaluate(async () => {
    const req = indexedDB.open('little-internet')
    return await new Promise((res) => {
      req.onsuccess = () => {
        const g = req.result.transaction('kv').objectStore('kv').get('project')
        g.onsuccess = () => res({ posts: g.result.posts.map((p) => ({ id: p.id, title: p.title, visibility: p.visibility })), widgets: g.result.web.draft.widgets.filter((w) => w.content.type === 'creation').map((w) => ({ id: w.id, postId: w.content.postId })) })
      }
    })
  })

// ---- a home with one public and one private entry, each with a photo
await page.goto(APP)
await page.getByRole('button', { name: /show me a demo|示范家园/ }).click({ timeout: 15000 }).catch(() => {})
await page.locator('.setup').waitFor()
await page.locator('.more-opts summary').click()
await page.getByPlaceholder('Moon’s little home').fill('Pixel Harbor')
await page.getByRole('button', { name: 'Retro Internet' }).click()
await page.getByRole('button', { name: 'Move in' }).click()
await page.locator('.home').waitFor({ timeout: 30000 })

async function write(title, body, open) {
  await go(page, 'Write')
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel('Entry', { exact: true }).fill(body)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Add photos' }).click()])
  await chooser.setFiles(PHOTO)
  await page.locator('.photo-thumb').first().waitFor()
  if (open) await page.locator('.door-toggle').getByRole('button', { name: 'Open to visitors' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.locator('.sheet').waitFor({ state: 'detached' }).catch(() => {})
  const done = page.getByRole('button', { name: 'Done', exact: true })
  if (await done.count()) await done.first().click()
}
await write('Harbor lights', 'PUBLICBODY the lighthouse blinked twice.', true)
await write('Unsent letter', 'TOPSECRETBODY not for anyone.', false)
let st = await project()
check('setup: one public and one private entry', st.posts.find((p) => p.title === 'Harbor lights')?.visibility === 'public' && st.posts.find((p) => p.title === 'Unsent letter')?.visibility === 'private')

// ---- Atelier: add the component
await go(page, 'Atelier')
await page.locator('.atelier').waitFor({ timeout: 15000 })
await page.locator('.af-pad').first().waitFor()
await page.getByRole('tab', { name: 'Add' }).click()
await page.locator('.lib-item', { hasText: /A creation/ }).click()
await page.locator('.inspector').waitFor()
await wait(page)
st = await project()
check('a new creation component points at nothing yet', st.widgets.length === 1 && st.widgets[0].postId === undefined)

// pick the PUBLIC entry: no consent step
await page.locator('.inspector label', { hasText: 'Harbor lights' }).locator('input').check()
await wait(page)
st = await project()
check('picking a public entry needs no consent', (await page.locator('[role=alertdialog]').count()) === 0 && st.widgets[0].postId === st.posts.find((p) => p.title === 'Harbor lights').id)
const frame = page.frameLocator('.af-frame')
await frame.locator('.t-creation a.creation').waitFor()
check('the preview shows the card with its picture and a link', (await frame.locator('.t-creation img').count()) === 1 && (await frame.locator('.t-creation a.creation').getAttribute('href')).startsWith('posts/'))
await page.screenshot({ path: `${OUT}/creation-01-public-entry-card.png` })

// a second component, pointing at the PRIVATE entry: the consent step
await page.getByRole('tab', { name: 'Add' }).click().catch(() => {})
await page.locator('.at-tabs button', { hasText: 'Add' }).first().click().catch(() => {})
await page.locator('.lib-item', { hasText: /A creation/ }).click()
await page.locator('.inspector').waitFor()
await page.locator('.inspector label', { hasText: 'Unsent letter' }).locator('input').check()
await page.locator('[role=alertdialog]').waitFor()
const ask = await page.locator('[role=alertdialog]').innerText()
check('private entry: the explicit question is shown', ask.includes('Make this entry public so it can appear on your website?'))
st = await project()
check('…and nothing has changed yet (still private, component points at nothing)', st.posts.find((p) => p.title === 'Unsent letter').visibility === 'private' && st.widgets.filter((w) => w.postId === undefined).length === 1)
await page.screenshot({ path: `${OUT}/creation-02-consent-step.png` })
await page.getByRole('button', { name: 'Keep it private' }).click()
await wait(page)
st = await project()
check('cancelling leaves the entry private and the component empty', st.posts.find((p) => p.title === 'Unsent letter').visibility === 'private' && st.widgets.filter((w) => w.postId === undefined).length === 1)
check('…the preview shows nothing for it', (await frame.locator('.t-creation').count()) === 1)

// publish now: the private entry must not be on the live site
async function publish(label) {
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await page.getByRole('button', { name: 'Publish now' }).click()
  const link = page.getByRole('link', { name: 'Open my website' })
  await link.waitFor({ timeout: 20000 })
  const url = await link.getAttribute('href')
  await page.locator('.sheet-head button[aria-label="Close"]').last().click()
  await page.locator('.sheet-backdrop').waitFor({ state: 'detached' })
  return url
}
const url = await publish('first')
const live1 = await (await fetch(url)).text()
const feed1 = await (await fetch(`${url}feed.xml`)).text()
check('live site after cancel: the public card is there', live1.includes('t-creation') && live1.includes('Harbor lights'))
check('live site after cancel: nothing of the private entry on the page or in RSS', !live1.includes('Unsent letter') && !live1.includes('TOPSECRET') && !feed1.includes('Unsent letter'))
const siteJson1 = await (await fetch(`${url}site.json`)).text()
check('live site.json has no private text', !siteJson1.includes('Unsent letter') && !siteJson1.includes('TOPSECRET'))

// now consent
await page.locator('.inspector label', { hasText: 'Unsent letter' }).locator('input').check()
await page.locator('[role=alertdialog]').waitFor()
await page.getByRole('button', { name: 'Make it public and show it' }).click()
await wait(page, 1500)
st = await project()
check('consent: the entry is public now and the component points at it', st.posts.find((p) => p.title === 'Unsent letter').visibility === 'public' && st.widgets.some((w) => w.postId === st.posts.find((p) => p.title === 'Unsent letter').id))
await page.screenshot({ path: `${OUT}/creation-03-after-consent.png` })

// undo does not silently hide the consent: visibility stays what the owner chose
await page.getByRole('button', { name: 'Undo' }).click()
await wait(page)
st = await project()
check('Undo takes the component back to empty without touching the entry’s visibility', st.widgets.some((w) => w.postId === undefined) && st.posts.find((p) => p.title === 'Unsent letter').visibility === 'public')
await page.getByRole('button', { name: 'Redo' }).click()
await wait(page)

// delete the public entry's component target? (entry deletion is covered by unit tests) -> publish again
const url2 = await publish('second')
const live2 = await (await fetch(url2)).text()
check('live site after consent shows both cards', (live2.match(/class="creation"/g) ?? []).length === 2 && live2.includes('Unsent letter'))

// ---- export, open from a plain static server with the platform blocked
await page.locator('.atelier').getByRole('button', { name: /Back home/ }).click()
await go(page, 'Website')
await page.getByText('Move my home', { exact: true }).click()
await page.getByRole('button', { name: 'Skip' }).click().catch(() => {})
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download website ZIP' }).click()])
const zip = join('/projects/sandbox/shots-site', 'site.zip')
await dl.saveAs(zip)
const files = unzipSync(new Uint8Array(readFileSync(zip)))
for (const [name, data] of Object.entries(files)) {
  mkdirSync(dirname(join(SITE_DIR, name)), { recursive: true })
  writeFileSync(join(SITE_DIR, name), data)
}
console.log('zip index has creation:', new TextDecoder().decode(files['index.html']).includes('t-creation'), Object.keys(files).filter((n) => !n.startsWith('assets/')).length, 'files')
const srv = spawn('node', ['/projects/sandbox/wt-site/scripts/static-server.mjs', SITE_DIR, String(STATIC_PORT)], { stdio: 'ignore' })
await wait(page, 800)
try {
  const off = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } })
  const hits = []
  await off.route(`${APP}**`, (r) => {
    hits.push(r.request().url())
    r.abort()
  })
  const op = await off.newPage()
  await op.goto(`http://127.0.0.1:${STATIC_PORT}/index.html`, { waitUntil: 'domcontentloaded' })
  await skipRoom(op)
  await op.screenshot({ path: '/projects/sandbox/shots-site/dbg-static.png' })
  await op.locator('.t-creation').first().waitFor({ timeout: 20000 })
  const imgs = await op.locator('.t-creation img').evaluateAll((els) => els.map((e) => ({ ok: e.complete && e.naturalWidth > 0, src: e.getAttribute('src') })))
  check('exported site on a static host: creation cards render with loaded pictures', imgs.length === 2 && imgs.every((i) => i.ok), JSON.stringify(imgs))
  await op.locator('.t-creation a.creation').first().click()
  await op.waitForURL(/posts\/.+\.html/)
  check('…and the card links to the entry page, which opens', (await op.locator('h1').count()) === 1)
  check('exported site makes no request to the platform', hits.length === 0, hits.join(','))
  await op.goto(`http://127.0.0.1:${STATIC_PORT}/index.html`, { waitUntil: 'domcontentloaded' })
  await skipRoom(op)
  await op.screenshot({ path: `${OUT}/creation-04-exported-on-static-host.png`, fullPage: true })
  await off.close()
} finally {
  srv.kill()
}

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
