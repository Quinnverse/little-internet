import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Asking for a person twice before the first has loaded (the mirror's choice and the look both do it) used to leave two
 * figures in the avatar's group: the late one stayed behind with nothing driving it, and showed the moment the real one lay
 * down. These tests hold the load back and release it in the order that caused that.
 */
type Pending = { id: string; resolve: (v: { scene: THREE.Group; clips: Map<string, THREE.AnimationClip> }) => void }
const pending: Pending[] = []

vi.mock('../src/room3d/people.ts', async (orig) => {
  const real = await orig<typeof import('../src/room3d/people.ts')>()
  return {
    ...real,
    loadPerson: (id: string) => new Promise((resolve) => pending.push({ id, resolve: resolve as Pending['resolve'] })),
    fitScale: () => 1,
    skinnedBounds: () => null,
  }
})

const { Avatar } = await import('../src/room3d/avatar.ts')

const figure = (name: string) => {
  const g = new THREE.Group()
  g.name = name
  return { scene: g, clips: new Map<string, THREE.AnimationClip>() }
}
const figures = (a: InstanceType<typeof Avatar>) => a.group.children.filter((c) => c.name.startsWith('fig-'))
const settle = () => new Promise((r) => setTimeout(r, 0))

describe('loading the animated person', () => {
  beforeEach(() => { pending.length = 0 })

  it('puts in exactly one figure when two loads are asked for and the first finishes last', async () => {
    const a = new Avatar(false, 'warm')
    a.setPerson('mage')
    expect(pending.map((p) => p.id)).toEqual(['hooded', 'mage'])
    pending[1]!.resolve(figure('fig-mage'))
    await settle()
    pending[0]!.resolve(figure('fig-hooded'))
    await settle()
    expect(figures(a).map((c) => c.name)).toEqual(['fig-mage'])
  })

  it('puts in exactly one figure when they finish in order, and it is the last one asked for', async () => {
    const a = new Avatar(false, 'warm')
    a.setPerson('knight')
    pending[0]!.resolve(figure('fig-hooded'))
    await settle()
    pending[1]!.resolve(figure('fig-knight'))
    await settle()
    expect(figures(a).map((c) => c.name)).toEqual(['fig-knight'])
  })

  it('switching person after one has loaded replaces it', async () => {
    const a = new Avatar(false, 'warm')
    pending[0]!.resolve(figure('fig-hooded'))
    await settle()
    expect(figures(a)).toHaveLength(1)
    a.setPerson('rogue')
    pending[1]!.resolve(figure('fig-rogue'))
    await settle()
    expect(figures(a).map((c) => c.name)).toEqual(['fig-rogue'])
  })

  it('a figure that arrives after the avatar was disposed is not added', async () => {
    const a = new Avatar(false, 'warm')
    a.dispose()
    pending[0]!.resolve(figure('fig-late'))
    await settle()
    expect(figures(a)).toHaveLength(0)
  })
})
