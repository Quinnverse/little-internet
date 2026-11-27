// Builds a real exported site from the demo home so the visitor experience can be opened in a browser
// on a static server, exactly as a published home would be. Run inside the dev container:
//   node scripts/fixture-site.mjs /tmp/visitor-site http://127.0.0.1:8899/
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { generateSite } from '../src/core/generate.ts'
import { demoCopy } from '../src/demo/homes.ts'

const out = process.argv[2] ?? '/tmp/visitor-site'
const base = process.argv[3] ?? 'http://127.0.0.1:8899/'
const files = generateSite(demoCopy('the-book-nook', base))
await rm(out, { recursive: true, force: true })
for (const [path, bytes] of files) {
  const full = join(out, path)
  await mkdir(dirname(full), { recursive: true })
  await writeFile(full, bytes)
}
console.log(`wrote ${files.size} files to ${out}`)
