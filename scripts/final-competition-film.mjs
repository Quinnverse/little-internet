import { chromium } from 'playwright'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const BASE = (process.env.BASE ?? 'http://127.0.0.1:4660').replace(/\/$/, '')
const OUT = resolve(process.env.OUT ?? 'docs/v8.2/final-film')
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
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

await page.addInitScript(() => {
  localStorage.setItem('li-language', 'en')
  localStorage.setItem('li-guide', '0')
})
await page.goto(BASE, { waitUntil: 'domcontentloaded' })

await page.evaluate(() => {
  const style = document.createElement('style')
  style.textContent = `
    #demo-caption{position:fixed;z-index:2147483647;left:50%;bottom:22px;transform:translateX(-50%);
      width:max-content;max-width:84vw;padding:10px 18px;border-radius:999px;background:rgba(18,13,22,.82);
      color:#fff6e8;font:600 17px/1.35 ui-sans-serif,system-ui;text-align:center;box-shadow:0 8px 30px #0008;
      opacity:0;transition:opacity .25s;pointer-events:none}
    #demo-caption.on{opacity:1}
    #demo-card{position:fixed;z-index:2147483646;inset:0;display:none;place-items:center;background:#171323;
      color:#fff4df;text-align:center;font-family:Georgia,serif}
    #demo-card.on{display:grid} #demo-card h1{font-size:58px;margin:0 0 14px} #demo-card p{font:22px/1.5 ui-sans-serif,system-ui;margin:0}
  `
  document.head.appendChild(style)
  const caption = document.createElement('div')
  caption.id = 'demo-caption'
  document.body.appendChild(caption)
  const card = document.createElement('div')
  card.id = 'demo-card'
  card.innerHTML = '<div><h1>Little Internet</h1><p>A place called home on the open web.</p></div>'
  document.body.appendChild(card)
})

async function caption(text, duration = 2400) {
  await page.evaluate((value) => {
    let el = document.querySelector('#demo-caption')
    if (!el) {
      el = document.createElement('div')
      el.id = 'demo-caption'
      el.style.cssText = 'position:fixed;z-index:2147483647;left:50%;bottom:22px;transform:translateX(-50%);width:max-content;max-width:84vw;padding:10px 18px;border-radius:999px;background:rgba(18,13,22,.86);color:#fff6e8;font:600 17px/1.35 system-ui;text-align:center;box-shadow:0 8px 30px #0008;pointer-events:none'
      document.body.appendChild(el)
    }
    el.textContent = value
    el.style.opacity = '1'
    el.classList.add('on')
  }, text)
  await wait(duration)
  await page.evaluate(() => {
    const el = document.querySelector('#demo-caption')
    el?.classList.remove('on')
    if (el) el.style.opacity = '0'
  })
  await wait(250)
}

async function travel(place, name) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'map' } })))
  await page.getByRole('button', { name }).first().waitFor({ timeout: 20_000 })
  await page.getByRole('button', { name }).first().click({ force: true })
  await page.locator('.place').waitFor({ timeout: 30_000 })
}

await page.locator('.arrival-plate input').waitFor({ timeout: 30_000 })
stamp('doorstep')
await caption('The personal web used to be a place we made by hand.', 2800)
await page.locator('.arrival-plate input').fill('Rowan')
await page.locator('.arrival-door').click()
await page.locator('.home').waitFor({ timeout: 60_000 })
stamp('home')
await caption('Little Internet turns that personal page into a home you can enter.', 3300)

// A small, real camera movement in the room.
await page.mouse.move(660, 390)
await page.mouse.down()
await page.mouse.move(760, 390, { steps: 18 })
await page.mouse.up()
await wait(900)
await caption('Your room, journal and website all share the same memories.', 2600)

await travel('hill', /Star hill/i)
stamp('star hill')
await caption('On Star Hill, draw with a finger, pointer, or an explicitly enabled camera.', 2900)
const sky = page.locator('.hill-sky canvas').first()
await sky.waitFor({ timeout: 30_000 })
const box = await sky.boundingBox()
if (!box) throw new Error('Star Hill canvas has no bounds')
const centerX = box.x + box.width * 0.58
const centerY = box.y + box.height * 0.43
const star = [0, 2, 4, 1, 3, 0].map((i) => [centerX + 140 * Math.sin((i * Math.PI * 2) / 5), centerY - 120 * Math.cos((i * Math.PI * 2) / 5)])
await page.mouse.move(...star[0])
await page.mouse.down()
for (const point of star.slice(1)) await page.mouse.move(...point, { steps: 13 })
await page.mouse.up()
await page.getByRole('textbox', { name: 'Artwork name' }).fill('A star for the way home')
stamp('drawn')
await caption('This drawing is the object we will follow through the whole product.', 2500)
await page.getByTestId('star-keep-open').click()
await page.getByTestId('gesture-saved').waitFor({ timeout: 15_000 })
stamp('kept and caught')
await caption('Boo catches the same print. It enters the private life archive first.', 3100)
await page.getByRole('button', { name: 'Hang at home', exact: true }).click()
await page.getByRole('button', { name: 'Hanging at home', exact: true }).waitFor()
await caption('One action hangs that same memory in the room.', 2200)

