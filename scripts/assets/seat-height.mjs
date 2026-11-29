// Finds the height of the surface you would sit on: the highest point of the model inside a window in front of its middle.
//   node scripts/assets/seat-height.mjs model.gltf [zFrom=0.0] [zTo=0.5] [halfWidth=0.3]
// Source units. The model faces +z, so "in front" is positive z. Only meaningful for an unquantized file.
import { NodeIO } from '@gltf-transform/core'
import { KHRMeshQuantization } from '@gltf-transform/extensions'
const [file, z0 = '0', z1 = '0.5', hw = '0.3'] = process.argv.slice(2)
const doc = await new NodeIO().registerExtensions([KHRMeshQuantization]).read(file)
let best = -Infinity
const ys = []
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const a = p.getAttribute('POSITION')
  const v = [0, 0, 0]
  for (let i = 0; i < a.getCount(); i++) {
    a.getElement(i, v)
    if (Math.abs(v[0]) <= Number(hw) && v[2] >= Number(z0) && v[2] <= Number(z1)) { best = Math.max(best, v[1]); ys.push(v[1]) }
  }
}
ys.sort((a, b) => a - b)
const hist = {}
for (const y of ys) { const k = y.toFixed(2); hist[k] = (hist[k] ?? 0) + 1 }
const top = Object.entries(hist).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k}(${n})`).join(' ')
console.log(`${file.split('/').pop()}: highest point in the seat window = ${best.toFixed(2)}; most common heights: ${top}`)
