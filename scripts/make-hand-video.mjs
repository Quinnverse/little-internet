// Turns a still photo of hands into the MJPEG file Chrome plays as a fake webcam, so the gesture guide can be
// checked against real MediaPipe detections instead of a rolling test pattern.
// Usage: node scripts/make-hand-video.mjs <photo.jpg> <out.mjpeg> [frames]
// The photo used for the guide check is MediaPipe's own sample (Apache-2.0):
//   curl -o /tmp/hands.jpg https://storage.googleapis.com/mediapipe-tasks/hand_landmarker/woman_hands.jpg
//   node scripts/make-hand-video.mjs /tmp/hands.jpg /tmp/hand.mjpeg
// then: node scripts/check-guide-live.mjs http://127.0.0.1:14222 /tmp/hand.mjpeg
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [photo, out = 'scripts/hand.mjpeg', framesArg = '36'] = process.argv.slice(2)
if (!photo) throw new Error('usage: node scripts/make-hand-video.mjs <photo.jpg> <out.mjpeg> [frames]')

const b64 = readFileSync(photo).toString('base64')
const frames = Number(framesArg)

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
const jpegs = await page.evaluate(
  async ({ src, n }) => {
    const img = new Image()
    img.src = src
    await img.decode()
    const w = 640
    const h = 480
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const g = canvas.getContext('2d')
    // Cover-fit, centred: keep the hands as large as the frame allows.
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight)
    const dw = img.naturalWidth * scale
    const dh = img.naturalHeight * scale
    const out = []
    for (let i = 0; i < n; i++) {
      g.fillStyle = '#000'
      g.fillRect(0, 0, w, h)
      g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
      out.push(canvas.toDataURL('image/jpeg', 0.92).split(',')[1])
    }
    return out
  },
  { src: `data:image/jpeg;base64,${b64}`, n: frames },
)
await browser.close()

writeFileSync(out, Buffer.concat(jpegs.map((s) => Buffer.from(s, 'base64'))))
console.log(`${out}: ${frames} frames, ${(readFileSync(out).length / 1024).toFixed(0)} kB`)
