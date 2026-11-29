// Prints a hash of a .glb's joint names (in order) and its count, to check that two characters share one skeleton.
//   node scripts/assets/joint-names.mjs a.glb b.glb ...
import { createHash } from 'node:crypto'
import { NodeIO } from '@gltf-transform/core'
import { KHRMeshQuantization } from '@gltf-transform/extensions'
const io = new NodeIO().registerExtensions([KHRMeshQuantization])
for (const f of process.argv.slice(2)) {
  const joints = (await io.read(f)).getRoot().listSkins()[0].listJoints().map((j) => j.getName())
  console.log(f.split('/').pop().padEnd(16), joints.length, createHash('sha1').update(joints.join('|')).digest('hex').slice(0, 10), joints.slice(0, 4).join(','))
}
