import { chromium } from 'playwright'
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}})
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,200)))
await p.goto('http://localhost:4610/'); await p.waitForTimeout(2000)
await p.getByRole('button',{name:/Open the door|开门/i}).first().click().catch(()=>{}); await p.waitForTimeout(4200)
await p.locator('.bt-skip').click().catch(()=>{})
for (const id of ['records','shelf','tapes']) {
  await p.evaluate((i)=>document.querySelector(`.hotspot[data-id="${i}"]`)?.click(), id)
  await p.waitForTimeout(900)
  const has = await p.locator('.sheet, .panel').count()
  console.log(id, 'panels', has, (await p.locator('body').innerText()).slice(60,300).replace(/\n+/g,' | '))
  if (has) break
}
await p.screenshot({path:'/tmp/tape1.png'})
console.log(JSON.stringify({errs}))
await b.close()
