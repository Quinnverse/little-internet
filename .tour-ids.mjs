import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } })
await p.goto('http://127.0.0.1:4602/', { waitUntil: 'domcontentloaded' })
const door = p.getByRole('button', { name: /Open the door|开门/i }).first(); if (await door.count()) await door.click()
await p.waitForSelector('.home', { timeout: 20000 }); await p.waitForTimeout(3000)
console.log(await p.evaluate(() => JSON.stringify({
  ids: [...document.querySelectorAll('.hotspot')].map(e=>e.dataset.id),
  tour: document.querySelector('.boo-tour .bt-do')?.textContent,
})))
await b.close()
