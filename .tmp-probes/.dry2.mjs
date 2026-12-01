import { chromium } from 'playwright'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}})
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)))
await p.goto('http://localhost:4610/'); await wait(2500)
await p.getByRole('button',{name:/Open the door/i}).first().click(); await wait(4200)
await p.locator('.bt-skip').click().catch(()=>{})
const box = await p.evaluate(()=>{const el=document.querySelector('.hotspot[data-id="pet"]');const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})
await p.mouse.move(box.x,box.y); await wait(250); await p.mouse.down(); await wait(90); await p.mouse.up(); await wait(700)
console.log('after tap sheets', await p.locator('.sheet').count())
for(let i=0;i<3 && !(await p.locator('.sheet').count());i++){
  await p.evaluate(()=>document.querySelector('.hotspot[data-id="pet"]')?.click()); await wait(700)
  console.log('try',i,'sheets',await p.locator('.sheet').count())
}
console.log('title', (await p.locator('.sheet-head h2').textContent().catch(()=>'-')))
console.log('pencil', await p.locator('.ogh-pencil').count())
await p.screenshot({path:'/tmp/boo-open.png'})
console.log(JSON.stringify({errs}))
await b.close()
