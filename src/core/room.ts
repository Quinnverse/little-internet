import { z } from 'zod'

/**
 * The home: one room on a 6×6 floor. Built-in furniture (desk with diary and computer, answering
 * machine table, shelf, pet bed, door, window) is fixed. The owner changes the skin, places decor
 * on free floor cells, and chooses which named slot each memory object sits in.
 * Pure data and rules; no DOM, no 3D.
 */

export const FLOOR_SIZE = 6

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
 * The two homes are not a colour swap. These numbers are the promise each one makes,
 * and they are enforced: the cabin is one open room with 12 pieces of furniture and 18
 * keepsake spots; the villa divides into a main room and a reading nook, holds 16 pieces
 * and 20 keepsakes (two of them on the partition ledge).
 */
export type HouseSpec = {
  /** Floor cells that can hold furniture (36 minus the built-in furniture). */
  cells: number
  /** Rooms the home is divided into. */
  areas: 1 | 2
  /** Furniture pieces allowed. */
  decor: number
  /** Keepsake spots available. */
  slots: number
}

export const HOUSE_SPECS: Record<House, HouseSpec> = {
  cabin: { cells: 26, areas: 1, decor: 12, slots: SLOTS.length - SLOT_GROUPS.ledge.length },
  villa: { cells: 26, areas: 2, decor: 16, slots: SLOTS.length },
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

/** Cells taken by built-in furniture (x to the right, z toward the viewer). */
export const RESERVED_CELLS: readonly (readonly [number, number])[] = [
  [0, 0], [1, 0], // desk
  [1, 1], // chair
  [2, 0], [3, 0], // dresser under the window
  [4, 0], [5, 0], // shelf
  [0, 1], // wardrobe (left wall, by the desk)
  [0, 3], // letter box (left wall, by the door)
  [0, 2], // answering machine table
  [4, 3], // pet bed
  [1, 4], // entrance
]

const ID = /^[a-z0-9_-]{1,40}$/
const id = z.string().regex(ID)
const cell = z.number().int().min(0).max(FLOOR_SIZE - 1)

export const DecorItemSchema = z.object({
  id,
  kind: z.enum(DECOR_KINDS),
  x: cell,
  z: cell,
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
const RESERVED = new Set(RESERVED_CELLS.map(([x, zz]) => key(x, zz)))

export function isReservedCell(x: number, zz: number): boolean {
  return RESERVED.has(key(x, zz))
}

/** Structural problems in a room (bounds are already enforced by the schema). */
export function roomIssues(room: Room): string[] {
  const issues: string[] = []
  const seenCells = new Set<string>()
  const ids = new Set<string>()
  const maxDecor = maxDecorFor(room.house)
  if (room.decor.length > maxDecor) issues.push(`${room.house} holds ${maxDecor} pieces of furniture, not ${room.decor.length}`)
  const slotsHere = slotsFor(room.house)
  for (const d of room.decor) {
    if (ids.has(d.id)) issues.push(`duplicate decor id ${d.id}`)
    ids.add(d.id)
    const k = key(d.x, d.z)
    if (RESERVED.has(k)) issues.push(`decor ${d.id} is on built-in furniture`)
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
  if (room.decor.length > maxDecor) issues.push(`furniture:${room.decor.length - maxDecor}`)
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
  for (let zz = FLOOR_SIZE - 1; zz >= 0; zz--) {
    for (let x = FLOOR_SIZE - 1; x >= 0; x--) {
      if (!RESERVED.has(key(x, zz)) && !taken.has(key(x, zz))) return [x, zz]
    }
  }
  return undefined
}

export function canPlaceDecor(room: Room, itemId: string | undefined, x: number, zz: number): string | null {
  if (x < 0 || zz < 0 || x >= FLOOR_SIZE || zz >= FLOOR_SIZE) return 'outside'
  if (RESERVED.has(key(x, zz))) return 'furniture'
  if (room.decor.some((d) => d.id !== itemId && d.x === x && d.z === zz)) return 'occupied'
  return null
}

/**
 * Saves made before the dresser existed may have decor on its cells. Moves such items to the first free
 * cell so the save still loads (only touches data that would otherwise be invalid).
 */
export function migrateRoomInput(input: unknown): unknown {
  if (!input || typeof input !== 'object') return input
  const room = input as { decor?: unknown }
  if (!Array.isArray(room.decor)) return input
  const items = room.decor as { x?: unknown; z?: unknown }[]
  const bad = (d: { x?: unknown; z?: unknown }) => Number.isInteger(d.x) && Number.isInteger(d.z) && RESERVED.has(key(d.x as number, d.z as number))
  if (!items.some((d) => d && typeof d === 'object' && bad(d))) return input
  const taken = new Set(items.filter((d) => d && typeof d === 'object' && !bad(d)).map((d) => key(d.x as number, d.z as number)))
  const moved = items.map((d) => {
    if (!d || typeof d !== 'object' || !bad(d)) return d
    for (let zz = FLOOR_SIZE - 1; zz >= 0; zz--) {
      for (let x = FLOOR_SIZE - 1; x >= 0; x--) {
        if (!RESERVED.has(key(x, zz)) && !taken.has(key(x, zz))) {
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
