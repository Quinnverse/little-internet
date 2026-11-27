import { z } from 'zod'

/**
 * The home: a floor grid, built-in furniture (desk with diary and computer, answering machine table,
 * shelf, pet bed, door, window) that is fixed, and two things the owner arranges — decor on free floor
 * cells, and keepsakes in named slots.
 *
 * The two homes do not share a footprint. A cabin is 6×6; a villa adds a bay to the right, 8×6, split
 * by a partition with one doorway, so the extra floor is a room you can walk into and furnish, not a
 * wider camera. Every number the 3D room needs (width, partition line, doorway row) lives here, so the
 * data rules and the drawn room cannot drift apart.
 *
 * Pure data and rules; no DOM, no 3D.
 */

export type FloorPlan = { w: number; d: number }
export const CABIN_FLOOR: FloorPlan = { w: 6, d: 6 }
export const VILLA_FLOOR: FloorPlan = { w: 8, d: 6 }

/** Kept for the many places that mean "the cabin's grid"; prefer floorOf(house). */
export const FLOOR_SIZE = CABIN_FLOOR.w
/** Widest grid any home has, so the schema can accept a villa cell and the rules still check the house. */
export const MAX_CELL_X = VILLA_FLOOR.w - 1
export const MAX_CELL_Z = VILLA_FLOOR.d - 1

export function floorOf(house: House): FloorPlan {
  return house === 'villa' ? VILLA_FLOOR : CABIN_FLOOR
}

/**
 * The villa's extra bay, in world units on the same scale as the floor grid (one cell = one unit).
 * The partition stands on the line x = 5 and has a single doorway on row 4 — the only way through,
 * which is what makes the reading nook a room instead of a corner.
 */
export const VILLA = {
  /** Interior width; the cabin is 6. */
  width: VILLA_FLOOR.w,
  /** Centre line of the partition, in world x. */
  partitionX: 5,
  /** The row you can walk through (world z = 4..5). */
  doorRow: 4,
} as const

/** Which side of the villa's partition a cell is on. A cabin is all 'main'. */
export function villaSide(house: House, x: number): 'main' | 'nook' {
  return house === 'villa' && x >= VILLA.partitionX ? 'nook' : 'main'
}


export const HOUSES = ['cabin', 'villa'] as const
export const WALLS = ['cream', 'sage', 'blush', 'sky', 'plum'] as const
export const FLOORS = ['oak', 'walnut', 'tile', 'checker'] as const
export const LIGHTS = ['auto', 'day', 'night'] as const

export const DECOR_KINDS = ['plant', 'cactus', 'floorlamp', 'armchair', 'stool', 'basket', 'bookcase', 'sidetable', 'lavalamp', 'officechair'] as const
export const MEMORY_KINDS = [
  'shell',
  'candle',
  'book',
  'flower',
  'cassette',
  'postcard',
  'photo',
  'ticket',
] as const

export type House = (typeof HOUSES)[number]
export type WallId = (typeof WALLS)[number]
export type FloorId = (typeof FLOORS)[number]
export type LightMode = (typeof LIGHTS)[number]
export type DecorKind = (typeof DECOR_KINDS)[number]
export type MemoryKind = (typeof MEMORY_KINDS)[number]

export const MAX_DECOR = 16
export const MAX_MEMORY_OBJECTS = 40

type SlotGroup = 'shelf' | 'desk' | 'sill' | 'wall' | 'cabinet' | 'ledge'

export const SLOT_GROUPS: Record<SlotGroup, readonly string[]> = {
  shelf: ['shelf-1', 'shelf-2', 'shelf-3', 'shelf-4', 'shelf-5', 'shelf-6'],
  desk: ['desk-1', 'desk-2', 'desk-3'],
  sill: ['sill-1', 'sill-2'],
  wall: ['wall-1', 'wall-2', 'wall-3', 'wall-4'],
  // The dresser top: a drawer/cabinet surface for small keepsakes, clear of the window sill.
  cabinet: ['cabinet-1', 'cabinet-2', 'cabinet-3'],
  // The villa's partition top: two extra keepsake spots that only exist in the bigger home.
  ledge: ['ledge-1', 'ledge-2'],
}

export const SLOTS: readonly string[] = [
  ...SLOT_GROUPS.shelf,
  ...SLOT_GROUPS.desk,
  ...SLOT_GROUPS.sill,
  ...SLOT_GROUPS.wall,
  ...SLOT_GROUPS.cabinet,
  ...SLOT_GROUPS.ledge,
]

