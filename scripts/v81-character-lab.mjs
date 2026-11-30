// Renders the character candidates side by side in the room's light: front, three-quarter, side, back, and at sofa scale.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
const OUT = 'docs/v8.1/experience-review/character-lab'
mkdirSync(OUT, { recursive: true })
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 1260, height: 900 } })
p.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)))
await p.goto('http://localhost:5173/character-lab.html')
await p.waitForFunction(() => window.__ready, null, { timeout: 30000 }).catch(() => console.log('timeout'))
await p.waitForTimeout(500)
const figs = await p.locator('.grid figure').all()
for (const [i, fig] of figs.entries()) {
  const cap = await fig.locator('figcaption').textContent()
  const name = String(cap).replace(/[^\w\u4e00-\u9fa5]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60)
  await fig.screenshot({ path: join(OUT, `${String(i + 1).padStart(2, '0')}-${name}.png`) }).catch(() => {})
}
await p.screenshot({ path: resolve(join(OUT, 'grid.png')), fullPage: true })
await b.close()
console.log('done', figs.length)
