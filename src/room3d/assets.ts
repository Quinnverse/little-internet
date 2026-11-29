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
  /** What a person does with it, when it has a seat anchor: sit (the default), lie, or sit on the floor. */
  use?: 'sit' | 'lie' | 'floor'
  /** How the camera frames it up close. Without one, the default closeup is used. */
  view?: ViewSpec
}

/**
 * How the camera looks at one piece of furniture, in room metres. Everything the camera needs to frame a thing lives here,
 * so no piece has a camera of its own: the controller (camera.ts) reads this and does the rest.
 */
export type ViewSpec = {
  /** Which side to look from, as an azimuth (0 looks along -z toward the back wall). Without it the view keeps its angle. */
  az?: number
  /** Pitch. Without it, the overview's pitch (at least 1.05). */
  pol?: number
  /** Distance when the lens is the home's 44 degrees; it is scaled for other lenses so the framing stays the same. */
  radius?: number
  /** Added to the object's anchor to get the point looked at. */
  look?: [number, number, number]
  /** Distance to keep from other furniture. */
  safe?: number
  minRadius?: number
  maxRadius?: number
  /** Looked at from a seat that belongs to it (the owner is sitting there): the angle that clears their shoulder. */
  seated?: { seat: string; az: number; radius?: number; look?: [number, number, number] }
  /** Hands-on work (turning a diary page, framing a photo): the camera comes closer and the owner is hidden. */
  operate?: Pick<ViewSpec, 'az' | 'pol' | 'radius' | 'look' | 'minRadius' | 'maxRadius'>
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
  // Seat y is the top of the mattress or cushion in the model's own units, measured with seat-height.mjs.
  { id: 'furniture.bed', type: 'furniture', file: 'kk_bed_single_A', source: KAYKIT_FURNITURE, size: [1.6, 1.0, 3.0], seat: { x: 0, y: 0.5, z: 0 }, approach: { x: 1.3, y: 0, z: 0 }, use: 'lie', load: 'embedded', fallback: 'pet_bed' },
  { id: 'furniture.couch', type: 'furniture', file: 'kk_couch_pillows', source: KAYKIT_FURNITURE, size: [3.0, 1.22, 1.6], seat: { x: 0, y: 0, z: 0.1 }, approach: { x: 0, y: 0, z: 1.3 }, use: 'sit', load: 'embedded', fallback: 'armchair' },
  ...(['hooded', 'rogue', 'mage', 'knight', 'barbarian'] as const).map(
    (p): Asset => ({ id: `person.${p}`, type: 'person', file: `people/${p}.glb`, source: KAYKIT_PEOPLE, size: [1, PERSON_SOURCE_HEIGHT, 1], load: 'fetched' }),
  ),
  { id: 'animation.people', type: 'animation', file: 'people/animations.glb', source: KAYKIT_PEOPLE, size: [0, 0, 0], load: 'fetched' },
]

/**
 * The room's own furniture and its hotspots, framed. Keys are the ids the room uses for picking (`computer`, `diary`...).
 * These are the numbers that used to be written into the view's `focus`; the shots are unchanged, only moved here.
 */
export const VIEWS: Record<string, ViewSpec> = {
  computer: { az: 0.08, radius: 2.65, seated: { seat: 'builtin:desk-chair', az: 0.62 }, operate: { radius: 1.5, minRadius: 0.9 } },
  records: { az: 0.08, radius: 2.75, look: [0.1, -0.12, 0], seated: { seat: 'builtin:records', az: 1.0 }, operate: { radius: 1.7, minRadius: 1.0 } },
  shelf: { radius: 2.4, look: [0, -0.35, 0], safe: 0.2, seated: { seat: 'builtin:shelf', az: 0.45, radius: 3.6, look: [-0.2, -1.45, 0.4] } },
  wall: { az: 0.08, radius: 2.65 },
  diary: { az: 0.08, radius: 2.65, seated: { seat: 'builtin:desk-chair', az: 0.62 }, operate: { pol: 1.2, radius: 1.5, minRadius: 0.9 } },
  calendar: { az: 0.08, radius: 2.65 },
}
/** Kinds that have no entry fall back to this: close enough to see them, from where the camera already is. */
export const DEFAULT_VIEW: ViewSpec = { radius: 2.4, look: [0, -0.35, 0], safe: 0.2 }

const byId = new Map(ASSETS.map((a) => [a.id, a]))
export const assetById = (id: string): Asset | undefined => byId.get(id)

/** Which asset draws each kind of decor. Kinds not listed here are still drawn by the older models. */
export const DECOR_ASSET: Partial<Record<DecorKind, string>> = {
  armchair: 'furniture.armchair',
  floorlamp: 'furniture.floorlamp',
  stool: 'furniture.stool',
  cactus: 'furniture.cactus',
  bed: 'furniture.bed',
  couch: 'furniture.couch',
}

/** The view for a hotspot id or a decor kind. */
export const viewFor = (id: string): ViewSpec => VIEWS[id] ?? (assetForDecor(id as DecorKind)?.view) ?? DEFAULT_VIEW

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