/** Which slot groups each memory kind may use, in order of preference. */
export const KIND_GROUPS: Record<MemoryKind, readonly SlotGroup[]> = {
  shell: ['shelf', 'sill', 'desk', 'cabinet', 'ledge'],
  candle: ['desk', 'shelf', 'sill', 'cabinet', 'ledge'],
  book: ['shelf', 'desk', 'cabinet', 'ledge'],
  flower: ['sill', 'desk', 'shelf', 'cabinet', 'ledge'],
  cassette: ['shelf', 'desk', 'cabinet', 'ledge'],
  postcard: ['wall', 'cabinet'],
  photo: ['wall', 'desk', 'shelf', 'cabinet'],
  ticket: ['wall', 'cabinet'],
}


/**
 * Cells taken by built-in furniture (x to the right, z toward the viewer).
 *
 * The villa's bookshelf moves into the nook — it is the nook's bookshelf — so the two cells it leaves
 * behind in the main room become the villa's to furnish, and the nook's back wall gets its own.
 */
export const RESERVED_CELLS: Record<House, readonly (readonly [number, number])[]> = {
  cabin: [
    [0, 0], [1, 0], // desk
    [1, 1], // chair
    [2, 0], [3, 0], // dresser under the window
    [4, 0], [5, 0], // shelf
    [0, 1], // wardrobe (left wall, by the desk)
    [0, 3], // letter box (left wall, by the door)
    [0, 2], // answering machine table
    [4, 3], // pet bed
    [1, 4], // entrance
  ],
  villa: [
    [0, 0], [1, 0], // desk
    [1, 1], // chair
    [2, 0], [3, 0], // dresser under the window
    [6, 0], [7, 0], // shelf, now in the reading nook
    [0, 1], // wardrobe (left wall, by the desk)
    [0, 3], // letter box (left wall, by the door)
    [0, 2], // answering machine table
    [4, 3], // pet bed
    [1, 4], // entrance
  ],
}

const KEY = (x: number, zz: number) => `${x},${zz}`
const RESERVED_SETS: Record<House, Set<string>> = {
  cabin: new Set(RESERVED_CELLS.cabin.map(([x, zz]) => KEY(x, zz))),
  villa: new Set(RESERVED_CELLS.villa.map(([x, zz]) => KEY(x, zz))),
}

/**
 * The two homes are not a colour swap. These numbers are the promise each one makes, and they are
 * enforced: the cabin is one open room, 6×6, holding 12 pieces of furniture and 18 keepsake spots;
 * the villa is 8×6 with a walled-off reading nook you walk into through a doorway, holding 20 pieces
 * and 20 keepsakes (two of them on the partition ledge).
 */
export type HouseSpec = {
  /** Floor cells that can hold furniture (all cells minus the built-in furniture). */
  cells: number
  /** Rooms the home is divided into. */
  areas: 1 | 2
  /** Furniture pieces allowed. */
  decor: number
  /** Keepsake spots available. */
  slots: number
}

export const HOUSE_SPECS: Record<House, HouseSpec> = {
  cabin: { cells: CABIN_FLOOR.w * CABIN_FLOOR.d - RESERVED_CELLS.cabin.length, areas: 1, decor: 12, slots: SLOTS.length - SLOT_GROUPS.ledge.length },
  villa: { cells: VILLA_FLOOR.w * VILLA_FLOOR.d - RESERVED_CELLS.villa.length, areas: 2, decor: 20, slots: SLOTS.length },
}

export function maxDecorFor(house: House): number {
  return HOUSE_SPECS[house].decor
}

/** Slots that physically exist in this home. */
export function slotsFor(house: House): readonly string[] {
  return house === 'villa' ? SLOTS : SLOTS.filter((s) => !SLOT_GROUPS.ledge.includes(s))
}

export function slotCountFor(house: House): number {
  return slotsFor(house).length
}

export function inBounds(house: House, x: number, zz: number): boolean {
  const f = floorOf(house)
  return Number.isInteger(x) && Number.isInteger(zz) && x >= 0 && zz >= 0 && x < f.w && zz < f.d
}

export function isReservedCell(x: number, zz: number, house: House = 'cabin'): boolean {
  return RESERVED_SETS[house].has(KEY(x, zz))
}

const ID = /^[a-z0-9_-]{1,40}$/
const id = z.string().regex(ID)
const cellX = z.number().int().min(0).max(MAX_CELL_X)
const cellZ = z.number().int().min(0).max(MAX_CELL_Z)

export const DecorItemSchema = z.object({
  id,
  kind: z.enum(DECOR_KINDS),
  x: cellX,
  z: cellZ,
  rot: z.number().int().min(0).max(3),
})

export const MemoryObjectSchema = z.object({
  id,
  kind: z.enum(MEMORY_KINDS),
  postId: id,
  slot: z.string().refine((s) => SLOTS.includes(s), 'unknown slot'),
})

export type DecorItem = z.infer<typeof DecorItemSchema>
export type MemoryObject = z.infer<typeof MemoryObjectSchema>

