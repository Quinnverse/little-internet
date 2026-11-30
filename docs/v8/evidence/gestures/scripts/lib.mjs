import { chromium } from '/projects/sandbox/li-v7/node_modules/playwright/index.mjs'
export const BASE = process.env.BASE ?? 'http://127.0.0.1:8792/'
export const OUT = process.env.OUT ?? '/projects/sandbox/shots-gesture/out'
export async function start({ viewport = { width: 1280, height: 800 }, reduced = false, lang = 'en-US' } = {}) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] })
  const ctx = await browser.newContext({ locale: lang, viewport, serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => { errors.push(e.message); console.log('pageerror', e.message) })
  page.on('console', (m) => { if (m.type() === 'error') console.log('console.error', m.text().slice(0, 200)) })
  await page.goto(BASE)
  await page.getByRole('button', { name: /show me a demo/ }).click({ timeout: 60000 })
  await page.getByRole('button', { name: 'Try a demo home' }).click()
  await page.getByRole('button', { name: 'The Midnight Internet' }).click()
  await page.locator('.room-canvas').waitFor({ timeout: 60000 })
  await page.getByRole('button', { name: 'Skip tour' }).click().catch(() => {})
  await page.waitForTimeout(1500)
  return { browser, ctx, page, errors }
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
