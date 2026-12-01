import { chromium } from 'playwright'
const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const ctx = await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true })
const p = await ctx.newPage()
p.on('pageerror', e=>console.log('PAGEERR', e.message.slice(0,160)))
await p.goto('http://localhost:5173/')
await p.waitForTimeout(1200)
// arrival: name the door, then open it
if (await p.locator('.arrival-plate input').count()) {
  await p.locator('.arrival-plate input').fill('Moon', {timeout:20000})
  await p.locator('.arrival-door').click({timeout:20000}).catch(()=>{})
}
await p.locator('.home .scene canvas').waitFor({timeout:40000})
await p.waitForTimeout(3000)
console.log('guide?', await p.locator('.guide').count(), '| step:', await p.locator('.guide-now').first().innerText().catch(()=>'-'))
const st = await p.evaluate(()=>({ring:getComputedStyle(document.querySelector('.guide-ring')).opacity, arrow:getComputedStyle(document.querySelector('.guide-arrow')).opacity, arrowTxt:document.querySelector('.guide-arrow-txt')?.textContent}))
console.log('overlay', JSON.stringify(st))
await p.screenshot({path:'.e2e-ui/ph1.png'})
// complete window step through the card
await p.locator('.guide-go').click(); await p.waitForTimeout(1600)
console.log('sheet', await p.locator('.sheet').count())
await p.screenshot({path:'.e2e-ui/ph2.png'})
// close and look at the next step
await p.locator('.sheet .icon-btn').first().click().catch(()=>{})
await p.waitForTimeout(1200)
const st2 = await p.evaluate(()=>({ring:getComputedStyle(document.querySelector('.guide-ring')).opacity, arrow:getComputedStyle(document.querySelector('.guide-arrow')).opacity, txt:document.querySelector('.guide-arrow-txt')?.textContent}))
console.log('after', JSON.stringify(st2))
await p.screenshot({path:'.e2e-ui/ph3.png'})
await b.close()
