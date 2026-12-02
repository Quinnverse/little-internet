// Title, Kiro and end cards for the film, rendered from HTML with Playwright (no GPU needed).
// The Kiro card shows real files from this repository, read when the card is rendered: the requirement, the task
// list, the stat of the commit that implemented it, the test run, and a screenshot of the resulting page.
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { ROOT, WORK, lineText } from './rec.mjs'

const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const read = (p) => (existsSync(resolve(ROOT, p)) ? readFileSync(resolve(ROOT, p), 'utf8') : '')
const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim() } catch { return '' } }

const BASECSS = `
*{box-sizing:border-box}body{margin:0;width:1280px;height:720px;overflow:hidden;background:#070a1e;color:#f3e9d2;font-family:Georgia,'Times New Roman',serif;position:relative}
body::before{content:"";position:absolute;inset:0;background:radial-gradient(60% 46% at 14% 6%,rgba(112,88,214,.30),transparent 70%),radial-gradient(54% 42% at 90% 18%,rgba(232,200,114,.14),transparent 72%),radial-gradient(90% 60% at 50% 112%,rgba(60,92,190,.30),transparent 70%)}
.cap{position:absolute;left:50%;bottom:30px;transform:translateX(-50%);max-width:900px;padding:10px 18px;border-radius:10px;background:rgba(10,12,24,.74);font:500 19px/1.4 Georgia,serif;text-align:center;color:#fbf3e0}
.k{font:600 12px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.34em;text-transform:uppercase;color:#c8a878}
.star{display:block;width:34px;height:34px;margin:0 auto 22px;filter:drop-shadow(0 0 12px rgba(232,200,114,.7))}
`
const STAR = `<svg class="star" viewBox="0 0 24 24"><path d="M12 1.4l2.2 7.4 7.4 2.2-7.4 2.2L12 20.6l-2.2-7.4L2.4 11l7.4-2.2z" fill="#e8c872"/></svg>`
const cap = (id) => `<div class="cap">${esc(lineText(id))}</div>`

function titleCard() {
  return `<style>${BASECSS}
  .c{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:0 90px 70px}
  h1{font-size:54px;line-height:1.14;margin:18px 0 20px;font-weight:600}
  p.s{font:20px/1.6 ui-sans-serif,system-ui,sans-serif;color:#cfc3ac;margin:0}
  .b{margin-top:34px;display:flex;gap:14px;justify-content:center}
  .b span{font:700 11px/1 Verdana,sans-serif;text-transform:uppercase;color:#fff;padding:9px 12px;border:2px outset #c0c0c0;background:linear-gradient(#3b3bb0,#121260)}
  </style><div class="c"><div>${STAR}<div class="k">Little Internet · Kiroween 2026 · Resurrection</div>
  <h1>The internet used to feel like a place.</h1>
  <p class="s">GeoCities, brought back as a home you can walk into, decorate by hand, and truly own.</p>
  <div class="b"><span>Under construction</span><span>Sign my guestbook</span><span>Webring</span><span>88×31</span></div></div></div>${cap('n00')}`
}

function endCard() {
  return `<style>${BASECSS}
  .c{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:0 90px 60px}
  h1{font-size:62px;margin:14px 0 14px;font-weight:600}
  p{font:20px/1.6 ui-sans-serif,system-ui,sans-serif;color:#d9c9ae;margin:0 0 26px}
  q{display:block;font:italic 24px/1.5 Georgia,serif;color:#f3e2c6;max-width:760px;margin:0 auto}
  .f{margin-top:34px;font:600 11px/1.9 ui-sans-serif,system-ui,sans-serif;letter-spacing:.24em;text-transform:uppercase;color:#a08d74}
  .f small{display:block;letter-spacing:.06em;text-transform:none;font-weight:400;color:#8c7e6a}
  </style><div class="c"><div>${STAR}<h1>Little Internet</h1><p>A home, a journal, and a homepage that belong to you.</p>
  <q>The internet used to feel like a place.<br>Let’s make it ours again.</q>
  <div class="f">Spec-first, built with Kiro<small>Narration is a synthetic voice (Piper, “Alba”, CC BY 4.0, University of Edinburgh CSTR). Music is generated in code.</small></div></div></div>${cap('n10')}`
}

