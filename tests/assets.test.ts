import { describe, expect, it } from 'vitest'
import { ASSETS, DECOR_ASSET, INDOOR_K, PERSON_SOURCE_HEIGHT, approachOffset, assetById, assetForDecor, facingOf, seatOffset, unlicensed } from '../src/room3d/assets.ts'
import { DECOR_KINDS } from '../src/core/room.ts'
import { MODELS_B64 } from '../src/room3d/models.generated.ts'

const MODEL_NAMES = Object.keys(MODELS_B64)

describe('the asset registry', () => {
  it('gives every asset a unique, stable id', () => {
    const ids = ASSETS.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('records a source, author, licence and url for every asset', () => {
    expect(unlicensed()).toEqual([])
  })

  it('only maps decor kinds that the room can actually save', () => {
    for (const kind of Object.keys(DECOR_ASSET)) expect(DECOR_KINDS).toContain(kind)
  })

  it('points every mapped kind at an asset that exists and has an embedded model', () => {
    for (const kind of Object.keys(DECOR_ASSET) as (keyof typeof DECOR_ASSET)[]) {
      const a = assetForDecor(kind)
      expect(a, kind).toBeDefined()
      expect(a!.load).toBe('embedded')
      expect(MODEL_NAMES, `${kind} -> ${a!.file}`).toContain(a!.file)
    }
  })

  it('names an older model to fall back to, and that model is still embedded', () => {
    for (const a of ASSETS.filter((x) => x.type === 'furniture')) {
      expect(a.fallback, a.id).toBeTruthy()
      expect(MODEL_NAMES, `${a.id} fallback`).toContain(a.fallback)
    }
  })

  it('looks assets up by id and returns nothing for an unknown id', () => {
    expect(assetById('furniture.armchair')?.file).toBe('kk_armchair_pillows')
    expect(assetById('furniture.nope')).toBeUndefined()
  })

  it('leaves kinds that have no new asset to the older models', () => {
    expect(assetForDecor('bookcase')).toBeUndefined()
    expect(assetForDecor('jarlamp')).toBeUndefined()
  })
})

describe('seat and approach anchors', () => {
  const armchair = assetById('furniture.armchair')!

  it('puts the seat just behind the armchair origin and the approach in front, scaled by INDOOR_K', () => {
    expect(seatOffset(armchair, 0)!.z).toBeCloseTo(0.1 * INDOOR_K)
    expect(approachOffset(armchair, 0)!.z).toBeCloseTo(1.3 * INDOOR_K)
  })

  it('turns both anchors with the furniture and keeps their distance', () => {
    const d0 = Math.hypot(approachOffset(armchair, 0)!.x, approachOffset(armchair, 0)!.z)
    for (const rot of [0, 1, 2, 3]) {
      const p = approachOffset(armchair, rot)!
      expect(Math.hypot(p.x, p.z)).toBeCloseTo(d0)
    }
    const quarter = approachOffset(armchair, 1)!
    expect(quarter.x).toBeCloseTo(1.3 * INDOOR_K)
    expect(quarter.z).toBeCloseTo(0, 5)
  })

  it('a half turn flips the anchor to the other side', () => {
    const a = approachOffset(armchair, 0)!
    const b = approachOffset(armchair, 2)!
    expect(b.x).toBeCloseTo(-a.x, 5)
    expect(b.z).toBeCloseTo(-a.z, 5)
  })

  it('has no anchors for things people cannot sit on', () => {
    const lamp = assetById('furniture.floorlamp')!
    expect(seatOffset(lamp, 0)).toBeNull()
    expect(approachOffset(lamp, 0)).toBeNull()
  })

  it('faces the way the furniture faces', () => {
    expect(facingOf(0)).toBe(0)
    expect(facingOf(2)).toBeCloseTo(Math.PI)
  })
})

describe('scale', () => {
  it('uses one factor for people and furniture, so a seated person fits the chair at any value of it', () => {
    expect(INDOOR_K).toBeGreaterThan(0)
    expect(PERSON_SOURCE_HEIGHT * INDOOR_K).toBeLessThan(2)
  })
})
