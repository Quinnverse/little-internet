import { chromium } from 'playwright'
const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const p = await b.newPage({ viewport:{width:1440,height:900} })
await p.goto('http://localhost:5173/'); await p.locator('.arrival-card').waitFor({timeout:30000}); await p.waitForTimeout(600)
await p.locator('.arrival-link').first().click({noWaitAfter:true}); await p.locator('.setup').waitFor()
await p.getByRole('button',{name:/Try a demo home/i}).click(); await p.getByRole('button',{name:/The Book Nook/i}).click({force:true})
await p.locator('.home .scene canvas').waitFor({timeout:25000}); await p.waitForTimeout(2800)
// walk toward the camera: tap a floor tile in front of the desk
const c = await p.locator('.home .scene canvas').boundingBox()
await p.mouse.move(c.x+c.width*0.42, c.y+c.height*0.72, {steps:10}); await p.waitForTimeout(200)
await p.mouse.down(); await p.waitForTimeout(80); await p.mouse.up(); await p.waitForTimeout(2600)
await p.screenshot({path:'.e2e-ui/avatar-room2.png'})
await b.close()