function kiroCard(shotDataUri) {
  const sha = process.env.KIRO_COMMIT ?? '3f78353'
  const req = 'Requirement 2' + (read('.kiro/specs/starry-cabinet/requirements.md').split('### Requirement 2')[1]?.split('### Requirement 3')[0]?.split('\n').filter((l) => l.trim()).slice(0, 6).join('\n') ?? '')
  const tasks = read('.kiro/specs/starry-cabinet/tasks.md').split('\n').filter((l) => /^- \[[ x]\]/.test(l)).slice(0, 9).join('\n')
  const stat = git('show', '--stat', '--format=%h %s', sha).split('\n').filter(Boolean).slice(0, 12).join('\n')
  const test = read('docs/final-cut/evidence/kiro/test-run.txt').split('\n').filter((l) => /✓|passed|Tests|Test Files/.test(l)).slice(0, 10).join('\n')
  const col = (n, h, body) => `<div class="col"><div class="n">${n}</div><h3>${h}</h3><pre>${esc(body)}</pre></div>`
  return `<style>${BASECSS}
  body{background:#0b0c10}body::before{display:none}
  .w{position:absolute;inset:0;padding:30px 40px}
  h1{font:600 25px/1.2 Georgia,serif;margin:6px 0 4px;color:#f2ecdd}
  .sub{font:12px/1.5 ui-sans-serif,system-ui,sans-serif;color:#8590a8;margin:0 0 16px}
  .cols{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:12px}
  .col{background:#111319;border:1px solid #1d2130;border-radius:8px;padding:12px 13px;height:440px;overflow:hidden;position:relative}
  .col .n{font:700 11px/1 ui-sans-serif,system-ui,sans-serif;color:#c9a36a;letter-spacing:.16em}
  .col h3{font:600 14px/1.3 Georgia,serif;margin:6px 0 8px;color:#e8dfc8}
  pre{margin:0;white-space:pre-wrap;word-break:break-word;font:10.4px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:#aab1c2}
  .col img{width:100%;border-radius:4px;border:1px solid #2a3050;display:block}
  .arrow{position:absolute;color:#c9a36a}
  </style><div class="w"><div class="k">Kiro · real files from the repository, not a mock</div>
  <h1>One real task: the Starry Cabinet style</h1>
  <p class="sub">Kiro Web session, 2026-12-02 · commit ${esc(sha)} · the session transcript is held in the owner’s Kiro account, not in this repo · not a Kiro IDE recording</p>
  <div class="cols">
  ${col('1 · REQUIREMENT', '.kiro/specs/starry-cabinet/requirements.md', req)}
  ${col('2 · KIRO’S TASKS, THEN TESTS', 'tasks.md and tests/starry-style.test.ts', tasks + '\n\n' + test)}
  ${col('3 · THE CODE IT CHANGED', `git show --stat ${sha}`, stat)}
  <div class="col"><div class="n">4 · THE PAGE</div><h3>Rowan’s published site</h3>${shotDataUri ? `<img src="${shotDataUri}">` : '<pre>(screenshot not found)</pre>'}</div>
  </div></div>${cap('n09')}`
}

/** Render the three cards; returns { title, kiro, end } PNG paths. */
export async function makeCards() {
  const out = resolve(WORK, 'cards'); mkdirSync(out, { recursive: true })
  const shotPath = resolve(ROOT, 'docs/final-cut/screens/site-desktop-1440.png')
  const shot = existsSync(shotPath) ? 'data:image/png;base64,' + readFileSync(shotPath).toString('base64') : ''
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const res = {}
  for (const [name, html] of [['title', titleCard()], ['kiro', kiroCard(shot)], ['end', endCard()]]) {
    await page.setContent(`<!doctype html><meta charset="utf-8">${html}`)
    // the page screenshot in the Kiro card is tall: show its top, which is the part with the page itself
    await page.evaluate(() => { const i = document.querySelector('.col img'); if (i) i.style.cssText = 'width:100%;height:auto;margin-top:2px' })
    res[name] = resolve(out, name + '.png')
    await page.screenshot({ path: res[name] })
  }
  await browser.close()
  return res
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(await makeCards())
