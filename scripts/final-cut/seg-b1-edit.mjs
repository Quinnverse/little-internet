// Segment B1: write the entry and choose what is public, then edit the website in the real Web Atelier.
// Continues from segment A (state 'a'). Ends with the draft saved, Atelier still open.
import { Film, BASE } from './rec.mjs'

const film = await new Film({ name: 'b1-edit' }).start()
const { page } = film
const H = 720

await film.quiet(async () => {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.locator('.home').waitFor({ timeout: 120000 })
  await page.waitForTimeout(3000)
})
await film.hold(0.6)

// ---------------------------------------------------------------- the journal: private first, public by choice
await film.say('n04')
await film.click(page.locator('.dock-four').getByRole('button', { name: /^Bag/ }), 0.7)
await film.hold(0.4)
await film.click(page.getByRole('menuitem', { name: /^Journal/ }), 0.5)
film.mark('journal')
await film.hold(0.8)
// A second entry that stays in the house.
await film.click(page.getByRole('button', { name: /New entry/i }), 0.6)
await film.hold(0.9)
await film.click(page.locator('button.kind-chip').filter({ hasText: /^Diary$/ }), 0.5)
await film.hold(0.9)
console.log('  kind select =', await page.locator('select').first().inputValue().catch(() => 'n/a'))
await film.type(page.getByPlaceholder('Today').first(), 'Things I will not publish', 22)
await film.type(page.getByRole('textbox', { name: /^Entry$/ }), 'This one stays in the house. Nobody is watching, so I can write whatever I like.', 45)
await film.click(page.getByRole('button', { name: /^Save$/ }), 0.6)
await film.hold(1.0)
// The star: write the page, then open it to visitors.
const row = page.locator('li').filter({ has: page.locator('.entry-main', { hasText: 'A star for the way home' }) }).first()
await film.click(row.locator('.entry-main').first(), 0.7)
await film.hold(0.5)
await film.type(
  page.getByRole('textbox', { name: /^Entry$/ }),
  'I drew this on the hill the night I moved in. Five lines, one breath. Boo carried it home and hung it by the window, so the first thing I see in the morning is a star that points toward the door.',
  60,
)
await film.hold(0.5)
await film.click(page.getByRole('button', { name: 'Open to visitors' }), 0.7)
await film.hold(0.5)
await film.click(page.getByRole('button', { name: /^Save$/ }), 0.6)
film.mark('public')
await film.hold(1.6)
await film.finishSpeech(0.2)
await film.page.keyboard.press('Escape'); await film.hold(0.5)
await film.page.keyboard.press('Escape'); await film.hold(0.6)

// ---------------------------------------------------------------- the Web Atelier
await film.click(page.locator('.dock-four').getByRole('button', { name: /^Decorate/ }), 0.7)
await film.hold(0.3)
await film.click(page.getByRole('menuitem', { name: /^Website atelier/ }), 0.5)
await film.quiet(async () => { await page.getByRole('dialog', { name: /Web Atelier/i }).waitFor({ timeout: 30000 }); await page.waitForTimeout(1500) })
film.mark('atelier')
await film.say('n05')
const notNow = page.getByRole('button', { name: 'Not now' })
if (await notNow.isVisible().catch(() => false)) await film.click(notNow, 0.5)
await film.hold(0.8)

const edit = page.locator('aside[aria-label="Edit"]')
const stage = { x: 700, y: 420 }
const pad = (label) => page.locator(`.af-pad[aria-label^="${label}"]`).first()
/** Scroll the preview with the wheel until the pad is on screen. */
async function reveal(p) {
  for (let i = 0; i < 12; i++) {
    const b = await p.boundingBox()
    if (b && b.y > 200 && b.y + Math.min(b.height, 120) < H - 70) return
    const dy = !b ? 300 : b.y <= 200 ? -(200 - b.y + 60) : b.y + Math.min(b.height, 120) - (H - 70) + 60
    await film.cursorTo(stage.x, stage.y)
    const steps = 6
    for (let s = 0; s < steps; s++) { await page.mouse.wheel(0, dy / steps); await film.frame() }
    await film.frames(2)
  }
}
async function selectPad(label) { const p = pad(label); await reveal(p); await film.click(p, 0.55); await film.hold(0.4) }

// Site tab: name, subtitle, welcome banner.
await film.click(page.getByRole('tab', { name: /^Site/ }), 0.6)
await film.hold(0.3)
await film.type(edit.locator('input').nth(1), 'a small cabinet of starlight', 24)
await film.type(edit.locator('input').nth(2), '~ the porch light is on ~', 24)
film.mark('site tab')
await film.hold(0.4)

// About: real words, and an honest label that Rowan is a demo person.
await selectPad('About me')
await film.type(edit.locator('input').first(), 'Who keeps this sky', 22)
await film.type(
  edit.locator('textarea').first(),
  "I'm Rowan, a made-up person who lives in this demo home. I draw small stars, write down what happened under them, and keep the rest in the house.",
  60,
)
film.mark('about edited')
await film.hold(0.4)

// Add a piece: the star, as a card, right under the gallery.
await selectPad('Photo gallery')
await film.click(page.getByRole('tab', { name: /^Add/ }), 0.5).catch(() => {})
await film.click(page.locator('button.lib-item').filter({ hasText: 'A creation' }), 0.7)
await film.hold(0.6)
await film.click(page.locator('.pick-list label').filter({ hasText: 'A star for the way home' }).first(), 0.6)
await film.hold(0.5)
await film.type(edit.locator('input').first(), 'The star on my wall', 24)
await film.type(edit.locator('input[maxlength="200"]').last(), 'Drawn on Star Hill, hung by the window.', 26)
film.mark('creation added')
await film.hold(0.6)

// Resize and move it.
const cpad = pad('A creation')
await reveal(cpad)
await film.click(cpad, 0.5)
await film.hold(0.3)
const cb = await cpad.boundingBox()
const handle = page.locator('.af-handle[data-handle="se"]').first()
const hb = await handle.boundingBox()
if (hb) await film.drag([hb.x + hb.width / 2, hb.y + hb.height / 2], [hb.x + hb.width / 2 + 230, hb.y + hb.height / 2], 1.1)
film.mark('resized')
await film.hold(0.6)
await film.click(page.getByRole('button', { name: 'Move up' }).first(), 0.5).catch(() => {})
await film.hold(0.9)

// Phone preview, then save the draft.
await film.click(page.getByRole('button', { name: /^Phone$/ }), 0.6)
await film.hold(2.2)
film.mark('phone')
await film.click(page.getByRole('button', { name: /^Desktop$/ }), 0.5)
await film.hold(0.4)
await film.click(page.getByRole('button', { name: /Save draft/i }), 0.6)
film.mark('draft saved')
await film.hold(1.0)
await film.finishSpeech(0.2)

await film.hideCursor()
await film.finish()
