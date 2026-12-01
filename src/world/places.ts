import type { Place } from '../core/presence.ts'

/**
 * The world, as data. Every place, how you get between them, and what each one is for.
 *
 *               hill
 *                |
 *   garden ---- plaza ---- lawn
 *                |
 *               yard
 *                |
 *               home
 *
 * "home" is the existing room (it keeps its own renderer). "yard" is private to you: your house from the outside and a
 * small garden. "plaza", "garden", "lawn" and "hill" are public: other people can be there at the same time.
 * Nothing here draws anything; `room3d/outdoor.ts` builds a place from this description.
 */

export type PlaceId = 'home' | 'yard' | 'plaza' | 'garden' | 'lawn' | 'hill' | 'temple'
export const PLACE_IDS: readonly PlaceId[] = ['home', 'yard', 'plaza', 'garden', 'lawn', 'hill', 'temple']

type L = { en: string; zh: string }
export type Circle = { x: number; z: number; r: number }
export type Portal = {
  /** The place this leads to. */
  to: PlaceId
  x: number
  z: number
  label: L
  /** Where you stand when you arrive in `to` through this portal (in `to`'s coordinates), and which way you face. */
  arrive: { x: number; z: number; h: number }
}
export type Seat = { x: number; z: number; h: number }
export type Kind = 'room' | 'outdoor' | 'sky'

export type PlaceDef = {
  id: PlaceId
  kind: Kind
  name: L
  blurb: L
  /** Public places have other people in them. */
  presence: Place | null
  /** Walkable radius around the centre. */
  radius: number
  spawn: { x: number; z: number; h: number }
  portals: Portal[]
  obstacles: Circle[]
  seats: Seat[]
  /** Night-only places ignore the time of day: the garden and the hill are always their lantern and star selves. */
  night: boolean
  /** Position on the map screen, 0..1. */
  map: { x: number; y: number }
}

const L = (en: string, zh: string): L => ({ en, zh })

