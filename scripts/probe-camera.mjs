// Isolated camera probe: does the hand model actually reach "on" in this browser?
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://127.0.0.1:14222'
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 860 }, permissions: ['camera'] })
const logs = []
page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`))
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`))
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`))

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.setup input', { timeout: 30000 })
await page.locator('.setup input').first().fill('Cam Probe')
await page.getByRole('button', { name: /move in/i }).click()
await page.waitForSelector('.home', { timeout: 30000 })
if (await page.locator('.arrival').count()) await page.locator('.arrival').click()
await page.waitForTimeout(800)
await page.locator('.hud-actions button[aria-label="Boo perception"]').click()
await page.waitForSelector('.home-perception button', { timeout: 8000 })
await page.locator('.home-perception button', { hasText: /use camera/i }).click()

for (let i = 0; i < 44; i++) {
  await page.waitForTimeout(2500)
  const s = await page.evaluate(() => {
    const stage = document.querySelector('.gesture-stage')
    return {
      state: stage?.getAttribute('data-state'),
      text: (stage?.textContent ?? '').replace(/\s+/g, ' ').slice(0, 200),
      err: (document.querySelector('.home-perception .error')?.textContent ?? '').slice(0, 160),
      cam: window.__liCamera?.stats?.() ?? null,
      video: (() => { const v = document.querySelector('.gs-video'); return v ? `${v.videoWidth}x${v.videoHeight}` : 'none' })(),
    }
  })
  console.log(i, JSON.stringify(s))
  if (s.state === 'on') break
}
console.log('logs:', logs.slice(-12).join('\n'))
await page.screenshot({ path: 'scripts/out-camera.png' })
await browser.close()
