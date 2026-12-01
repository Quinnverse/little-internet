import { chromium } from 'playwright'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}})
p.on('pageerror',e=>console.log('ERR',String(e).slice(0,120)))
await p.goto('http://localhost:4610/'); await wait(2500)
await p.getByRole('button',{name:/Open the door/i}).first().click(); await wait(4200)
await p.locator('.bt-skip').click().catch(()=>{})
await p.getByRole('button',{name:/^Decorate/i}).first().click(); await wait(700)
await p.getByText('Rearrange the room',{exact:false}).first().click(); await wait(1500)
await p.locator('.deco-row:nth-child(2) .choice-row button').nth(2).click(); await wait(1200)
await p.locator('.kind-btn').nth(0).click(); await wait(900)
await p.locator('.deco-head .btn-primary').click(); await wait(2500)
console.log('sheets after deco', await p.locator('.sheet').count())
for (let i=0;i<4 && await p.locator('.sheet').count();i++){ await p.locator('.sheet-head .icon-btn').click().catch(()=>{}); await wait(600) }
console.log('sheets after closeAll', await p.locator('.sheet').count())
const el=p.locator('.hotspot[data-id="pet"]').first()
const bb=await el.boundingBox(); console.log('pet box', bb)
if(bb){ await p.mouse.move(bb.x+bb.width/2, bb.y+bb.height/2); await wait(300); await p.mouse.down(); await wait(90); await p.mouse.up(); await wait(700) }
console.log('pencil after tap', await p.locator('.ogh-pencil').count())
for(let i=0;i<3 && !(await p.locator('.ogh-pencil').count());i++){ await el.dispatchEvent('click').catch(()=>{}); await wait(700); console.log('try',i,'pencil',await p.locator('.ogh-pencil').count()) }
await p.screenshot({path:'/tmp/dry6.png'})
await b.close()