export const PLACES_DEF: Record<PlaceId, PlaceDef> = {
  home: {
    id: 'home', kind: 'room', name: L('Home', '我的家'), blurb: L('Your room, your things, your website.', '你的房间、你的东西、你的网站。'),
    presence: null, radius: 0, spawn: { x: 0, z: 0, h: 0 },
    // The room's own door. It is walked through in the room, not in a clearing; the entry exists so the map knows the way.
    portals: [{ to: 'yard', x: 0, z: 0, label: L('Step outside', '出门'), arrive: { x: 0, z: 4.5, h: Math.PI } }],
    obstacles: [], seats: [], night: false, map: { x: 0.5, y: 0.92 },
  },
  yard: {
    id: 'yard', kind: 'outdoor', name: L('Yard', '小院'), blurb: L('Your front garden. A path leads out.', '你家门前的小花园，一条小路通向外面。'),
    presence: null, radius: 12, spawn: { x: 0, z: 4.5, h: Math.PI },
    portals: [
      { to: 'home', x: 0, z: -0.4, label: L('Go inside', '回家'), arrive: { x: 0, z: 0, h: 0 } },
      { to: 'plaza', x: 0, z: 11, label: L('To the plaza', '去广场'), arrive: { x: 0, z: 18, h: Math.PI } },
    ],
    obstacles: [
      // The house: x from -2.7 to 2.7 and z from -4 to 0, front facing +z, door in the middle.
      { x: -2.5, z: -1.5, r: 1.5 }, { x: 2.5, z: -1.5, r: 1.5 }, { x: 0, z: -2.6, r: 1.6 }, { x: -2.3, z: -3.6, r: 1.6 }, { x: 2.3, z: -3.6, r: 1.6 },
      { x: -8, z: 3, r: 0.8 }, { x: 8.2, z: 2, r: 0.8 }, { x: -7, z: -6, r: 0.8 }, { x: 7.4, z: -6.5, r: 0.8 },
      // The four things to do out here, and the pond the fishing line goes into.
      { x: -6.9, z: 6.3, r: 2.0 }, { x: 6.6, z: 5.6, r: 1.1 }, { x: 6.3, z: -2.6, r: 1.3 }, { x: -5.4, z: 8.9, r: 0.9 }, { x: -9.6, z: 1.4, r: 1.7 },
    ],
    seats: [{ x: 5.4, z: 6.9, h: Math.PI * 0.85 }, { x: 6.3, z: -0.6, h: 0 }], night: false, map: { x: 0.5, y: 0.74 },
  },
  plaza: {
    id: 'plaza', kind: 'outdoor', name: L('Plaza', '广场'), blurb: L('Where paths meet. Say hello, or just pass through.', '小路交汇的地方。可以打个招呼，也可以只是路过。'),
    presence: 'plaza', radius: 22, spawn: { x: 0, z: 17, h: Math.PI },
    portals: [
      { to: 'yard', x: 0, z: 21, label: L('Home street', '回家的路'), arrive: { x: 0, z: 8.4, h: 0 } },
      { to: 'garden', x: -21, z: 0, label: L('Lantern garden', '灯笼花园'), arrive: { x: 15, z: 0, h: -Math.PI / 2 } },
      { to: 'lawn', x: 21, z: 0, label: L('Exercise lawn', '运动草坪'), arrive: { x: -15, z: 0, h: Math.PI / 2 } },
      { to: 'hill', x: 0, z: -21, label: L('Star hill', '星空山丘'), arrive: { x: 0, z: 0, h: 0 } },
    ],
    obstacles: [
      { x: 0, z: 0, r: 2.6 }, // fountain
      { x: -9, z: -9, r: 0.9 }, { x: 9, z: -9, r: 0.9 }, { x: -9, z: 9, r: 0.9 }, { x: 9, z: 9, r: 0.9 },
      { x: -14, z: -5, r: 0.9 }, { x: 14, z: -5, r: 0.9 }, { x: -14, z: 5, r: 0.9 }, { x: 14, z: 5, r: 0.9 },
      // The tree and the carousel stand in the two quiet corners, clear of every path.
      { x: -7.8, z: -6.6, r: 2.1 }, { x: 7.9, z: -6.6, r: 2.9 },
    ],
    seats: [{ x: -5, z: 3.4, h: Math.PI / 2 }, { x: 5, z: 3.4, h: -Math.PI / 2 }, { x: -5, z: -3.4, h: Math.PI / 2 }, { x: 5, z: -3.4, h: -Math.PI / 2 }],
    night: false, map: { x: 0.5, y: 0.5 },
  },
  garden: {
    id: 'garden', kind: 'outdoor', name: L('Lantern garden', '灯笼花园'), blurb: L('A pond, eight lanterns, and nobody asking you for anything.', '一池水，八盏灯笼，没有人需要你做任何事。'),
    presence: 'garden', radius: 19, spawn: { x: 15, z: 0, h: -Math.PI / 2 },
    portals: [
      { to: 'plaza', x: 18.4, z: 0, label: L('Back to the plaza', '回广场'), arrive: { x: -17, z: 0, h: Math.PI / 2 } },
      { to: 'temple', x: -18.4, z: 0, label: L('To the little temple', '去小寺'), arrive: { x: 0, z: 9, h: Math.PI } },
    ],
    obstacles: [
      { x: 0, z: 0, r: 5.4 }, // the pond
      { x: -12, z: -9, r: 1 }, { x: 11, z: -11, r: 1 }, { x: -13, z: 9, r: 1 }, { x: 9, z: 12, r: 1 }, { x: -5, z: -14, r: 1 },
    ],
    seats: [
      { x: -7.2, z: 0, h: Math.PI / 2 }, { x: 0, z: -7.2, h: 0 }, { x: 0, z: 7.2, h: Math.PI }, { x: 7.2, z: 3.6, h: -Math.PI / 2 },
      { x: -5.4, z: -5.4, h: Math.PI / 4 }, { x: -5.4, z: 5.4, h: Math.PI * 0.75 },
    ],
    night: true, map: { x: 0.14, y: 0.5 },
  },
  lawn: {
    id: 'lawn', kind: 'outdoor', name: L('Exercise lawn', '运动草坪'), blurb: L('A wide, open lawn. Stretch together, or alone.', '一片开阔的草坪。一起伸展，或者独自活动。'),
    presence: 'lawn', radius: 19, spawn: { x: -15, z: 0, h: Math.PI / 2 },
    portals: [{ to: 'plaza', x: -18.4, z: 0, label: L('Back to the plaza', '回广场'), arrive: { x: 17, z: 0, h: -Math.PI / 2 } }],
    obstacles: [{ x: 12, z: -12, r: 1 }, { x: 13, z: 11, r: 1 }, { x: -9, z: -14, r: 1 }, { x: -10, z: 13, r: 1 }],
    seats: [], night: false, map: { x: 0.86, y: 0.5 },
  },
  temple: {
    id: 'temple', kind: 'outdoor', name: L('The little temple', '小寺'), blurb: L('A wooden hall, a fish that answers when you knock, and whoever else is sitting here.', '一间木殿，一敲就应声的木鱼，和同样坐在这里的人。'),
    presence: 'temple', radius: 16, spawn: { x: 0, z: 9, h: Math.PI },
    portals: [{ to: 'garden', x: -11.5, z: 11.5, label: L('Back to the garden', '回花园'), arrive: { x: -15.5, z: 0, h: Math.PI / 2 } }],
    obstacles: [{ x: 0, z: -7, r: 3.6 }, { x: -3.4, z: -3.4, r: 0.5 }, { x: 3.4, z: -3.4, r: 0.5 }],
    seats: [{ x: -2.2, z: -0.6, h: Math.PI }, { x: 0, z: -0.6, h: Math.PI }, { x: 2.2, z: -0.6, h: Math.PI }],
    night: true, map: { x: 0.14, y: 0.76 },
  },
  hill: {
    id: 'hill', kind: 'sky', name: L('Star hill', '星空山丘'), blurb: L('Lie back. Draw with starlight. Let one go.', '躺下来，用星光画画，放一束烟花。'),
    presence: 'hill', radius: 0, spawn: { x: 0, z: 0, h: 0 },
    portals: [{ to: 'plaza', x: 0, z: 0, label: L('Back to the plaza', '回广场'), arrive: { x: 0, z: -17, h: 0 } }],
    obstacles: [], seats: [], night: true, map: { x: 0.5, y: 0.1 },
  },
}