await page.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'home' } })))
await page.locator('.home').waitFor({ timeout: 30_000 })
await wait(1600)
stamp('back home')
await caption('It survives the journey home and a full page reload.', 2200)

// Publish only this entry through the visible Journal controls.
await page.locator('.dock-four').getByRole('button', { name: /^Bag/ }).click()
await page.getByRole('menuitem', { name: /^Journal/ }).click()
const archiveEntry = page.locator('.entry-main').filter({ hasText: 'A star for the way home' }).first()
await archiveEntry.waitFor({ timeout: 15_000 })
await archiveEntry.click()
await page.getByRole('button', { name: 'Open to visitors' }).click()
await page.getByRole('button', { name: /^Save$/ }).click()
stamp('public choice')
await caption('Publishing is an explicit choice. Other entries remain private.', 2800)
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await wait(600)

// Open the website through the same World tray the CRT exposes, then the real editor and its phone preview.
await page.locator('.dock-four').getByRole('button', { name: /^World/ }).click()
await page.getByRole('menuitem', { name: /^My website/i }).click()
await wait(2200)
stamp('website')
await caption('The CRT opens a personal homepage built from the same public content.', 3000)
await page.keyboard.press('Escape')
await page.locator('.dock-four').getByRole('button', { name: /^Decorate/ }).click()
await page.getByRole('menuitem', { name: /^Website atelier/ }).click()
await page.getByRole('dialog', { name: /Web Atelier/i }).waitFor({ timeout: 15_000 })
stamp('atelier')
await caption('Web Atelier edits layout, components, type, colour and decoration.', 2700)
await page.getByRole('button', { name: /Phone/i }).first().click()
await caption('The same site has a controlled phone composition.', 2200)
await page.getByRole('button', { name: /Desktop/i }).first().click()
await page.getByRole('button', { name: /^Publish$/ }).click()
await page.getByRole('dialog', { name: /Publish/i }).waitFor({ timeout: 10_000 }).catch(() => {})
const publishNow = page.getByRole('button', { name: /Publish now/i }).first()
if (await publishNow.count()) await publishNow.click()
await page.getByText(/Published\. Your website is live/i).waitFor({ timeout: 30_000 }).catch(() => {})
stamp('published')
await caption('The independent address is produced by the real local publishing service.', 2800)

// Visit the independent public URL as an anonymous reader in the recorded tab.
const publicUrl = `${BASE}/@rowan/`
await page.goto(publicUrl, { waitUntil: 'domcontentloaded' })
await page.getByText('A star for the way home', { exact: true }).first().waitFor({ timeout: 30_000 })
stamp('anonymous website')
await caption('An anonymous visitor sees the star, while the private control entry stays out.', 3300)

// End in the home, then put the project statement on screen.
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.locator('.home').waitFor({ timeout: 30_000 })
await caption('The internet used to be a place we called home. Let’s make it ours again.', 3900)
await page.evaluate(() => {
  let card = document.querySelector('#demo-card')
  if (!card) {
    card = document.createElement('div')
    card.id = 'demo-card'
    card.innerHTML = '<div><h1>Little Internet</h1><p>A place called home on the open web.</p></div>'
    card.style.cssText = 'position:fixed;z-index:2147483646;inset:0;display:grid;place-items:center;background:#171323;color:#fff4df;text-align:center;font-family:Georgia,serif'
    document.body.appendChild(card)
  }
  card.classList.add('on')
})
await wait(3500)
stamp('end')

const video = page.video()
await context.close()
if (video) await video.saveAs(resolve(OUT, 'little-internet-final.webm'))
await browser.close()
writeFileSync(resolve(OUT, 'timeline.json'), JSON.stringify(timeline, null, 2))
writeFileSync(resolve(OUT, 'timeline.md'), timeline.map((row) => `- ${row.seconds.toFixed(1)}s — ${row.label}`).join('\n') + '\n')
console.log(`Recorded ${timeline.at(-1)?.seconds.toFixed(1)} seconds to ${OUT}`)
