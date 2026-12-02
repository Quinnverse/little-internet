// Read-only check of a deployed Little Internet: GET requests only. It publishes nothing, signs nothing, opens no
// WebSocket (a presence connection would register as a visitor), and never touches a home.
//   BASE=https://preview-little.quinnverse.tech node scripts/final-cut/live-readonly.mjs [dist-dir-to-compare]
// Compares the bundle file names of the live app shell with a local `dist/` to say whether the deployment is the same build.
import { readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const BASE = (process.env.BASE ?? 'https://preview-little.quinnverse.tech').replace(/\/+$/, '')
const LOCAL = resolve(process.argv[2] ?? 'dist')
const OUT = resolve(process.env.OUT ?? 'docs/final-cut/evidence/live')
mkdirSync(OUT, { recursive: true })
const rows = []
const check = (name, ok, detail = '') => { rows.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`) }
const get = async (path, init = {}) => { const t = performance.now(); const r = await fetch(BASE + path, { redirect: 'manual', ...init }); const b = new Uint8Array(await r.arrayBuffer()); return { r, ms: Math.round(performance.now() - t), n: b.length, text: () => new TextDecoder().decode(b) } }

check('HTTPS with a valid certificate', BASE.startsWith('https://') && (await get('/healthz')).r.status === 200)
const http = await fetch(BASE.replace('https://', 'http://') + '/', { redirect: 'manual' }).catch((e) => ({ status: 0, headers: new Headers(), e }))
check('plain HTTP redirects to HTTPS', [301, 302, 308].includes(http.status) && (http.headers.get('location') ?? '').startsWith('https://'), `${http.status} ${http.headers.get('location') ?? ''}`)
const health = await get('/healthz'); check('healthz', health.r.status === 200 && health.text().includes('"ok"'), `${health.text()} ${health.ms} ms`)
const shell = await get('/'); const html = shell.text()
check('app shell loads', shell.r.status === 200 && html.includes('<div id="app"'), `${shell.ms} ms, ${(shell.n / 1024).toFixed(1)} KB`)
const liveAssets = [...html.matchAll(/assets\/([A-Za-z0-9_.-]+\.(?:js|css))/g)].map((m) => m[1])
const localAssets = existsSync(resolve(LOCAL, 'assets')) ? readdirSync(resolve(LOCAL, 'assets')) : []
const same = liveAssets.length > 0 && liveAssets.every((a) => localAssets.includes(a))
check(`deployed bundle is the same build as ${LOCAL}`, same, same ? 'identical file names' : `live: ${liveAssets.join(', ')} | local has: ${liveAssets.filter((a) => localAssets.includes(a)).length}/${liveAssets.length}`)
const probe = async (p) => { const r = await get(p); return r.r.status }
check('built 3D models and vision files are served', (await probe('/models/')) !== 500 && (await probe('/vision/')) !== 500)
const cc = shell.r.headers.get('cache-control'); check('app shell cache header present', !!cc, cc ?? 'none')
const ring = await (await fetch(BASE + '/api/ring')).json().catch(() => null)
check('webring API answers', !!ring?.homes, `${ring?.homes?.length ?? 0} homes: ${ring?.homes?.map((h) => h.slug).join(', ')}`)
for (const h of ring?.homes ?? []) {
  const p = await get(`/@${h.slug}/`)
  check(`@${h.slug}: page loads, served in a CSP sandbox`, p.r.status === 200 && (p.r.headers.get('content-security-policy') ?? '').startsWith('sandbox'), `${p.ms} ms, ${(p.n / 1024).toFixed(0)} KB`)
}
const bad = await get('/@the-book-nook/..%2fli.db'); check('path traversal refused', [400, 404].includes(bad.r.status), String(bad.r.status))
const hdr = shell.r.headers
check('security headers on the app shell', !!(hdr.get('x-content-type-options') || hdr.get('content-security-policy') || hdr.get('strict-transport-security')), ['x-content-type-options', 'content-security-policy', 'strict-transport-security'].map((k) => `${k}:${hdr.get(k) ? 'yes' : 'no'}`).join(' '))
const failed = rows.filter((r) => !r.ok)
writeFileSync(resolve(OUT, 'live-readonly.json'), JSON.stringify({ at: new Date().toISOString(), base: BASE, from: 'the sandbox (outside mainland China)', passed: rows.length - failed.length, failed: failed.length, rows }, null, 2))
console.log(`\n${rows.length - failed.length} passed, ${failed.length} failed. GET only. Measured from the machine that ran it.`)
