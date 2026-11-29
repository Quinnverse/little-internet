// Bounding box, origin and triangle count of each model: width x height x depth and where its origin sits inside the box.
//   node scripts/assets/bounds.mjs a.gltf b.glb ...
// Works on unquantized files (metres as authored); a quantized file reports its stored integer range instead.
import { NodeIO } from '@gltf-transform/core'
import { KHRMeshQuantization } from '@gltf-transform/extensions'
import { getBounds } from '@gltf-transform/functions'
const io = new NodeIO().registerExtensions([KHRMeshQuantization])
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f)
  const b = getBounds(doc.getRoot().listScenes()[0])
  const [w, h, d] = [0, 1, 2].map((i) => b.max[i] - b.min[i])
  const tris = doc.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((c, p) => c + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0)
  const f2 = (n) => n.toFixed(2).padStart(6)
  console.log(`${f.split('/').pop().padEnd(34)} w${f2(w)} h${f2(h)} d${f2(d)}  min(${b.min.map((n) => n.toFixed(2)).join(',')})  max(${b.max.map((n) => n.toFixed(2)).join(',')})  ${Math.round(tris)} tris`)
}