export const placeOf = (id: PlaceId): PlaceDef => PLACES_DEF[id]

/** Which places you can walk or step to directly from this one. */
export const neighbours = (id: PlaceId): PlaceId[] => PLACES_DEF[id].portals.map((p) => p.to)

/** The fewest steps from one place to another, or null if you cannot get there. Breadth-first over the portals. */
export function route(from: PlaceId, to: PlaceId): PlaceId[] | null {
  if (from === to) return [from]
  const prev = new Map<PlaceId, PlaceId>([[from, from]])
  const queue: PlaceId[] = [from]
  while (queue.length) {
    const here = queue.shift()!
    for (const n of neighbours(here)) {
      if (prev.has(n)) continue
      prev.set(n, here)
      if (n === to) {
        const path: PlaceId[] = [n]
        for (let p = here; p !== from; p = prev.get(p)!) path.unshift(p)
        return [from, ...path]
      }
      queue.push(n)
    }
  }
  return null
}

/** Moves a point out of any obstacle it is inside and back inside the place's boundary. Pure, so it can be tested. */
export function resolveMove(def: PlaceDef, x: number, z: number, body = 0.35): { x: number; z: number } {
  let px = x, pz = z
  const limit = def.radius - body
  // Pushing out of one obstacle can push into the next or past the edge, so settle over a few passes.
  for (let pass = 0; pass < 4; pass++) {
    const d = Math.hypot(px, pz)
    if (limit > 0 && d > limit) {
      px = (px / d) * limit
      pz = (pz / d) * limit
    }
    let moved = false
    for (const o of def.obstacles) {
      const dx = px - o.x, dz = pz - o.z
      const dist = Math.hypot(dx, dz)
      const min = o.r + body
      if (dist < min - 1e-9) {
        // Standing exactly on an obstacle's centre has no direction to push in: pick one so nobody gets stuck.
        const nx = dist > 1e-6 ? dx / dist : 1, nz = dist > 1e-6 ? dz / dist : 0
        px = o.x + nx * min
        pz = o.z + nz * min
        moved = true
      }
    }
    if (!moved) break
  }
  return { x: px, z: pz }
}

/** The portal you are standing in, if any. */
export function portalAt(def: PlaceDef, x: number, z: number, reach = 1.7): Portal | null {
  for (const p of def.portals) if (Math.hypot(x - p.x, z - p.z) <= reach) return p
  return null
}