export function defaultRoom(): Room {
  return {
    house: 'cabin',
    wall: 'cream',
    floor: 'oak',
    light: 'auto',
    decor: [
      { id: 'plant-1', kind: 'plant', x: 5, z: 1, rot: 0 },
      { id: 'lamp-1', kind: 'floorlamp', x: 2, z: 1, rot: 0 },
      { id: 'chair-1', kind: 'armchair', x: 3, z: 4, rot: 1 },
    ],
    memory: [],
  }
}

export const RoomSchema = z.object({
  house: z.enum(HOUSES),
  wall: z.enum(WALLS),
  floor: z.enum(FLOORS),
  light: z.enum(LIGHTS),
  decor: z.array(DecorItemSchema).max(MAX_DECOR),
  memory: z.array(MemoryObjectSchema).max(MAX_MEMORY_OBJECTS),
  welcomeRecordingId: id.optional(),
})

export type Room = z.infer<typeof RoomSchema>

const key = (x: number, zz: number) => `${x},${zz}`

/** Structural problems in a room (bounds are already enforced by the schema). */
export function roomIssues(room: Room): string[] {
  const issues: string[] = []
  const seenCells = new Set<string>()
  const ids = new Set<string>()
  const maxDecor = maxDecorFor(room.house)
  if (room.decor.length > maxDecor) issues.push(`${room.house} holds ${maxDecor} pieces of furniture, not ${room.decor.length}`)
  const slotsHere = slotsFor(room.house)
  const f = floorOf(room.house)
  for (const d of room.decor) {
    if (ids.has(d.id)) issues.push(`duplicate decor id ${d.id}`)
    ids.add(d.id)
    if (d.x >= f.w || d.z >= f.d) issues.push(`decor ${d.id} is outside a ${room.house}`)
    const k = key(d.x, d.z)
    if (isReservedCell(d.x, d.z, room.house)) issues.push(`decor ${d.id} is on built-in furniture`)
    if (seenCells.has(k)) issues.push(`decor ${d.id} overlaps another item`)
    seenCells.add(k)
  }
  const slots = new Set<string>()
  const memIds = new Set<string>()
  for (const m of room.memory) {
    if (memIds.has(m.id)) issues.push(`duplicate memory object id ${m.id}`)
    memIds.add(m.id)
    if (slots.has(m.slot)) issues.push(`slot ${m.slot} holds two objects`)
    slots.add(m.slot)
    if (!slotsHere.includes(m.slot)) issues.push(`${m.slot} does not exist in a ${room.house}`)
    else if (!slotAllowed(m.kind, m.slot)) issues.push(`${m.kind} cannot sit in ${m.slot}`)
  }
  return issues
}

/**
 * What stops this room from moving into another house right now, in plain words.
 * Switching home never silently throws the owner's things away: they are told what
 * to put away first, and nothing changes until they decide.
 */
export function houseSwitchIssues(room: Room, house: House): string[] {
  if (room.house === house) return []
  const issues: string[] = []
  const maxDecor = maxDecorFor(house)
  // A piece that would sit outside the smaller floor counts as a piece to put away, exactly like one over
  // the limit. Nothing is ever deleted to make the move work.
  const fits = Math.min(maxDecor, room.decor.filter((d) => inBounds(house, d.x, d.z)).length)
  const mustLeave = room.decor.length - fits
  if (mustLeave > 0) issues.push(`furniture:${mustLeave}`)
  const slotsHere = slotsFor(house)
  const orphans = room.memory.filter((m) => !slotsHere.includes(m.slot))
  if (orphans.length) issues.push(`keepsakes:${orphans.length}`)
  return issues
}

export function slotGroup(slot: string): SlotGroup | undefined {
  return (Object.keys(SLOT_GROUPS) as SlotGroup[]).find((g) => SLOT_GROUPS[g].includes(slot))
}

export function slotAllowed(kind: MemoryKind, slot: string): boolean {
  const g = slotGroup(slot)
  return g !== undefined && KIND_GROUPS[kind].includes(g)
}

/** Slots a kind may use that are not taken (optionally ignoring one object, for moves). */
export function freeSlotsFor(room: Room, kind: MemoryKind, ignoreId?: string): string[] {
  const taken = new Set(room.memory.filter((m) => m.id !== ignoreId).map((m) => m.slot))
  const here = slotsFor(room.house)
  const out: string[] = []
  for (const g of KIND_GROUPS[kind]) for (const s of SLOT_GROUPS[g]) if (!taken.has(s) && here.includes(s)) out.push(s)
  return out
}

/** How many keepsake spots are still empty in this home. */
export function freeSlotsAll(room: Room): number {
  const taken = new Set(room.memory.map((m) => m.slot))
  return slotsFor(room.house).filter((x) => !taken.has(x)).length
}

export function autoSlot(room: Room, kind: MemoryKind): string | undefined {
  return freeSlotsFor(room, kind)[0]
}

