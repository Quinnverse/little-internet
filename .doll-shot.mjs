import { chromium } from 'playwright'
const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const p = await b.newPage({ viewport:{width:1320,height:920} })
p.on('pageerror',e=>console.log('ERR',e.message.slice(0,200)))
await p.goto('http://localhost:5173/doll-lab.html')
await p.waitForFunction(()=>window.__ready===true,{timeout:60000})
await p.locator('.grid').screenshot({path:'.e2e-ui/doll.png'})
await b.close()
