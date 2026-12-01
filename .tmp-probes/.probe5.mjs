import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await b.newPage({ viewport:{width:1440,height:900}, deviceScaleFactor:2 })
await p.goto('http://localhost:4610/'); await p.waitForTimeout(2000)
await p.getByRole('button',{name:/Open the door|开门/i}).first().click().catch(()=>{}); await p.waitForTimeout(4000)
await p.locator('.bt-skip').click().catch(()=>{})
await p.getByRole('button',{name:/^Decorate|^装修/}).first().click(); await p.waitForTimeout(500)
await p.locator('text=Rearrange the room').first().click(); await p.waitForTimeout(1400)
const info = await p.evaluate(()=>{
  const d=document.querySelector('.deco'); let a=d, chain=[]
  while(a && a!==document.body){ const cs=getComputedStyle(a); chain.push([a.className||a.tagName, cs.opacity, cs.filter, cs.mixBlendMode, cs.backdropFilter]); a=a.parentElement }
  return chain
})
console.log(JSON.stringify(info,null,1))
await p.locator('.deco').screenshot({ path: '/tmp/deco-only.png' })
await b.close()
