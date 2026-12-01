import { chromium } from 'playwright'
const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const ctx = await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true })
const p = await ctx.newPage()
p.on('console', m=>{ if(m.type()==='error') console.log('ERR', m.text().slice(0,120)) })
await p.goto('http://localhost:5173/'); await p.waitForTimeout(1200)
if (await p.locator('.arrival-plate input').count()) { await p.locator('.arrival-plate input').fill('Moon',{timeout:20000}); await p.locator('.arrival-door').click({timeout:20000}).catch(()=>{}) }
await p.locator('.home .scene canvas').waitFor({timeout:40000}); await p.waitForTimeout(2600)
await p.evaluate(()=>{ window.__ev=[]; const cv=document.querySelector('.scene canvas'); window.__cv=[]; if(cv){cv.addEventListener('pointerdown',e=>window.__cv.push('d'+e.pointerId),true); cv.addEventListener('pointerup',e=>window.__cv.push('u'+e.pointerId),true)} document.addEventListener('pointerdown',e=>window.__ev.push('pd:'+(e.target.closest?.('.hotspot')?.dataset.id||e.target.className)),true); document.addEventListener('click',e=>window.__ev.push('ck:'+(e.target.closest?.('.hotspot')?.dataset.id||e.target.className)),true) })
const dbox = await p.evaluate(()=>{ const el=document.querySelector('button.hotspot[data-id="diary"]'); if(!el) return 'none'; const r=el.getBoundingClientRect(); return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height), getComputedStyle(el).display] })
console.log('diary box', JSON.stringify(dbox))
await p.locator('.guide-go').click(); await p.waitForTimeout(1400)
console.log('after go#1 sheet', await p.locator('.sheet').count(), 'step', await p.locator('.guide-now').first().innerText().catch(()=>'-'))
// close the panel
await p.keyboard.press('Escape'); await p.waitForTimeout(900)
console.log('after esc sheet', await p.locator('.sheet').count(), 'step', await p.locator('.guide-now').first().innerText().catch(()=>'-'))
const t0=Date.now(); await p.locator('.guide-go').click()
for (let i=0;i<12;i++){ await p.waitForTimeout(800); const n=await p.locator('.sheet').count(); if(n){ console.log('opened after', Date.now()-t0,'ms'); break } }
console.log('canvas ev', JSON.stringify(await p.evaluate(()=>window.__cv)), 'nudge', await p.locator('.room-nudge').innerText().catch(()=>'-'))
console.log('final sheet', await p.locator('.sheet').count(), 'step', await p.locator('.guide-now').first().innerText().catch(()=>'-'))
await p.screenshot({path:'.e2e-ui/ph-diary.png'})
await b.close()
