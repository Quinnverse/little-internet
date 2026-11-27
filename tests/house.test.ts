import { describe, expect, it } from 'vitest'
import {
  HOUSE_SPECS,
  SLOT_GROUPS,
  canPlaceDecor,
  defaultRoom,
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
  let id = 0
  for (let z = 0; z < 6 && room.decor.length < n; z++) {
    for (let x = 0; x < 6 && room.decor.length < n; x++) {
      if (canPlaceDecor(room, undefined, x, z) === null) {
        room.decor.push({ id: `d${id++}`, kind: 'plant', x, z, rot: 0 } as DecorItem)
      }
    }
  }
  return room
}

describe('cabin and villa are different homes, not a colour swap', () => {
  it('publishes the numbers the picker promises', () => {
    expect(HOUSE_SPECS.cabin).toEqual({ cells: 26, areas: 1, decor: 12, slots: 18 })
    expect(HOUSE_SPECS.villa).toEqual({ cells: 26, areas: 2, decor: 16, slots: 20 })
    expect(HOUSE_SPECS.villa.decor).toBeGreaterThan(HOUSE_SPECS.cabin.decor)
    expect(HOUSE_SPECS.villa.areas).toBe(2)
  })

  it('enforces the furniture limit per house', () => {
    expect(roomIssues(roomWith('cabin', 12))).toEqual([])
    expect(roomIssues(roomWith('cabin', 13))).toHaveLength(1)
    expect(roomIssues(roomWith('villa', 16))).toEqual([])
    expect(maxDecorFor('cabin')).toBe(12)
    expect(maxDecorFor('villa')).toBe(16)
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
    const villa = roomWith('villa', 16, [{ id: 'm1', kind: 'book', postId: 'p1', slot: 'ledge-1' }])
    const before = JSON.stringify(villa)
    expect(houseSwitchIssues(villa, 'cabin').sort()).toEqual(['furniture:4', 'keepsakes:1'])
    expect(houseSwitchIssues(villa, 'villa')).toEqual([])
    expect(JSON.stringify(villa)).toBe(before)
    // The cabin's own furniture comes along when moving up to a villa.
    expect(houseSwitchIssues(roomWith('cabin', 12), 'villa')).toEqual([])
  })
})
