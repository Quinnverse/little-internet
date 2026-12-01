import { chromium } from 'playwright'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
await p.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' })
await wait(1500)
console.log('module has boo-say:', await p.evaluate(async () => {
  const r = await fetch('/src/room3d/view.ts', { cache: 'no-store' })
  const t = await r.text()
  return t.includes('boo-say')
}))
console.log('sw controller:', await p.evaluate(() => !!navigator.serviceWorker?.controller))
console.log('storage keys:', await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('li-')).join(',')))
await b.close()
