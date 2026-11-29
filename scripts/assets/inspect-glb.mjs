// Prints what is inside a .glb or .gltf: triangles, skeleton, materials, textures and animation names.
//   node scripts/assets/inspect-glb.mjs path/to/model.glb [more files...]
import { NodeIO } from '@gltf-transform/core'
import { KHRMeshQuantization } from '@gltf-transform/extensions'

const io = new NodeIO().registerExtensions([KHRMeshQuantization])
for (const f of process.argv.slice(2)) {
  const root = (await io.read(f)).getRoot()
  const tris = root.listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0)
  const tex = root.listTextures().map((t) => `${t.getMimeType().replace('image/', '')} ${Math.round((t.getImage()?.length ?? 0) / 1024)}KB`).join(', ')
  console.log(`${f.split('/').pop()}: ${root.listMeshes().length} meshes, ${Math.round(tris)} tris, ${root.listSkins().length} skins (${root.listSkins()[0]?.listJoints().length ?? 0} joints), materials [${root.listMaterials().map((m) => m.getName()).join(', ')}], textures [${tex}]`)
  const anims = root.listAnimations().map((a) => a.getName())
  if (anims.length) console.log(`  ${anims.length} animations: ${anims.join(', ')}`)
}
