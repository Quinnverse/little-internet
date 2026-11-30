// Copies the MediaPipe WebAssembly files next to the app so hand tracking runs from this site only
// (no CDN, no third-party request). The model file itself is committed in public/vision/.
//
// Why this is a predev/postinstall step as well as a build step: the wasm folder is gitignored (28 MB),
// and the dev server used to answer `/vision/wasm/vision_wasm_internal.js` with index.html (200, text/html)
// because the file was simply absent. MediaPipe evaluated that HTML as a script, never got `ModuleFactory`,
// and the owner saw "Hand tracking could not start: ModuleFactory not set." on a fresh checkout.
// Making the copy happen before `vite` starts removes that state entirely.
import { brotliCompressSync, constants } from 'node:zlib'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const from = 'node_modules/@mediapipe/tasks-vision/wasm'
const to = 'public/vision/wasm'
const required = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']

if (!existsSync(from)) {
  console.error(`copy-vision: ${from} is missing. Run "npm install" first.`)
  process.exit(1)
}
mkdirSync(to, { recursive: true })

const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const same = (a, b) => existsSync(b) && statSync(a).size === statSync(b).size && sha(a) === sha(b)

let copied = 0
for (const file of readdirSync(from)) {
  const src = `${from}/${file}`
  const dst = `${to}/${file}`
  if (same(src, dst)) continue
  copyFileSync(src, dst)
  copied++
  if (file.endsWith('.wasm')) {
    writeFileSync(dst + '.br', brotliCompressSync(readFileSync(src), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }))
  }
}

// Verify: the two files MediaPipe actually executes/downloads, and that they are not HTML.
let bad = null
for (const file of required) {
  const path = `${to}/${file}`
  if (!existsSync(path) || statSync(path).size === 0) bad = `${file} is missing`
  else if (file.endsWith('.js') && readFileSync(path, 'utf8').slice(0, 200).toLowerCase().includes('<!doctype')) bad = `${file} is HTML, not the wasm loader`
  else if (file.endsWith('.wasm') && !readFileSync(path).subarray(0, 4).equals(Buffer.from([0x00, 0x61, 0x73, 0x6d]))) bad = `${file} is not a wasm binary`
}
if (bad) {
  console.error(`copy-vision: ${bad}. Hand tracking would fail with "ModuleFactory not set".`)
  process.exit(1)
}

console.log(`vision ready: ${to} (${copied ? `${copied} file(s) updated` : 'already up to date'})`)