/** First free floor cell, scanning from the front of the room, or undefined when full. */
export function firstFreeCell(room: Room): [number, number] | undefined {
  const taken = new Set(room.decor.map((d) => key(d.x, d.z)))
  const f = floorOf(room.house)
  for (let zz = f.d - 1; zz >= 0; zz--) {
    for (let x = f.w - 1; x >= 0; x--) {
      if (!isReservedCell(x, zz, room.house) && !taken.has(key(x, zz))) return [x, zz]
    }
  }
  return undefined
}

export function canPlaceDecor(room: Room, itemId: string | undefined, x: number, zz: number): string | null {
  if (!inBounds(room.house, x, zz)) return 'outside'
  if (isReservedCell(x, zz, room.house)) return 'furniture'
  if (room.decor.some((d) => d.id !== itemId && d.x === x && d.z === zz)) return 'occupied'
  return null
}

/**
 * Can the owner take one step between two neighbouring cells? Built-in furniture blocks, a placed item
 * blocks, and the villa's partition blocks everything except its one doorway — that is what turns the
 * extra bay into a room instead of a corner you drift into.
 */
export type Walkable = Pick<Room, 'house' | 'decor'>

export function canStep(room: Walkable, from: readonly [number, number], to: readonly [number, number]): boolean {
  if (!inBounds(room.house, to[0], to[1])) return false
  if (Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]) !== 1) return false
  if (isReservedCell(to[0], to[1], room.house)) return false
  if (room.decor.some((d) => d.x === to[0] && d.z === to[1])) return false
  if (room.house === 'villa' && from[0] !== to[0]) {
    const main = Math.min(from[0], to[0])
    if (main < VILLA.partitionX && Math.max(from[0], to[0]) >= VILLA.partitionX && to[1] !== VILLA.doorRow) return false
  }
  return true
}

/** A walking route from one cell to another (4-neighbour steps), or null when there is no way through. */
export function findPath(room: Walkable, from: readonly [number, number], to: readonly [number, number]): [number, number][] | null {
  const start: [number, number] = [Math.floor(from[0]), Math.floor(from[1])]
  const goal: [number, number] = [Math.floor(to[0]), Math.floor(to[1])]
  if (start[0] === goal[0] && start[1] === goal[1]) return [goal]
  const seen = new Set<string>([key(start[0], start[1])])
  const queue: { at: [number, number]; path: [number, number][] }[] = [{ at: start, path: [start] }]
  while (queue.length) {
    const cur = queue.shift()!
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next: [number, number] = [cur.at[0] + dx, cur.at[1] + dz]
      const k = key(next[0], next[1])
      if (seen.has(k) || !canStep(room, cur.at, next)) continue
      const path = [...cur.path, next]
      if (next[0] === goal[0] && next[1] === goal[1]) return path
      seen.add(k)
      queue.push({ at: next, path })
    }
  }
  return null
}

/**
 * Saves made before the dresser existed may have decor on its cells, and a save made in a villa may hold
 * furniture west of the new shelf. Moves such items to the first free cell so the save still loads (only
 * touches data that would otherwise be invalid).
 */
export function migrateRoomInput(input: unknown): unknown {
  if (!input || typeof input !== 'object') return input
  const room = input as { house?: unknown; decor?: unknown }
  if (!Array.isArray(room.decor)) return input
  const house: House = room.house === 'villa' ? 'villa' : 'cabin'
  const f = floorOf(house)
  const items = room.decor as { x?: unknown; z?: unknown }[]
  const bad = (d: { x?: unknown; z?: unknown }) =>
    Number.isInteger(d.x) &&
    Number.isInteger(d.z) &&
    ((d.x as number) >= f.w || (d.z as number) >= f.d || isReservedCell(d.x as number, d.z as number, house))
  if (!items.some((d) => d && typeof d === 'object' && bad(d))) return input
  const taken = new Set(items.filter((d) => d && typeof d === 'object' && !bad(d)).map((d) => key(d.x as number, d.z as number)))
  const moved = items.map((d) => {
    if (!d || typeof d !== 'object' || !bad(d)) return d
    for (let zz = f.d - 1; zz >= 0; zz--) {
      for (let x = f.w - 1; x >= 0; x--) {
        if (!isReservedCell(x, zz, house) && !taken.has(key(x, zz))) {
          taken.add(key(x, zz))
          return { ...d, x, z: zz }
        }
      }
    }
    return d
  })
  return { ...(input as object), decor: moved }
}

/** Canonical ordering so exports are deterministic. */
export function normalizeRoom(room: Room): Room {
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  return {
    ...room,
    decor: [...room.decor].sort((a, b) => cmp(a.id, b.id)),
    memory: [...room.memory].sort((a, b) => cmp(a.id, b.id)),
  }
}
