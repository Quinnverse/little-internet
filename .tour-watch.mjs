import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } })
p.on('console', m => { if (m.type()==='error') console.log('ERR', m.text().slice(0,140)) })
p.on('pageerror', e => console.log('PAGEERR', String(e).slice(0,140)))
await p.goto('http://127.0.0.1:4602/', { waitUntil: 'domcontentloaded' })
const door = p.getByRole('button', { name: /Open the door|开门/i }).first(); if (await door.count()) await door.click()
await p.waitForSelector('.boo-tour', { timeout: 20000 })
const dump = (t) => p.evaluate((t) => JSON.stringify({ t,
  home: !!document.querySelector('.home'),
  tour: document.querySelector('.boo-tour .bt-do')?.textContent || null,
  sheets: [...document.querySelectorAll('.sheet')].map(s=>s.className).slice(0,2),
  say: document.querySelector('.boo-say')?.textContent?.slice(0,24) || null,
}), t)
console.log(await dump('t0'))
await p.evaluate(() => document.querySelector('.hotspot[data-id="door"]')?.click())
for (const ms of [300, 800, 1500, 2400, 3500]) { await p.waitForTimeout(ms === 300 ? 300 : 600); console.log(await dump('after+' + ms)) }
await b.close()
