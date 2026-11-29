// Where the bytes of a .glb's animations go: channels, keyframes and KB per animation.
//   node scripts/assets/anim-sizes.mjs model.glb
import { NodeIO } from '@gltf-transform/core'
import { KHRMeshQuantization } from '@gltf-transform/extensions'
const root = (await new NodeIO().registerExtensions([KHRMeshQuantization]).read(process.argv[2])).getRoot()
let all = 0
for (const a of root.listAnimations()) {
  let keys = 0, bytes = 0
  for (const s of a.listSamplers()) { keys += s.getInput().getCount(); bytes += s.getInput().getByteLength() + s.getOutput().getByteLength() }
  all += bytes
  const t = a.listSamplers()[0]?.getInput()
  const dur = t ? t.getMax([])[0] : 0
  console.log(a.getName().padEnd(12), 'channels', String(a.listChannels().length).padStart(3), 'keys', String(keys).padStart(6), 'sec', (dur ?? 0).toFixed(2).padStart(5), 'KB', String(Math.round(bytes / 1024)).padStart(4))
}
console.log('animation total KB', Math.round(all / 1024))
