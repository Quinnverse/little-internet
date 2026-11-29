// Packs the KayKit furniture the room uses into assets/models/kk_*.glb (CC0, Kay Lousberg), one self-contained file each with
// the shared texture inside. `node scripts/pack-models.mjs` then embeds them with the rest of the kit, so they travel inside
// the editor and in every exported room, exactly like the older models.
//
//   node scripts/assets/build-furniture.mjs <path-to>/KayKit-Furniture-Bits-1.0/addons/kaykit_furniture_bits/Assets/gltf
//
// The list is the registry's: every furniture asset in src/room3d/assets.ts whose file starts with kk_.
import { NodeIO } from '@gltf-transform/core'
import { dedup, prune } from '@gltf-transform/functions'
import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const SRC = process.argv[2]
if (!SRC) { console.error('usage: build-furniture.mjs <Assets/gltf directory>'); process.exit(2) }
const out = new URL('../../assets/models/', import.meta.url).pathname
mkdirSync(out, { recursive: true })

// Read the names from the registry source rather than keeping a second list that can drift.
const registry = readFileSync(new URL('../../src/room3d/assets.ts', import.meta.url), 'utf8')
const names = [...registry.matchAll(/file: '(kk_[a-zA-Z0-9_]+)'/g)].map((m) => m[1])
if (!names.length) throw new Error('no kk_ assets found in the registry')

const io = new NodeIO()
let total = 0
for (const name of names) {
  const from = join(SRC, `${name.slice(3)}.gltf`)
  const doc = await io.read(from)
  await doc.transform(dedup(), prune())
  const dest = join(out, `${name}.glb`)
  await io.write(dest, doc)
  const size = statSync(dest).size
  total += size
  console.log(`${name.padEnd(24)} ${(size / 1024).toFixed(1).padStart(6)} KB`)
}
console.log(`${names.length} furniture models, ${(total / 1024).toFixed(0)} KB before base64`)
