import { chromium } from 'playwright'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}})
await p.goto('http://localhost:4610/'); await wait(2500)
await p.getByRole('button',{name:/Open the door/i}).first().click(); await wait(4200)
await p.locator('.bt-skip').click().catch(()=>{})
console.log('skip after door', await p.locator('.bt-skip').count())
await p.getByRole('button',{name:/^Decorate/i}).first().click(); await wait(700)
await p.getByText('Rearrange the room',{exact:false}).first().click(); await wait(1500)
await p.locator('.deco-row:nth-child(2) .choice-row button').nth(2).click(); await wait(1200)
await p.locator('.kind-btn').nth(0).click(); await wait(800)
await p.locator('.kind-btn').nth(2).click(); await wait(800)
await p.locator('.deco-head .btn-primary').click(); await wait(2500)
console.log('skip after deco', await p.locator('.bt-skip').count())
for(let i=0;i<4;i++){ const s=p.locator('.bt-skip').first(); if(!(await s.count())) break; await s.dispatchEvent('click').catch(()=>{}); await wait(700); console.log('dismiss',i, await p.locator('.bt-skip').count()) }
const el=p.locator('.hotspot[data-id="pet"]').first()
const bb=await el.boundingBox(); console.log('bb', bb)
if(bb){ await p.mouse.move(bb.x+bb.width/2,bb.y+bb.height/2); await wait(300); await p.mouse.down(); await wait(90); await p.mouse.up(); await wait(800) }
console.log('pencil', await p.locator('.ogh-pencil').count())
for(let i=0;i<3 && !(await p.locator('.ogh-pencil').count());i++){ await el.dispatchEvent('click').catch(()=>{}); await wait(700); console.log('retry',i,await p.locator('.ogh-pencil').count()) }
await p.screenshot({path:'/tmp/dry7.png'})
await b.close()
