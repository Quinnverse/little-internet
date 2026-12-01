import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,200)))
await p.goto('http://localhost:4610/', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2200)
await p.getByRole('button', { name: /Open the door|开门/i }).first().click().catch(()=>{})
await p.waitForTimeout(4200)
const skip=p.locator('.bt-skip'); if(await skip.count()) await skip.click().catch(()=>{})
await p.waitForTimeout(800)
// decorate
await p.getByRole('button', { name: /^Decorate|^装修/ }).first().click()
await p.waitForTimeout(600)
await p.locator('text=Rearrange the room').first().click()
await p.waitForTimeout(1400)
await p.screenshot({ path: '/tmp/r-deco.png' })
// step 2
const step2=p.locator('.deco-step button').nth(1); await step2.click(); await p.waitForTimeout(700)
await p.screenshot({ path: '/tmp/r-deco2.png' })
// close via done
await p.locator('.deco-head .btn-primary').click(); await p.waitForTimeout(900)
// boo panel
await p.locator('.hotspot[data-id="pet"]').click({ force: true }); await p.waitForTimeout(900)
await p.screenshot({ path: '/tmp/r-boo.png' })
// rename
const pencil=p.locator('.ogh-pencil'); if(await pencil.count()){ await pencil.click(); await p.waitForTimeout(400); await p.locator('.ogh-rename input').fill('豆豆'); await p.locator('.ogh-rename button').click(); await p.waitForTimeout(700) }
await p.screenshot({ path: '/tmp/r-boo2.png' })
console.log(JSON.stringify({errs, name: await p.locator('.ogh-line strong').first().textContent().catch(()=>null), bubble: await p.locator('.bt-name').textContent().catch(()=>null)}))
await b.close()
