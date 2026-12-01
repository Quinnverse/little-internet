import { chromium } from 'playwright'
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}})
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)))
await p.goto('http://localhost:4610/'); await p.waitForTimeout(2000)
await p.getByRole('button',{name:/Open the door|开门/i}).first().click().catch(()=>{}); await p.waitForTimeout(4200)
await p.locator('.bt-skip').click().catch(()=>{})
await p.evaluate(()=>document.querySelector('.hotspot[data-id="door"]')?.click()); await p.waitForTimeout(800)
console.log('door panel buttons', await p.locator('.sheet button').allTextContents())
await b.close()
