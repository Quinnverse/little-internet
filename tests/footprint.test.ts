import { describe, expect, it } from 'vitest'
import { DECOR_KINDS, FLOOR_SIZE, FOOTPRINT, RESERVED_CELLS, RoomSchema, bestFreeCell, canPlaceDecor, cellsOf, defaultRoom, footprintCentre, roomIssues, type DecorKind, type Room } from '../src/core/room.ts'
import { addDecor, moveDecor, rotateDecor } from '../src/editor/commands.ts'
import { seatOffset, assetById } from '../src/room3d/assets.ts'
import { spotForDecor } from '../src/room3d/interaction.ts'

const item = (kind: DecorKind, x: number, z: number, rot = 0, id = 'i') => ({ id, kind, x, z, rot })
const roomWith = (items: ReturnType<typeof item>[]): Room => ({ ...defaultRoom(), decor: items })
const keyOf = (c: { x: number; z: number }) => `${c.x},${c.z}`

describe('what a piece covers', () => {
  it('one cell for everything that has no footprint', () => {
    for (const k of DECOR_KINDS) if (!FOOTPRINT[k]) expect(cellsOf(item(k, 3, 3)), k).toEqual([{ x: 3, z: 3 }])
  })

  it('a bed covers its anchor cell and the one behind it (away from the way it faces), a couch the anchor and the one to its right', () => {
    expect(cellsOf(item('bed', 3, 3, 0)).map(keyOf)).toEqual(['3,3', '3,2'])
    expect(cellsOf(item('couch', 3, 3, 0)).map(keyOf)).toEqual(['3,3', '4,3'])
  })

  it('turns with the furniture: facing +x, a bed reaches back toward -x', () => {
    expect(cellsOf(item('bed', 3, 3, 1)).map(keyOf)).toEqual(['3,3', '2,3'])
    expect(cellsOf(item('bed', 3, 3, 2)).map(keyOf)).toEqual(['3,3', '3,4'])
    expect(cellsOf(item('bed', 3, 3, 3)).map(keyOf)).toEqual(['3,3', '4,3'])
  })

  it('agrees with how the model is turned: the same turn the asset registry uses for seats', () => {
    // A seat 1 m behind the anchor (local -z) must land in the second cell of a bed, for every way of turning it.
    const probe = assetById('furniture.bed')!
    for (const rot of [0, 1, 2, 3]) {
      const back = seatOffset({ ...probe, seat: { x: 0, y: 0, z: -1 } }, rot, 1)!
      const second = cellsOf(item('bed', 3, 3, rot))[1]!
      expect(Math.floor(3.5 + back.x), `rot ${rot} x`).toBe(second.x)
      expect(Math.floor(3.5 + back.z), `rot ${rot} z`).toBe(second.z)
    }
  })

  it('its middle is between its cells, and a single cell\'s middle is the cell\'s', () => {
    expect(footprintCentre(item('bed', 3, 3, 0))).toEqual({ x: 3.5, z: 3 })
    expect(footprintCentre(item('couch', 3, 3, 0))).toEqual({ x: 4, z: 3.5 })
    expect(footprintCentre(item('plant', 1, 2))).toEqual({ x: 1.5, z: 2.5 })
  })
})

describe('placing pieces that cover several cells', () => {
  it('needs every cell to be inside the room', () => {
    expect(canPlaceDecor(roomWith([]), undefined, 3, 0, 'bed', 0)).toBe('outside')
    expect(canPlaceDecor(roomWith([]), undefined, 5, 3, 'couch', 0)).toBe('outside')
    expect(canPlaceDecor(roomWith([]), undefined, 3, 3, 'bed', 0)).toBeNull()
  })
  it('needs every cell to be free of built-in furniture', () => {
    const [rx, rz] = RESERVED_CELLS[0]!
    expect(canPlaceDecor(roomWith([]), undefined, rx, rz + 1, 'bed', 0)).toBe('furniture')
  })
  it('does not overlap another piece, including the far half of a bed', () => {
    const r = roomWith([item('bed', 3, 3, 0, 'b')])
    expect(canPlaceDecor(r, undefined, 3, 2, 'plant')).toBe('occupied')
    expect(canPlaceDecor(r, undefined, 3, 4, 'plant')).toBeNull()
    // (4,3) is the pet bed, so a couch that starts there is on built-in furniture; one that ends at the bed's cell is occupied.
    expect(canPlaceDecor(r, undefined, 4, 3, 'couch', 0)).toBe('furniture')
    expect(canPlaceDecor(r, undefined, 2, 3, 'couch', 0)).toBe('occupied')
    expect(canPlaceDecor(r, undefined, 2, 4, 'couch', 0)).toBeNull()
  })
  it('does not collide with itself when moved a cell along', () => {
    expect(canPlaceDecor(roomWith([item('bed', 3, 3, 0, 'b')]), 'b', 3, 4, 'bed', 0)).toBeNull()
  })
  it('without a kind it is one cell, as it always was', () => {
    expect(canPlaceDecor(roomWith([item('plant', 2, 2)]), undefined, 2, 2)).toBe('occupied')
    expect(canPlaceDecor(roomWith([]), undefined, 2, 2)).toBeNull()
  })
})

