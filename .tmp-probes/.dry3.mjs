import { chromium } from 'playwright'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}})
p.on('pageerror',e=>console.log('ERR',String(e).slice(0,120)))
await p.goto('http://localhost:4610/'); await wait(2500)
await p.getByRole('button',{name:/Open the door/i}).first().click(); await wait(4200)
await p.locator('.bt-skip').click().catch(()=>{})
await p.getByRole('button',{name:/^Decorate/i}).first().click(); await wait(700)
await p.getByText('Rearrange the room',{exact:false}).first().click(); await wait(1500)
await p.locator('.deco-head .btn-primary').click(); await wait(2500)
const info = await p.evaluate(()=>{
  const el=document.querySelector('.hotspot[data-id="pet"]')
  const r=el.getBoundingClientRect()
  const x=r.x+r.width/2,y=r.y+r.height/2
  const at=document.elementFromPoint(x,y)
  return {rect:[r.x,r.y,r.width,r.height],at:at?.className+'|'+at?.tagName, stack:document.elementsFromPoint(x,y).slice(0,4).map(e=>e.tagName+'.'+e.className)}
})
console.log(info)
const {x,y}=await p.evaluate(()=>{const r=document.querySelector('.hotspot[data-id="pet"]').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})
await p.mouse.move(x,y); await wait(250); await p.mouse.down(); await wait(90); await p.mouse.up(); await wait(1000)
console.log('sheets', await p.locator('.sheet').count())
console.log('boo bubble?', await p.locator('.bt-say, .bt-bubble, .bt-name').count())
await p.screenshot({path:'/tmp/dry3.png'})
await b.close()
