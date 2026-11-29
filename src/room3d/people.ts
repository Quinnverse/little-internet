import * as THREE from 'three'
import { INDOOR_K, PERSON_SOURCE_HEIGHT } from './assets.ts'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

/**
 * The people. Each one is a small body on a shared 41-bone skeleton (about 160 KB), and everyone plays the same set of
 * animations from one file (about 780 KB). Both are fetched once, the first time a person is needed, and every person on
 * screen shares them: nothing here is part of the first screen's download.
 *
 * Models are KayKit Adventurers (Kay Lousberg, CC0), with weapons, hats and capes removed and the animations cut down to
 * the ones the game plays; see scripts/assets/build-people.mjs and docs/LICENSES.md.
 */
export type PersonId = 'rogue' | 'hooded' | 'mage' | 'knight' | 'barbarian'
export type Move = 'idle' | 'walk' | 'run' | 'sit-down' | 'sit' | 'sit-up' | 'floor-down' | 'floor' | 'floor-up' | 'lie-down' | 'lie' | 'lie-up' | 'interact' | 'pickup' | 'use' | 'cheer' | 'throw' | 'cast' | 'raise' | 'stand' | 'stroll'

export type Person = { scene: THREE.Group; clips: Map<string, THREE.AnimationClip> }

const base = () => `${(import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}people/`
const loader = new GLTFLoader()
const bodies = new Map<PersonId, Promise<THREE.Group>>()
let anims: Promise<Map<string, THREE.AnimationClip>> | null = null

const fetchGltf = (url: string) => new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((res, rej) => loader.load(url, res, undefined, rej))

/** The shared animations. A failed load is forgotten, so the next call tries again. */
export function loadAnimations(): Promise<Map<string, THREE.AnimationClip>> {
  anims ??= fetchGltf(`${base()}animations.glb`)
    .then((g) => new Map(g.animations.map((a) => [a.name, a])))
    .catch((e) => { anims = null; throw e })
  return anims
}

function loadBody(id: PersonId): Promise<THREE.Group> {
  let p = bodies.get(id)
  if (!p) {
    p = fetchGltf(`${base()}${id}.glb`).then((g) => g.scene).catch((e) => { bodies.delete(id); throw e })
    bodies.set(id, p)
  }
  return p
}

/** A person of their own: the body is cloned (its own skeleton), geometry and textures are shared. */
export async function loadPerson(id: PersonId): Promise<Person> {
  const [body, clips] = await Promise.all([loadBody(id), loadAnimations()])
  const scene = clone(body) as THREE.Group
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) { m.castShadow = true; m.frustumCulled = false }
  })
  return { scene, clips }
}

/** How tall the people are meant to stand, in the units of the home and the places. */
export const PERSON_HEIGHT = 1.25

/** Scale that makes a loaded person `PERSON_HEIGHT` tall, measured on the model itself (not assumed). */
export function fitScale(scene: THREE.Object3D, height = PERSON_HEIGHT): number {
  const b = skinnedBounds(scene)
  return b && b.max.y > b.min.y ? height / (b.max.y - b.min.y) : 1
}

/**
 * The bounds of the person as they are posed right now. `Box3.setFromObject` uses the mesh's static bounds, which for a
 * skinned mesh are the bind pose and do not follow the bones, so the real feet and head are found from the posed geometry.
 */
export function skinnedBounds(scene: THREE.Object3D): THREE.Box3 | null {
  scene.updateMatrixWorld(true)
  const box = new THREE.Box3()
  const v = new THREE.Vector3()
  let any = false
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh) return
    m.skeleton.update()
    const pos = m.geometry.getAttribute('position')
    for (let i = 0; i < pos.count; i += 3) {
      m.getVertexPosition(i, v)
      v.applyMatrix4(m.matrixWorld)
      box.expandByPoint(v)
      any = true
    }
  })
  return any ? box : null
}

/** Indoors, a person is scaled by the same factor as the furniture, so they fit each other (see INDOOR_K in assets.ts). */
export const ROOM_PERSON_HEIGHT = PERSON_SOURCE_HEIGHT * INDOOR_K

/** What the body is doing, as far as picking an animation is concerned. */
export type Doing = { moving: boolean; fast: boolean; pose: 'stand' | 'sit' | 'wave' | 'getup'; reduceMotion: boolean }

/**
 * Which animation to play. Sitting is two parts: `sit-down` once, then the `sit` loop. `sitFor` is how long the body has
 * been sitting, in seconds, and `sitDownLength` how long the sit-down clip is; the loop takes over when it has played.
 */
export function chooseMove(d: Doing, sitFor: number, sitDownLength: number): Move {
  if (d.moving) return d.fast && !d.reduceMotion ? 'run' : 'walk'
  if (d.pose === 'sit') return sitFor >= sitDownLength ? 'sit' : 'sit-down'
  if (d.pose === 'getup') return 'sit-up'
  if (d.pose === 'wave') return 'cheer'
  return 'idle'
}
