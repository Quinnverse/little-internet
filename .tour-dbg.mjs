import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } })
p.on('console', m => { if (m.type() === 'error') console.log('ERR', m.text().slice(0,120)) })
await p.goto('http://127.0.0.1:4602/', { waitUntil: 'networkidle' })
await p.waitForTimeout(4000)
console.log(await p.evaluate(() => JSON.stringify({
  home: !!document.querySelector('.home'),
  sheet: document.querySelector('.sheet')?.className || null,
  tourInDom: !!document.querySelector('.boo-tour'),
  aside: document.querySelector('aside')?.className || null,
  hot: document.querySelectorAll('.hotspot').length,
  seen: Object.keys(localStorage).filter(k=>k.startsWith('boo-tour')),
  body: document.body.innerText.slice(0, 240).replace(/\n/g,' | '),
})))
await b.close()
