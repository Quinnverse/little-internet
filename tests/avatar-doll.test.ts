import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Avatar } from '../src/room3d/avatar.ts'
import { LOOKS } from '../src/room3d/doll.ts'

/**
 * The owner is drawn in code (room3d/doll.ts), not loaded from the adventurer models: the hooded bodies read as garden
 * gnomes beside a sofa and showed the back of a hood for whole sessions. These tests hold the two things that used to go
 * wrong: a second figure appearing when the look changed, and a face that never comes to the viewer.
 */

const dressOf = (a: Avatar) => {
  const runs: THREE.Material[] = []
  a.group.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && m.material) for (const x of Array.isArray(m.material) ? m.material : [m.material]) runs.push(x)
  })
  return runs
}

describe('the owner is one doll', () => {
  it('puts exactly one figure in the group, and keeps it when the look changes', () => {
    const a = new Avatar(false, 'warm')
    expect(a.group.children.filter((c) => c.userData.pick === 'avatar' || c.type === 'Group').length).toBeGreaterThan(0)
    const before = a.group.children.length
    a.setPerson('mage')
    a.setPerson('knight')
    // A load that finishes late used to leave a second figure behind: there is nothing to load now, so the count holds.
    expect(a.group.children.length).toBe(before)
    expect(a.lookId).toBe('rose')
  })

  it('maps each old person id onto its own look, so the mirror is not a colour wheel', () => {
    const looks = new Set<string>()
    for (const id of ['hooded', 'rogue', 'mage', 'knight', 'barbarian'] as const) {
      const a = new Avatar(false, 'warm')
      a.setPerson(id)
      looks.add(a.lookId)
    }
    expect(looks.size).toBe(5)
  })

  it('wears the palette it was given', () => {
    const a = new Avatar(false, 'warm')
    a.setPerson('knight')
    const hex = dressOf(a).map((m) => (m as THREE.MeshStandardMaterial).color?.getHexString()).filter(Boolean)
    expect(hex).toContain(LOOKS.rose.dress.replace('#', ''))
  })

  it('turns its head to whoever is holding the camera once it stops', () => {
    const a = new Avatar(false, 'warm')
    a.place(3, 3)
    a.face(0) // facing +z, away from a viewer standing at -z
    a.gazeAt = new THREE.Vector3(3, 1.2, -3)
    for (let i = 0; i < 90; i++) a.update(1 / 60, i / 60)
    // The head comes round past the shoulder toward the viewer, and the chest follows a little.
    const head = a.group.getObjectByName('head')
    expect(head).toBeTruthy()
    expect(Math.abs(head!.rotation.y)).toBeGreaterThan(0.5)
    expect(Math.abs(head!.rotation.y)).toBeLessThanOrEqual(0.86)
  })

  it('folds into a chair when it is asked to sit, and keeps the knees there', () => {
    const a = new Avatar(false, 'warm')
    a.place(3, 3)
    a.pose = 'sit'
    for (let i = 0; i < 40; i++) a.update(1 / 60, i / 60)
    const legs = a.group.getObjectByName('head')!.parent!.children.filter((c) => c.type === 'Group')
    // The two hip groups are the ones that carry a shoe; both knees come up, and stay up.
    const bent = legs.filter((g) => Math.abs(g.rotation.x) > 1.3)
    expect(bent.length).toBe(2)
    expect(a.pose).toBe('sit')
  })

  it('gives a reach a moment to be seen instead of finishing in one frame', () => {
    const a = new Avatar(false, 'warm')
    a.pose = 'use'
    a.update(1 / 60, 0)
    expect(a.poseDone()).toBe(false)
    for (let i = 0; i < 40; i++) a.update(1 / 60, i / 60)
    expect(a.poseDone()).toBe(true)
    // standing still is always "done": it is a state, not an action
    a.pose = 'stand'
    a.update(1 / 60, 1)
    expect(a.poseDone()).toBe(true)
  })

  it('waves, then puts the hand down again', () => {
    const a = new Avatar(false, 'warm')
    a.wave()
    expect(a.pose).toBe('wave')
    for (let i = 0; i < 200; i++) a.update(1 / 60, i / 60)
    expect(a.pose).toBe('stand')
  })
})
