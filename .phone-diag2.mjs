import { chromium } from 'playwright'
const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const ctx = await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true })
const p = await ctx.newPage()
await p.goto('http://localhost:5173/'); await p.waitForTimeout(1200)
if (await p.locator('.arrival-plate input').count()) { await p.locator('.arrival-plate input').fill('Moon',{timeout:20000}); await p.locator('.arrival-door').click({timeout:20000}).catch(()=>{}) }
await p.locator('.home .scene canvas').waitFor({timeout:40000}); await p.waitForTimeout(2800)
await p.screenshot({path:'.e2e-ui/ph-room.png'})
// finish window step, then open the diary through the card
await p.locator('.guide-go').click(); await p.waitForTimeout(1500)
await p.locator('.sheet .icon-btn').first().click().catch(()=>{}); await p.waitForTimeout(1200)
await p.locator('.guide-go').click(); await p.waitForTimeout(5200)
console.log('sheet', await p.locator('.sheet').count())
const info = await p.evaluate(()=>{
  const sh=document.querySelector('.sheet'); if(!sh) return null
  const rows=[...sh.querySelectorAll('.field, .kind, .row')].map(f=>{
    const lbl=f.querySelector('.field-label, span'); const ctl=f.querySelector('.seg, input, textarea, select')
    const fr=f.getBoundingClientRect(), lr=lbl&&lbl.getBoundingClientRect(), cr=ctl&&ctl.getBoundingClientRect()
    return {cls:f.className, w:Math.round(fr.width), h:Math.round(fr.height), lbl:lbl?lbl.textContent.trim().slice(0,10):null,
      lw:lr?Math.round(lr.width):null, lh:lr?Math.round(lr.height):null, ctl:ctl?ctl.tagName+'.'+ctl.className:null, cw:cr?Math.round(cr.width):null, ch:cr?Math.round(cr.height):null}
  })
  return {sheetW:Math.round(sh.getBoundingClientRect().width), rows}
})
console.log(JSON.stringify(info,null,1).slice(0,2600))
await p.screenshot({path:'.e2e-ui/ph-diary.png'})
await b.close()
