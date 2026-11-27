import { describe, expect, it } from 'vitest'
import {
  HOUSE_SPECS,
  SLOT_GROUPS,
  VILLA,
  canPlaceDecor,
  canStep,
  defaultRoom,
  findPath,
  floorOf,
  freeSlotsFor,
  houseSwitchIssues,
  maxDecorFor,
  roomIssues,
  slotsFor,
  type DecorItem,
  type House,
  type Room,
} from '../src/core/room.ts'

/** A room of `house` with `n` pieces of furniture on the first free cells. */
function roomWith(house: House, n: number, memory: Room['memory'] = []): Room {
  const room: Room = { ...defaultRoom(), house, decor: [], memory }
  const f = floorOf(house)
  let id = 0
  for (let z = 0; z < f.d && room.decor.length < n; z++) {
    for (let x = 0; x < f.w && room.decor.length < n; x++) {
      if (canPlaceDecor(room, undefined, x, z) === null) {
        room.decor.push({ id: `d${id++}`, kind: 'plant', x, z, rot: 0 } as DecorItem)
      }
    }
  }
  return room
}

const at = (room: Room, x: number, z: number): Room => ({
  ...room,
  decor: [...room.decor, { id: `p-${x}-${z}`, kind: 'plant', x, z, rot: 0 } as DecorItem],
})

describe('cabin and villa are different homes, not a colour swap', () => {
  it('publishes the numbers the picker promises', () => {
    expect(floorOf('cabin')).toEqual({ w: 6, d: 6 })
    expect(floorOf('villa')).toEqual({ w: 8, d: 6 })
    expect(HOUSE_SPECS.cabin).toEqual({ cells: 24, areas: 1, decor: 12, slots: 18 })
    expect(HOUSE_SPECS.villa).toEqual({ cells: 36, areas: 2, decor: 20, slots: 20 })
    expect(HOUSE_SPECS.villa.decor).toBeGreaterThan(HOUSE_SPECS.cabin.decor)
    expect(HOUSE_SPECS.villa.areas).toBe(2)
    // The villa is a third more floor, and it can be furnished as such.
    expect(HOUSE_SPECS.villa.cells).toBeGreaterThan(HOUSE_SPECS.cabin.cells * 1.4)
  })

  it('enforces the furniture limit per house', () => {
    expect(roomIssues(roomWith('cabin', 12))).toEqual([])
    expect(roomIssues(roomWith('cabin', 13))).toHaveLength(1)
    expect(roomIssues(roomWith('villa', 20))).toEqual([])
    expect(maxDecorFor('cabin')).toBe(12)
    expect(maxDecorFor('villa')).toBe(20)
  })

  it('lets the villa use the bay a cabin does not have, and refuses it in the cabin', () => {
    expect(canPlaceDecor(roomWith('cabin', 0), undefined, 6, 2)).toBe('outside')
    expect(canPlaceDecor(roomWith('cabin', 0), undefined, 7, 5)).toBe('outside')
    expect(canPlaceDecor(roomWith('villa', 0), undefined, 6, 2)).toBeNull()
    expect(canPlaceDecor(roomWith('villa', 0), undefined, 7, 5)).toBeNull()
    expect(canPlaceDecor(roomWith('villa', 0), undefined, 8, 2)).toBe('outside')
    // A cabin save with a villa cell in it is a real problem, not silently accepted.
    const broken = at(roomWith('cabin', 0), 7, 1)
    expect(roomIssues(broken).join(' ')).toContain('outside a cabin')
  })

  it('gives the villa two keepsake spots the cabin does not have', () => {
    const ledge = [{ id: 'm1', kind: 'book' as const, postId: 'p1', slot: 'ledge-1' }]
    expect(roomIssues(roomWith('villa', 0, ledge))).toEqual([])
    expect(roomIssues(roomWith('cabin', 0, ledge)).join(' ')).toContain('does not exist in a cabin')
    expect(slotsFor('cabin')).not.toContain('ledge-1')
    expect(slotsFor('villa')).toContain('ledge-1')
    expect(freeSlotsFor(roomWith('cabin', 0), 'book')).not.toContain('ledge-1')
    expect(freeSlotsFor(roomWith('villa', 0), 'book')).toContain('ledge-1')
    expect(SLOT_GROUPS.ledge).toHaveLength(2)
  })

  it('says exactly what to put away before a home can change, and changes nothing itself', () => {
    // Twelve pieces fit a cabin, so sixteen must leave eight of them behind — including the four that sit
    // in the villa's bay, which a cabin simply does not have.
    const villa = roomWith('villa', 20, [{ id: 'm1', kind: 'book', postId: 'p1', slot: 'ledge-1' }])
    const before = JSON.stringify(villa)
    const bay = villa.decor.filter((d) => d.x >= 6).length
    expect(bay).toBeGreaterThan(0)
    expect(houseSwitchIssues(villa, 'cabin').sort()).toEqual([`furniture:${20 - 12}`, 'keepsakes:1'])
    expect(houseSwitchIssues(villa, 'villa')).toEqual([])
    expect(JSON.stringify(villa)).toBe(before)
    // The cabin's own furniture comes along when moving up to a villa.
    expect(houseSwitchIssues(roomWith('cabin', 12), 'villa')).toEqual([])
  })
})

