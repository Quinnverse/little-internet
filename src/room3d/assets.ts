import type { DecorKind } from '../core/room.ts'

/**
 * The asset registry: one place that says what every model is, where it came from, how big it is, where its origin sits, and
 * where a person sits or stands to use it. The room and the places ask here instead of carrying numbers of their own, so a
 * model can be swapped by editing its entry and nothing a player has saved changes: saved homes only ever store the `kind`
 * (`armchair`, `floorlamp`...), never a model name.
 *
 * Sizes and anchors are in the model's own units (KayKit's: a person is about 2.24 tall and an armchair 1.22), measured with
 * scripts/assets/bounds.mjs. They are turned into room metres by `INDOOR_K`, the one number shared by people and furniture so
 * that they fit each other: a person sits into the chair at any scale because both are scaled by the same factor.
 */

export type Licence = 'CC0-1.0' | 'original'
export type Source = { pack: string; author: string; licence: Licence; url: string }
/** A point in a model's own units, origin at the middle of its floor, facing +z. */
export type Point = { x: number; y: number; z: number }

export type Asset = {
  /** Stable. Never reused for a different thing. */
  id: string
  type: 'person' | 'furniture' | 'animation'
  /** An embedded model's name (see models.generated.ts) or a file under public/. */
  file: string
  source: Source
  /** Width, height and depth in the model's own units. */
  size: [number, number, number]
  /** Where a person's root goes to sit on it (the hips settle by themselves from the animation), and where they stand first. */
  seat?: Point
  approach?: Point
  /** `embedded` ships inside the editor and the exported room; `fetched` is downloaded when first needed. */
  load: 'embedded' | 'fetched'
  /** The older model to use if this one is missing: its name in the embedded set. */
  fallback?: string
}

const KAYKIT_FURNITURE: Source = { pack: 'KayKit Furniture Bits 1.0', author: 'Kay Lousberg', licence: 'CC0-1.0', url: 'https://github.com/KayKit-Game-Assets/KayKit-Furniture-Bits-1.0' }
const KAYKIT_PEOPLE: Source = { pack: 'KayKit Adventurers 1.0', author: 'Kay Lousberg', licence: 'CC0-1.0', url: 'https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0' }

/** Height of a KayKit person in the model's own units, measured on the posed skin (see Avatar). */
export const PERSON_SOURCE_HEIGHT = 2.24

/**
 * Source units to room metres, indoors, for people and furniture alike. The room's existing furniture was modelled at
 * real-world size (an armchair 0.94 wide, a floor lamp 1.70 high), which is what this factor is chosen against.
 */
export const INDOOR_K = 0.6

export const ASSETS: Asset[] = [
  { id: 'furniture.armchair', type: 'furniture', file: 'kk_armchair_pillows', source: KAYKIT_FURNITURE, size: [1.8, 1.22, 1.6], seat: { x: 0, y: 0, z: 0.1 }, approach: { x: 0, y: 0, z: 1.3 }, load: 'embedded', fallback: 'armchair' },
  { id: 'furniture.floorlamp', type: 'furniture', file: 'kk_lamp_standing', source: KAYKIT_FURNITURE, size: [1.0, 2.52, 1.0], load: 'embedded', fallback: 'floor_lamp' },
  { id: 'furniture.stool', type: 'furniture', file: 'kk_chair_stool', source: KAYKIT_FURNITURE, size: [0.75, 0.5, 0.75], seat: { x: 0, y: 0, z: 0 }, approach: { x: 0, y: 0, z: 0.9 }, load: 'embedded', fallback: 'stool' },
  { id: 'furniture.cactus', type: 'furniture', file: 'kk_cactus_medium_A', source: KAYKIT_FURNITURE, size: [0.88, 0.83, 0.84], load: 'embedded', fallback: 'cactus' },
  ...(['hooded', 'rogue', 'mage', 'knight', 'barbarian'] as const).map(
    (p): Asset => ({ id: `person.${p}`, type: 'person', file: `people/${p}.glb`, source: KAYKIT_PEOPLE, size: [1, PERSON_SOURCE_HEIGHT, 1], load: 'fetched' }),
  ),
  { id: 'animation.people', type: 'animation', file: 'people/animations.glb', source: KAYKIT_PEOPLE, size: [0, 0, 0], load: 'fetched' },
]

const byId = new Map(ASSETS.map((a) => [a.id, a]))
export const assetById = (id: string): Asset | undefined => byId.get(id)

/** Which asset draws each kind of decor. Kinds not listed here are still drawn by the older models. */
export const DECOR_ASSET: Partial<Record<DecorKind, string>> = {
  armchair: 'furniture.armchair',
  floorlamp: 'furniture.floorlamp',
  stool: 'furniture.stool',
  cactus: 'furniture.cactus',
}

export const assetForDecor = (kind: DecorKind): Asset | undefined => {
  const id = DECOR_ASSET[kind]
  return id ? byId.get(id) : undefined
}

/** A point (x right, z toward the viewer) turned by `rot` quarter turns about the vertical axis, matching the room's rotation.y. */
function turn(x: number, z: number, rot: number): { x: number; z: number } {
  const a = (rot * Math.PI) / 2
  const c = Math.cos(a), s = Math.sin(a)
  return { x: x * c + z * s, z: -x * s + z * c }
}

/** Where the person's root goes to sit, in room metres, relative to the item's cell centre and turned with the item. */
export function seatOffset(a: Asset, rot: number, k = INDOOR_K): { x: number; z: number } | null {
  return a.seat ? turn(a.seat.x * k, a.seat.z * k, rot) : null
}

/** Where to stand before sitting down: in front of the item, turned with it. */
export function approachOffset(a: Asset, rot: number, k = INDOOR_K): { x: number; z: number } | null {
  return a.approach ? turn(a.approach.x * k, a.approach.z * k, rot) : null
}

/** Which way a person faces when seated: the way the item faces. `rot` is the quarter turns the room stores. */
export const facingOf = (rot: number): number => (rot * Math.PI) / 2

/** Every asset must say where it is from and under what licence. Used by a test and by the licence list. */
export const unlicensed = (): Asset[] => ASSETS.filter((a) => !a.source.pack || !a.source.author || !a.source.licence || !a.source.url)
