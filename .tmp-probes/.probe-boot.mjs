import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
p.on('console', m => { if (m.type()==='error') console.log('ERR', m.text().slice(0,300)) })
p.on('pageerror', e => console.log('PAGEERR', String(e).slice(0,300)))
await p.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(4000)
console.log('arrival', await p.locator('.arrival-card').count(), 'setup', await p.locator('.setup').count())
const link = p.locator('.arrival-link').first()
if (await link.count()) { await link.click({ noWaitAfter: true }); await p.waitForTimeout(4000) }
console.log('after: setup', await p.locator('.setup').count(), 'html', (await p.locator('body').innerText()).slice(0,200).replace(/\n/g,' | '))
await b.close()
