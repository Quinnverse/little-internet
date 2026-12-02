// Segment A: the doorstep, the room, Star Hill, keeping the print, hanging it, coming back after a reload.
//   node scripts/final-cut/seg-a-home.mjs      (server on BASE, demos seeded; see scripts/final-cut/run.sh)
import { Film, BASE, FPS } from './rec.mjs'

const film = await new Film({ name: 'a-home', fresh: true }).start()
const { page } = film

await film.quiet(async () => {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.locator('.arrival-plate input').waitFor({ timeout: 90000 })
  await page.waitForTimeout(3500)
})
film.mark('doorstep')
await film.hold(1.6)
await film.say('n01')
await film.type(page.locator('.arrival-plate input'), 'Rowan', 5)
await film.hold(0.4)
await film.click(page.locator('.arrival-door'), 0.6)
film.mark('door')
await film.hold(0.5)
await film.quiet(async () => {
  await page.locator('.home').waitFor({ timeout: 120000 })
  await page.waitForTimeout(3000)
})
film.mark('home')
await film.hold(2.2)
// Boo's welcome is dismissed the way a person would: tap "I'll look around".
const lookAround = page.getByText(/I.ll look around/i).first()
if (await lookAround.isVisible().catch(() => false)) await film.click(lookAround, 0.7)
await film.hold(0.8)
// A slow look around the room.
await film.drag([800, 330], [650, 330], 1.7)
await film.hold(0.5)
await film.drag([650, 330], [850, 340], 1.9)
await film.hold(0.8)
await film.hideCursor()
await film.finishSpeech()
film.mark('look around')

// ---- Star Hill
await film.quiet(async () => {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'map' } })))
  await page.getByRole('button', { name: /Star hill/i }).first().waitFor({ timeout: 30000 })
})
await film.hold(1.2)
await film.click(page.getByRole('button', { name: /Star hill/i }).first(), 0.8)
await film.quiet(async () => {
  await page.locator('.hill-sky canvas').first().waitFor({ timeout: 60000 })
  await page.waitForTimeout(2500)
})
film.mark('star hill')
await film.hold(1.0)
await film.say('n02')
await film.note('Drawn here with a mouse. The camera path drives the same controller.')
const box = await page.locator('.hill-sky canvas').first().boundingBox()
const cx = box.x + box.width * 0.53, cy = box.y + box.height * 0.38
const pts = [0, 2, 4, 1, 3, 0].map((i) => [cx + 158 * Math.sin((i * Math.PI * 2) / 5), cy - 132 * Math.cos((i * Math.PI * 2) / 5)])
await film.glide(pts[0][0], pts[0][1], 0.9)
await film.pressAt(...pts[0])
for (const p of pts.slice(1)) {
  const [fx, fy] = film.cur
  const k = Math.round(0.95 * FPS)
  for (let i = 1; i <= k; i++) { await film.cursorTo(fx + (p[0] - fx) * (i / k), fy + (p[1] - fy) * (i / k)); await film.frame() }
}
await film.release()
film.mark('drawn')
await film.hold(1.0)
// Two fireworks, one each side.
await film.glide(cx + 230, cy - 84, 0.5)
await page.mouse.dblclick(cx + 230, cy - 84)
await film.hold(1.5)
await film.glide(cx - 250, cy + 34, 0.5)
await page.mouse.dblclick(cx - 250, cy + 34)
film.mark('firework')
await film.hold(1.8)
await film.finishSpeech()
await film.note('')

// ---- name it, keep it, Boo catches it, hang it
await film.type(page.getByRole('textbox', { name: 'Artwork name' }), 'A star for the way home', 18)
await film.hold(0.4)
await film.say('n03')
await film.click(page.getByRole('button', { name: /Keep this starlight/i }), 0.6)
film.mark('kept')
await film.until(() => !!document.querySelector('[data-testid="gesture-saved"]'), undefined, 30)
await film.hold(3.2)
await film.click(page.getByRole('button', { name: 'Hang at home', exact: true }), 0.7)
await film.until(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Hanging at home'), undefined, 20)
film.mark('hung')
await film.hold(1.4)
await film.hideCursor()

// ---- back in the room, then a full reload: the print is still on the wall
await film.quiet(async () => {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('li-guide-go', { detail: { place: 'home' } })))
  await page.locator('.home').waitFor({ timeout: 60000 })
  await page.waitForTimeout(2500)
})
film.mark('home again')
await film.hold(2.4)
await film.finishSpeech()
await film.quiet(async () => {
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.home').waitFor({ timeout: 90000 })
  await page.waitForTimeout(3000)
})
film.mark('reloaded')
await film.note('Reloaded the page. It is still there.')
await film.hold(2.6)
await film.note('')
await film.finish()
