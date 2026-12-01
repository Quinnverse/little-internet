import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await b.newPage({ viewport:{width:1440,height:900} })
await p.goto('http://localhost:4610/'); await p.waitForTimeout(2000)
await p.getByRole('button',{name:/Open the door|开门/i}).first().click().catch(()=>{}); await p.waitForTimeout(4000)
await p.locator('.bt-skip').click().catch(()=>{})
await p.getByRole('button',{name:/^Decorate|^装修/}).first().click(); await p.waitForTimeout(500)
await p.locator('text=Rearrange the room').first().click(); await p.waitForTimeout(1200)
console.log(await p.evaluate(()=>{const d=document.querySelector('.deco'); const cs=getComputedStyle(d); const html=document.documentElement; return {cls:d.className, bg:cs.backgroundImage.slice(0,60), bgc:cs.backgroundColor, op:cs.opacity, ink:getComputedStyle(html).getPropertyValue('--ink'), paper:getComputedStyle(html).getPropertyValue('--paper'), theme:html.dataset.theme||html.className}}))
await b.close()