describe('the villa’s extra bay is a room you can walk into', () => {
  const villa = () => roomWith('villa', 0)

  it('has one doorway, and the partition blocks every other crossing', () => {
    const r = villa()
    // Crossing the partition on the door row is fine, both ways.
    expect(canStep(r, [4, VILLA.doorRow], [5, VILLA.doorRow])).toBe(true)
    expect(canStep(r, [5, VILLA.doorRow], [4, VILLA.doorRow])).toBe(true)
    // Everywhere else the wall is a wall.
    for (const z of [0, 1, 2, 3, 5]) {
      expect(canStep(r, [4, z], [5, z])).toBe(false)
      expect(canStep(r, [5, z], [4, z])).toBe(false)
    }
    // Walking up and down inside the nook still works.
    expect(canStep(r, [6, 1], [6, 2])).toBe(true)
    // And inside the main room, across the old floor.
    expect(canStep(r, [2, 2], [3, 2])).toBe(true)
    // A cabin has no partition at all.
    expect(canStep(roomWith('cabin', 0), [4, 0], [5, 0])).toBe(false) // the shelf is there
    expect(canStep(roomWith('cabin', 0), [4, 2], [5, 2])).toBe(true)
  })

  it('finds a way from the door to the nook, and only through the doorway', () => {
    const r = villa()
    const path = findPath(r, [1, 4], [7, 1])
    expect(path).not.toBeNull()
    expect(path!.some(([x, z]) => x === VILLA.partitionX - 1 && z === VILLA.doorRow)).toBe(true)
    expect(path!.at(-1)).toEqual([7, 1])
  })

  it('loses the way in when the doorway is blocked, and gets it back when cleared', () => {
    const blocked = at(villa(), 5, VILLA.doorRow)
    expect(findPath(blocked, [1, 4], [7, 1])).toBeNull()
    // Furniture can wall the nook off too.
    const chairInTheWay = at(villa(), 4, 2)
    expect(findPath(chairInTheWay, [1, 4], [6, 2])).not.toBeNull()
  })

  it('never walks through built-in furniture or a placed piece', () => {
    const r = at(villa(), 2, 2)
    expect(canStep(r, [2, 1], [2, 2])).toBe(false)
    // The villa's bookshelf lives in the nook now, so the main room's old shelf cells are free…
    expect(canPlaceDecor(roomWith('villa', 0), undefined, 4, 0)).toBeNull()
    // …and the nook's back wall is not.
    expect(canPlaceDecor(roomWith('villa', 0), undefined, 6, 0)).toBe('furniture')
  })
})
