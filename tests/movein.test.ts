import { describe, expect, it } from 'vitest'
import { HOME_CHOICES, MOVEIN_BEATS, MOVEIN_STEPS, STARTER_KITS, nextMoveinStep, starterKit } from '../src/core/movein.ts'
import { DECOR_KINDS, canPlaceDecor, defaultRoom, firstFreeCell } from '../src/core/room.ts'

describe('the opening of a home', () => {
  it('is three beats, each with a title and a line in both languages', () => {
    expect(MOVEIN_BEATS).toHaveLength(3)
    for (const b of MOVEIN_BEATS) {
      expect(b.title.en.length).toBeGreaterThan(8)
      expect(b.title.zh.length).toBeGreaterThan(4)
      expect(b.body.en.length).toBeGreaterThan(8)
      expect(b.body.zh.length).toBeGreaterThan(4)
    }
    // The beats must not all say the same thing.
    expect(new Set(MOVEIN_BEATS.map((b) => b.title.en)).size).toBe(3)
  })

  it('moves through three steps and then stops', () => {
    expect(MOVEIN_STEPS).toEqual(['who', 'carry', 'home'])
    expect(nextMoveinStep('who')).toBe('carry')
    expect(nextMoveinStep('carry')).toBe('home')
    expect(nextMoveinStep('home')).toBeNull()
  })

  it('offers three things to carry in, and each is a real piece of furniture', () => {
    expect(STARTER_KITS).toHaveLength(3)
    for (const k of STARTER_KITS) {
      expect(DECOR_KINDS).toContain(k.kind)
      expect(k.label.en.length).toBeGreaterThan(3)
      expect(k.label.zh.length).toBeGreaterThan(2)
    }
    // An unknown id never leaves you without a choice.
    expect(starterKit('nonsense').id).toBe(STARTER_KITS[0]!.id)
    expect(starterKit(STARTER_KITS[1]!.id).kind).toBe(STARTER_KITS[1]!.kind)
  })

  it('puts the thing you carried on a free floor cell of the house you chose', () => {
    for (const house of ['cabin', 'villa'] as const) {
      const room = { ...defaultRoom(), house, decor: [] }
      const spot = firstFreeCell(room)
      expect(spot).toBeDefined()
      expect(canPlaceDecor(room, undefined, spot![0], spot![1])).toBeNull()
    }
  })

  it('describes both houses, and says what makes the villa different', () => {
    expect(HOME_CHOICES.map((h) => h.id)).toEqual(['cabin', 'villa'])
    const villa = HOME_CHOICES.find((h) => h.id === 'villa')!
    expect(villa.body.en.toLowerCase()).toContain('nook')
    expect(villa.body.zh).toContain('阅读角')
  })
})
