import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import preact from '@preact/preset-vite'
import { defineConfig, type Plugin } from 'vite'

const wasmDir = 'node_modules/@mediapipe/tasks-vision/wasm'

// The hash is read from the files MediaPipe actually ships. If they are absent (a checkout without
// `npm install`), fall back to the model bytes instead of crashing the dev server.
const sourceFiles = [
  ...(existsSync(wasmDir) ? readdirSync(wasmDir).map((name) => wasmDir + '/' + name) : []),
  'public/vision/hand_landmarker.task',
  'public/vision/face_landmarker.task',
].filter((file) => existsSync(file)).sort()
const digest = createHash('sha256')
for (const file of sourceFiles) digest.update(readFileSync(file))
const release = digest.digest('hex').slice(0, 16)

/**
 * Production builds serve the vision files from `vision/<release>/`. The release is a hash of the files'
 * content, so the URL changes exactly when the bytes do and the server can mark them `immutable`
 * (a returning visitor never even revalidates 11 MB). Dev keeps the plain `vision/` path.
 */
function hashedVision(): Plugin {
  let outDir = 'dist'
  return {
    name: 'li-hashed-vision',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir
    },
    closeBundle() {
      const out = outDir + '/vision'
      if (!existsSync(out)) return
      const target = out + '/' + release
      mkdirSync(target, { recursive: true })
      for (const name of readdirSync(out)) if (name !== release) renameSync(out + '/' + name, target + '/' + name)
    },
  }
}

/**
 * Dev always answers `/vision/wasm/*` with the real file, straight from node_modules.
 *
 * Two failures this removes, both observed on the owner's Mac:
 *   1. The wasm folder is gitignored. Without `npm run build:vendor`, Vite answered the loader URL with
 *      index.html (200, text/html). MediaPipe ran that HTML as a script, `self.ModuleFactory` stayed
 *      undefined, and the page said "Hand tracking could not start: ModuleFactory not set."
 *   2. A missing vision asset must be a clean 404, never the SPA shell — otherwise the engine silently
 *      "loads" the wrong bytes and the error points at the wrong thing.
 */
function devVision(): Plugin {
  const mime: Record<string, string> = {
    '.js': 'text/javascript; charset=utf-8',
    '.wasm': 'application/wasm',
    '.task': 'application/octet-stream',
    '.br': 'application/octet-stream',
  }
  return {
    name: 'li-dev-vision',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || '').split('?')[0]
        if (!url.startsWith('/vision/')) return next()
        const clean = normalize(decodeURIComponent(url)).replace(/^\/+/, '')
        if (clean.split('/').some((part) => part === '..')) {
          res.statusCode = 400
          res.end('bad path')
          return
        }
        // wasm always comes from the package (so it works even before the copy step); models from public/.
        const source = clean.startsWith('vision/wasm/')
          ? join(wasmDir, clean.slice('vision/wasm/'.length))
          : join(server.config.publicDir, clean)
        if (!existsSync(source) || !statSync(source).isFile()) {
          res.statusCode = 404
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end(`vision asset not found: ${url}\nRun: npm run build:vendor`)
          return
        }
        res.statusCode = 200
        res.setHeader('Content-Type', mime[extname(source)] || 'application/octet-stream')
        res.setHeader('Cache-Control', 'no-cache')
        createReadStream(source).pipe(res)
      })
    },
  }
}

export default defineConfig(({ command }) => ({
  define: {
    __VISION_RELEASE__: JSON.stringify(release),
    __VISION_BASE__: JSON.stringify(command === 'build' ? `vision/${release}/` : 'vision/'),
  },
  // Relative base so the editor works from any path on any static host.
  base: './',
  plugins: [preact(), hashedVision(), devVision()],
  // Dev-only: let the app talk to the real presence server (`node server/index.ts`, PORT=8787)
  // from the Vite origin, so a recording can show two people in the same room without
  // serving a production build. Preview/static builds are unaffected.
  // `'/api'` is proxied too, so a dev session can publish a real site and open the printed address on
  // the same origin the recording uses. Without it, "Publish" answers 404 from Vite and the address
  // it prints points at a page that does not exist.
  server: { proxy: { '/presence': { target: 'http://localhost:8787', ws: true, changeOrigin: true }, '/api': { target: 'http://localhost:8787', changeOrigin: true } } },
  // The recorded build talks to the same server: a preview of `dist` with the presence socket proxied.
  preview: { proxy: { '/presence': { target: 'http://localhost:8787', ws: true, changeOrigin: true } } },
}))
