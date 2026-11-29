// Builds the people for the home and the outdoor places from the KayKit Adventurers pack (CC0, Kay Lousberg).
//
//   node scripts/assets/build-people.mjs <path-to>/KayKit-Character-Pack-Adventures-1.0/addons/kaykit_character_pack_adventures/Characters/gltf
//
// What it does to each character: removes every weapon, shield and tool (they hang on the hand slots), the hat or helmet and the
// cape, so the person is dressed for home rather than for a dungeon; keeps only the animations the game actually plays, under
// short names; and writes one small .glb per person into public/people/. The skeleton is kept whole, so every person plays
// every animation. The hand slots stay, so a mug or a book can be attached in code.
//
// The output is committed (it is small); the source pack is not.
import { NodeIO } from '@gltf-transform/core'
import { dedup, prune, quantize, resample } from '@gltf-transform/functions'
import { KHRMeshQuantization } from '@gltf-transform/extensions'
import { mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const SRC = process.argv[2]
if (!SRC) { console.error('usage: build-people.mjs <Characters/gltf directory>'); process.exit(2) }
const OUT = new URL('../../public/people/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })

// People to build. Names are what the game calls them.
const PEOPLE = [
  ['Rogue', 'rogue'], ['Rogue_Hooded', 'hooded'], ['Mage', 'mage'], ['Knight', 'knight'], ['Barbarian', 'barbarian'],
]

// Source animation name -> the name the game uses. Everything not listed is dropped.
const KEEP = {
  Idle: 'idle', Unarmed_Idle: 'stand',
  Walking_A: 'walk', Walking_B: 'stroll', Running_A: 'run',
  Sit_Chair_Down: 'sit-down', Sit_Chair_Idle: 'sit', Sit_Chair_StandUp: 'sit-up',
  Sit_Floor_Down: 'floor-down', Sit_Floor_Idle: 'floor', Sit_Floor_StandUp: 'floor-up',
  Lie_Down: 'lie-down', Lie_Idle: 'lie', Lie_StandUp: 'lie-up',
  Interact: 'interact', PickUp: 'pickup', Use_Item: 'use', Cheer: 'cheer', Throw: 'throw', Spellcasting: 'cast', Spellcast_Raise: 'raise',
}

// Meshes that are gear, not the person: anything parented to a hand slot, a hat or helmet, and a cape.
const isGear = (node) => {
  const parent = node.getParentNode()?.getName() ?? ''
  const name = node.getName()
  return parent.startsWith('handslot') || parent === 'head' || /cape$/i.test(name) || /(hat|helmet)$/i.test(name)
}

const io = new NodeIO()
io.registerExtensions([KHRMeshQuantization])
const load = (file) => io.read(join(SRC, `${file}.glb`))
/** Removes an animation completely. Disposing only the Animation leaves its samplers, channels and keyframe data in the file. */
const drop = (anim) => {
  for (const ch of anim.listChannels()) ch.dispose()
  for (const sm of anim.listSamplers()) sm.dispose()
  anim.dispose()
}
const kb = (n) => `${(n / 1024).toFixed(0)} KB`
let total = 0

// 1. One animation file. Every person has the same 41-bone skeleton (checked with joint-names.mjs), so the animations are
//    stored once, from the first person, with the meshes and the skin taken out.
{
  const doc = await load(PEOPLE[0][0])
  const root = doc.getRoot()
  for (const anim of root.listAnimations()) {
    const to = KEEP[anim.getName()]
    if (!to) { drop(anim); continue }
    anim.setName(to)
  }
  for (const node of root.listNodes()) if (node.getMesh()) node.setMesh(null)
  for (const node of root.listNodes()) if (node.getSkin()) node.setSkin(null)
  await doc.transform(resample(), prune(), dedup(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }))
  const out = join(OUT, 'animations.glb')
  await io.write(out, doc)
  const size = statSync(out).size
  total += size
  console.log(`animations  ${kb(size).padStart(7)}  ${root.listAnimations().length} animations, shared by everyone`)
}

// 2. One small file per person: the body, head and limbs on the skeleton, no gear, no animations.
for (const [file, name] of PEOPLE) {
  const doc = await load(file)
  const root = doc.getRoot()
  const removed = []
  for (const node of root.listNodes()) {
    if (node.getMesh() && isGear(node)) {
      removed.push(node.getName())
      node.setMesh(null)
    }
  }
  for (const anim of root.listAnimations()) drop(anim)
  await doc.transform(prune(), dedup(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }))
  const out = join(OUT, `${name}.glb`)
  await io.write(out, doc)
  const size = statSync(out).size
  total += size
  console.log(`${name.padEnd(11)} ${kb(size).padStart(7)}  removed ${removed.length} gear meshes`)
}
console.log(`total ${kb(total)} for ${PEOPLE.length} people and ${Object.keys(KEEP).length} animations`)
