// Where the bytes of a .glb go: biggest accessors first, with what uses them.
//   node scripts/assets/glb-bytes.mjs model.glb
import { NodeIO } from '@gltf-transform/core'
import { KHRMeshQuantization } from '@gltf-transform/extensions'
const doc = await new NodeIO().registerExtensions([KHRMeshQuantization]).read(process.argv[2])
const root = doc.getRoot()
const rows = root.listAccessors().map((a) => ({ bytes: a.getByteLength(), type: a.getType(), n: a.getCount(), comp: a.getComponentType(), users: a.listParents().map((p) => p.propertyType).filter((t) => t !== 'Root').join('+') }))
rows.sort((x, y) => y.bytes - x.bytes)
let total = 0
for (const r of rows) total += r.bytes
console.log('accessors', rows.length, 'total KB', Math.round(total / 1024))
for (const r of rows.slice(0, 8)) console.log(String(Math.round(r.bytes / 1024)).padStart(6), 'KB', r.type.padEnd(6), 'count', String(r.n).padStart(6), 'comp', r.comp, r.users)
console.log('textures KB', root.listTextures().reduce((a, t) => a + (t.getImage()?.length ?? 0) / 1024, 0).toFixed(0))