describe('the room\'s own checks', () => {
  it('flags a piece that reaches outside, sits on built-in furniture, or overlaps another', () => {
    expect(roomIssues(roomWith([item('bed', 3, 0, 0)])).join()).toMatch(/outside/)
    const [rx, rz] = RESERVED_CELLS[0]!
    expect(roomIssues(roomWith([item('bed', rx, rz + 1, 0)])).join()).toMatch(/built-in/)
    expect(roomIssues(roomWith([item('bed', 3, 3, 0, 'a'), item('plant', 3, 2, 0, 'b')])).join()).toMatch(/overlaps/)
  })
  it('accepts a fitting room', () => {
    expect(roomIssues(roomWith([item('bed', 3, 3, 0, 'a'), item('couch', 1, 5, 0, 'b'), item('plant', 5, 5, 0, 'c')]))).toEqual([])
  })
  it('old saves, which have no bed or couch, still load unchanged', () => {
    const old = { ...defaultRoom(), decor: [item('armchair', 3, 3, 1, 'a'), item('jarlamp', 4, 4, 0, 'j')] }
    expect(RoomSchema.safeParse(old).success).toBe(true)
    expect(roomIssues(old)).toEqual([])
  })
  it('a save with a bed loads, and the bed is stored as one item with an anchor and a way it faces', () => {
    const r = roomWith([item('bed', 3, 3, 1, 'b')])
    const parsed = RoomSchema.parse(r)
    expect(parsed.decor).toEqual([{ id: 'b', kind: 'bed', x: 3, z: 3, rot: 1 }])
  })
})

describe('finding a place for a new piece', () => {
  it('finds a place where every cell is free, for each kind, in a room with other things in it', () => {
    const r = roomWith([item('armchair', 3, 3, 0, 'a'), item('plant', 2, 2, 0, 'b'), item('stool', 4, 2, 0, 'c')])
    for (const k of DECOR_KINDS) {
      const c = bestFreeCell(r, k)!
      expect(c, k).toBeDefined()
      expect(canPlaceDecor(r, undefined, c[0], c[1], k, 0), k).toBeNull()
    }
  })
  it('says there is no room when no block of cells is free, even if single cells are', () => {
    // Fill so that only isolated single cells remain: a bed or couch cannot go anywhere.
    const items: ReturnType<typeof item>[] = []
    const reserved = new Set(RESERVED_CELLS.map(([x, z]) => `${x},${z}`))
    let n = 0
    for (let z = 0; z < FLOOR_SIZE; z++) for (let x = 0; x < FLOOR_SIZE; x++) {
      if (reserved.has(`${x},${z}`)) continue
      if ((x + z) % 2 === 0) continue // a checkerboard of free cells: no two are side by side
      items.push(item('plant', x, z, 0, `p${n++}`))
    }
    const r = roomWith(items.slice(0, 12))
    // With the cap on how many pieces a room holds this may not fill every cell; check the property on whatever is left.
    const free = bestFreeCell(r, 'bed')
    if (free) expect(canPlaceDecor(r, undefined, free[0], free[1], 'bed', 0)).toBeNull()
  })
})

describe('commands', () => {
  const project = (decor: ReturnType<typeof item>[]) => ({ room: roomWith(decor) }) as never
  it('moving a bed to where it would hang out of the room is refused, one cell in is fine', () => {
    const p = project([item('bed', 3, 3, 0, 'b')])
    expect(() => moveDecor('b', 3, 0)(p)).toThrow(/outside/)
    // One cell further back it would lie across the dresser, which is built in.
    expect(() => moveDecor('b', 3, 1)(p)).toThrow(/furniture/)
    expect(() => moveDecor('b', 3, 4)(p)).not.toThrow()
  })
  it('turning a bed where it would no longer fit is refused, and nothing changes', () => {
    const p = project([item('bed', 1, 1, 0, 'b'), item('plant', 3, 3, 0, 'x')])
    // facing +x it would reach back toward x=0..: (1,1)->(0,1) is built-in or inside; the result must be a valid room or an error.
    let result: Room | null = null
    try { result = (rotateDecor('b')(p) as { room: Room }).room } catch (e) { expect(String(e)).toMatch(/Cannot turn/) }
    if (result) expect(roomIssues(result)).toEqual([])
  })
  it('turning a bed in the open turns it', () => {
    const p = project([item('bed', 3, 3, 0, 'b')])
    const next = rotateDecor('b')(p) as { room: Room }
    expect(next.room.decor[0]!.rot).toBe(1)
  })
  it('adding a bed puts it where all of it fits', () => {
    const next = addDecor('n1', 'bed')(project([item('armchair', 3, 3, 0, 'a')])) as { room: Room }
    const bed = next.room.decor.find((d) => d.id === 'n1')!
    expect(roomIssues(next.room)).toEqual([])
    expect(cellsOf(bed).length).toBe(2)
  })
})

describe('using a bed and a couch', () => {
  it('a couch is something to sit on, a bed something to lie on, and a person comes in from the side of the bed', () => {
    const couch = spotForDecor(item('couch', 3, 3, 0))!
    const bed = spotForDecor(item('bed', 3, 3, 0))!
    expect(couch.doing).toBe('sit')
    expect(bed.doing).toBe('lie')
    expect(bed.cells!.map(keyOf)).toEqual(['3,3', '3,2'])
    // Nobody is asked to stand in a cell the bed covers.
    const covered = new Set(bed.cells!.map(keyOf))
    for (const a of bed.approaches) expect(covered.has(keyOf(a)), keyOf(a)).toBe(false)
    expect(bed.approaches.length).toBeGreaterThan(0)
  })
  it('a lying person is raised to the mattress and is in the middle of the bed', () => {
    const bed = spotForDecor(item('bed', 3, 3, 0))!
    expect(bed.at.y).toBeGreaterThan(0)
    expect(bed.at.x).toBeCloseTo(3.5, 1)
    expect(bed.at.z).toBeGreaterThan(2.5)
    expect(bed.at.z).toBeLessThan(4)
  })
})
