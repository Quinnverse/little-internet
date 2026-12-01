import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 300)) })
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 400)))
await p.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(5000)
console.log('body:', (await p.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 240))
await b.close()
