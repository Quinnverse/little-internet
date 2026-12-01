import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await b.newPage({ viewport:{width:1440,height:900} })
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,200)))
await p.goto('http://localhost:4610/'); await p.waitForTimeout(2000)
await p.getByRole('button',{name:/Open the door|开门/i}).first().click().catch(()=>{}); await p.waitForTimeout(4200)
await p.locator('.bt-skip').click().catch(()=>{})
await p.waitForTimeout(500)
// open Boo via keyboard-free hotspot click
const hs = p.locator('.hotspot[data-id="pet"]')
console.log('hotspots', await hs.count())
await hs.click()
await p.waitForTimeout(900)
await p.screenshot({ path:'/tmp/boo1.png' })
const pencil = p.locator('.ogh-pencil')
console.log('pencil', await pencil.count())
if (await pencil.count()) {
  await pencil.click(); await p.waitForTimeout(300)
  await p.locator('.ogh-rename input').fill('豆豆')
  await p.locator('.ogh-rename button').click(); await p.waitForTimeout(800)
}
await p.screenshot({ path:'/tmp/boo2.png' })
console.log(JSON.stringify({errs, line: await p.locator('.ogh-line strong').first().textContent().catch(()=>null), mood: await p.locator('.ogh-mood').textContent().catch(()=>null)}))
await b.close()
