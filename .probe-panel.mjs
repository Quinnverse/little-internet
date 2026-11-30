import { chromium } from 'playwright'
const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const p = await b.newPage({ viewport:{width:1440,height:900} })
await p.goto('http://localhost:5173/'); await p.locator('.arrival-card').waitFor({timeout:30000}); await p.waitForTimeout(600)
await p.locator('.arrival-link').first().click({noWaitAfter:true}); await p.locator('.setup').waitFor()
await p.getByRole('button',{name:/Try a demo home/i}).click(); await p.getByRole('button',{name:/The Book Nook/i}).click({force:true})
await p.locator('.home .scene canvas').waitFor({timeout:25000}); await p.waitForTimeout(2500)
await p.locator('.guide-go').click(); await p.waitForTimeout(1600)
const info = await p.evaluate(()=>{
  const sh=document.querySelector('.sheet'); const cr=sh.querySelector('.choice-row')
  const out={sheetClass:sh.className, sheetBg:getComputedStyle(sh).backgroundColor, color:getComputedStyle(sh).color,
    kids:[...sh.children].map(c=>c.tagName+'.'+c.className)}
  if(cr){ out.crCss={display:getComputedStyle(cr).display, gap:getComputedStyle(cr).gap}
    out.btns=[...cr.querySelectorAll('button')].slice(0,7).map(btn=>{const cs=getComputedStyle(btn); const r=btn.getBoundingClientRect();
      return {t:btn.textContent.slice(0,8), w:Math.round(r.width), h:Math.round(r.height), color:cs.color, bg:cs.backgroundColor, fs:cs.fontSize, ff:cs.fontFamily.slice(0,30), vis:cs.visibility, ov:cs.overflow, ws:cs.whiteSpace}}) }
  return out
})
console.log('SHEET', info.sheetClass, info.sheetBg, info.color); console.log('CR', JSON.stringify(info.crCss)); console.log('BTN0', JSON.stringify(info.btns&&info.btns[0]))
await p.screenshot({path:'.e2e-ui/panel-window.png'})
await b.close()
