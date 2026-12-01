import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
const b = await chromium.launch(); const p = await b.newPage()
await p.goto('about:blank')
const b64 = await p.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 720; c.height = 1280
  const g = c.getContext('2d')
  const stream = c.captureStream(30)
  const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 2_500_000 })
  const chunks = []; rec.ondataavailable = e => chunks.push(e.data)
  const done = new Promise(r => rec.onstop = r)
  rec.start()
  const t0 = performance.now()
  await new Promise(res => {
    const loop = () => {
      const t = (performance.now() - t0) / 1000
      const grd = g.createLinearGradient(0, 0, 0, 1280)
      grd.addColorStop(0, '#2a1c3f'); grd.addColorStop(.55, '#6b3f52'); grd.addColorStop(1, '#e2a06a')
      g.fillStyle = grd; g.fillRect(0, 0, 720, 1280)
      for (let i = 0; i < 40; i++) {
        const x = (i * 97 + t * 26) % 720, y = 120 + ((i * 173) % 1000)
        g.globalAlpha = .25 + .55 * Math.abs(Math.sin(t + i))
        g.fillStyle = '#ffe9c0'; g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill()
      }
      g.globalAlpha = 1
      g.fillStyle = '#fff6e6'; g.font = '600 44px ui-sans-serif, system-ui'; g.textAlign = 'center'
      g.fillText('the first night', 360, 610)
      g.font = '400 24px ui-sans-serif'; g.globalAlpha = .8
      g.fillText('shot on a phone, kept here', 360, 660); g.globalAlpha = 1
      if (t < 6.4) requestAnimationFrame(loop); else res()
    }
    loop()
  })
  rec.stop(); await done
  const buf = await new Blob(chunks, { type: 'video/webm' }).arrayBuffer()
  let s = ''; const u = new Uint8Array(buf)
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192))
  return btoa(s)
})
writeFileSync('/tmp/clip.webm', Buffer.from(b64, 'base64'))
console.log('bytes', Buffer.from(b64, 'base64').length)
await b.close()
