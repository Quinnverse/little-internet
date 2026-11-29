import { describe, expect, it } from 'vitest'
import { DECOR_HEIGHT, DECOR_KINDS, FLOOR_SIZE, RESERVED_CELLS, bestFreeCell, canPlaceDecor, cellsOf, defaultRoom, roomIssues, type DecorKind, type Room } from '../src/core/room.ts'

const roomWith = (items: [DecorKind, number, number][]): Room => ({
  ...defaultRoom(),
  decor: items.map(([kind, x, z], i) => ({ id: `d${i}`, kind, x, z, rot: 0 })),
})
const reserved = new Set(RESERVED_CELLS.map(([x, z]) => `${x},${z}`))

describe('where a new item goes', () => {
  it('is deterministic: the same room and kind give the same cell', () => {
    const r = roomWith([['armchair', 3, 3]])
    expect(bestFreeCell(r, 'jarlamp')).toEqual(bestFreeCell(r, 'jarlamp'))
  })

  it('never picks a taken or built-in cell', () => {
    const r = roomWith([['plant', 2, 2], ['stool', 3, 2], ['basket', 2, 3]])
    for (const kind of DECOR_KINDS) {
      const c = bestFreeCell(r, kind)!
      expect(reserved.has(`${c[0]},${c[1]}`)).toBe(false)
      expect(r.decor.some((d) => d.x === c[0] && d.z === c[1])).toBe(false)
    }
  })

  it('does not put a small thing directly behind a taller one when there is room elsewhere', () => {
    // An armchair at (3,3): the cells directly behind it (lower x and z) would hide a lamp from the viewer.
    const r = roomWith([['armchair', 3, 3]])
    const [x, z] = bestFreeCell(r, 'jarlamp')!
    const hiddenBy = (dx: number, dz: number) => x + dx === 3 && z + dz === 3
    expect(hiddenBy(1, 0) || hiddenBy(0, 1) || hiddenBy(1, 1)).toBe(false)
  })

  it('avoids the front row, which the frame cuts off, while there are other free cells', () => {
    const r = roomWith([])
    for (const kind of DECOR_KINDS) expect(bestFreeCell(r, kind)![1]).toBeLessThan(FLOOR_SIZE - 1)
  })

  it('does not hide a shorter thing behind a taller one: a tall lamp keeps off the cell in front of a basket', () => {
    const r = roomWith([['basket', 2, 2]])
    const [x, z] = bestFreeCell(r, 'floorlamp')!
    // (3,2), (2,3) and (3,3) are in front of the basket; the lamp is taller and would hide it.
    expect([`${x},${z}`]).not.toContain('3,2')
    expect([`${x},${z}`]).not.toContain('2,3')
    expect([`${x},${z}`]).not.toContain('3,3')
  })

  it('still finds a place until no block big enough is left, and says so when there is none', () => {
    let r = roomWith([])
    let covered = 0
    for (let i = 0; i < FLOOR_SIZE * FLOOR_SIZE; i++) {
      const kind = DECOR_KINDS[i % DECOR_KINDS.length]!
      const c = bestFreeCell(r, kind)
      if (!c) break
      // Everything the piece covers was free, and inside the room.
      expect(canPlaceDecor(r, undefined, c[0], c[1], kind, 0), `${kind} at ${c}`).toBeNull()
      const item = { id: `n${i}`, kind, x: c[0], z: c[1], rot: 0 }
      covered += cellsOf(item).length
      r = { ...r, decor: [...r.decor, item] }
    }
    // Every cell that was filled is a cell that was free: none twice, none built in, none outside.
    expect(roomIssues(r)).toEqual([])
    expect(covered).toBeLessThanOrEqual(FLOOR_SIZE * FLOOR_SIZE - RESERVED_CELLS.length)
    expect(covered).toBeGreaterThan(FLOOR_SIZE * FLOOR_SIZE - RESERVED_CELLS.length - 8)
    // Nothing that covers one cell is turned away while a single free cell remains.
    const left = FLOOR_SIZE * FLOOR_SIZE - RESERVED_CELLS.length - covered
    if (left > 0) expect(bestFreeCell(r, 'plant')).toBeDefined()
    else expect(bestFreeCell(r, 'plant')).toBeUndefined()
  })

  it('every kind has a height', () => {
    for (const k of DECOR_KINDS) expect(DECOR_HEIGHT[k]).toBeGreaterThan(0)
  })
})
