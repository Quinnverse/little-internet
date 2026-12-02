// Segment B2: publish from the Web Atelier, then walk the neighbourhood and join the webring.
// Continues from state 'b1' (draft saved, not published). The Atelier is opened (unrecorded) so the room can finish loading first; the
// editor; the cut hides a page load, not an action.
import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { Film, BASE, WORK } from './rec.mjs'

const film = await new Film({ name: 'b2-publish' }).start()
const { page } = film

await film.quiet(async () => {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.locator('.home').waitFor({ timeout: 120000 })
  await page.waitForTimeout(4000) // the room must be fully loaded first, or its first render stalls every screenshot
  await page.locator('.dock-four').getByRole('button', { name: /^Decorate/ }).click()
  await page.getByRole('menuitem', { name: /^Website atelier/ }).click()
  await page.getByRole('dialog', { name: /Web Atelier/i }).waitFor({ timeout: 60000 })
  await page.waitForTimeout(2500)
})
const notNow = page.getByRole('button', { name: 'Not now' })
if (await notNow.isVisible().catch(() => false)) await film.click(notNow, 0.4)
await film.hold(1.0)

await film.click(page.getByRole('button', { name: /^Publish$/ }), 0.6)
await film.hold(0.8)
await film.click(page.getByRole('button', { name: /Publish now/i }).first(), 0.6)
await film.quiet(async () => { await page.getByText(/Published/i).first().waitFor({ timeout: 40000 }); await page.waitForTimeout(800) })
film.mark('published')
await film.hold(2.2)
const slug = await page.evaluate(() => (document.body.innerText.match(/@[a-z0-9][a-z0-9-]{4,}/i) ?? [''])[0])
console.log('  slug', slug)
mkdirSync(WORK, { recursive: true }); writeFileSync(resolve(WORK, 'slug.txt'), slug + '\n')
// Close the publish sheet by tapping outside it, then leave the Atelier.
await film.page.keyboard.press('Escape'); await film.hold(0.4)
if (await page.locator('.sheet-backdrop').count()) { const bb = await page.locator('.sheet-backdrop').first().boundingBox(); if (bb) await film.tap(bb.x + 14, bb.y + bb.height - 14, 0.5) }
await film.hold(0.4)
await film.click(page.getByRole('button', { name: 'Back home' }), 0.6)
await film.until(() => !document.querySelector('.atelier'), undefined, 20)
await film.quiet(async () => { await page.locator('.home').waitFor({ timeout: 60000 }); await page.waitForTimeout(1500) })

await film.say('n06')
await film.click(page.locator('.dock-four').getByRole('button', { name: /^World/ }), 0.7)
await film.hold(0.3)
await film.click(page.getByRole('menuitem', { name: /^My website/i }), 0.5)
await film.hold(0.6)
await film.click(page.getByText('Internet Walk').first(), 0.6)
await film.until(() => document.body.innerText.includes('Midnight'), undefined, 30)
film.mark('walk')
await film.hold(1.2)
const saveBtns = page.getByRole('button', { name: /Save badge/ })
await film.click(saveBtns.first(), 0.7)
await film.hold(0.8)
if ((await saveBtns.count()) > 0) { await film.click(saveBtns.first(), 0.5); await film.hold(0.8) }
film.mark('badges saved')
await film.click(page.getByRole('button', { name: /Join the webring/i }), 0.7)
await film.until(() => document.body.innerText.includes('Leave the webring'), undefined, 40)
film.mark('joined')
await film.hold(1.6)
await film.finishSpeech(0.2)
await film.hideCursor()
await film.finish()
