// Lists the mesh nodes of a .glb (name, triangle count, parent) so you can see what can be removed or swapped.
//   node scripts/assets/glb-nodes.mjs model.glb
import { NodeIO } from '@gltf-transform/core'
import { KHRMeshQuantization } from '@gltf-transform/extensions'
const root = (await new NodeIO().registerExtensions([KHRMeshQuantization]).read(process.argv[2])).getRoot()
for (const n of root.listNodes()) {
  const m = n.getMesh()
  if (!m) continue
  const tris = m.listPrimitives().reduce((a, p) => a + (p.getIndices()?.getCount() ?? 0) / 3, 0)
  console.log(`${n.getName().padEnd(26)} ${String(Math.round(tris)).padStart(5)} tris   parent: ${n.getParentNode()?.getName() ?? '(scene)'}`)
}
