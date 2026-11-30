// growth: the little plant as a small 3D object, one model per stage. Only primitives (no files); no stored data is read here.
import * as THREE from 'three'
import { ball, cyl, mat, place } from '../room3d/materials.ts'
import { speciesOf } from './growth.ts'

const GREENS = ['#4f9566', '#63ab74', '#3f8458', '#74b27d']

function leaf(len: number, color: string): THREE.Mesh {
  const m = ball(1, color)
  m.scale.set(len * 0.34, len, len * 0.1)
  return m
}

/** A leaf hanging off the stem at height `y`, pointing out by `angle` and tilted up by `tilt`. */
function leafAt(len: number, y: number, angle: number, tilt: number, color: string): THREE.Group {
  const arm = new THREE.Group()
  const l = leaf(len, color)
  l.position.set(0, len * 0.9, 0)
  const pivot = new THREE.Group()
  pivot.add(l)
  pivot.rotation.z = -tilt
  arm.add(pivot)
  arm.position.y = y
  arm.rotation.y = angle
  return arm
}

/**
 * The plant at a stage 0..4 (seed, sprout, small, leafy, blooming), standing on y = 0 in a terracotta pot, about 0.3 wide.
 * Out-of-range stages are clamped, so a bad number cannot make a broken model.
 */
export function buildGrowthPlant(stage: number, speciesId?: string): THREE.Group {
  const s = Math.max(0, Math.min(4, Math.round(Number.isFinite(stage) ? stage : 0)))
  const sp = speciesOf(speciesId ?? '')
  const g = new THREE.Group()
  g.name = `growth-plant-${s}`
  g.add(place(cyl(0.2, 0.15, 0.3, '#d98a6c'), 0, 0.15, 0))
  g.add(place(cyl(0.22, 0.2, 0.04, '#c97a5d'), 0, 0.3, 0))
  g.add(place(cyl(0.185, 0.185, 0.03, '#4b3626'), 0, 0.325, 0))
  const top = 0.34
  if (s === 0) {
    const mound = ball(0.12, '#5a4230'); mound.scale.set(1, 0.3, 1)
    g.add(place(mound, 0, top, 0))
    const seed = ball(0.04, '#8b6b3e'); seed.scale.set(1.1, 0.7, 0.8)
    g.add(place(seed, 0.02, top + 0.03, 0.01))
    return g
  }
  const stemH = [0, 0.12, 0.3, 0.5, 0.62][s]!
  const stem = cyl(0.014 + s * 0.004, 0.02 + s * 0.005, stemH, '#4a8a5a', 10)
  g.add(place(stem, 0, top + stemH / 2, 0))
  if (s === 1) {
    for (let i = 0; i < 2; i++) g.add(leafAt(0.1, top + stemH - 0.02, i * Math.PI + 0.6, 1.0, GREENS[i]!))
    return g
  }
  const leaves = [0, 0, 5, 9, 11][s]!
  const len = [0, 0, 0.14, 0.2, 0.22][s]!
  for (let i = 0; i < leaves; i++) {
    const t = i / leaves
    g.add(leafAt(len * (1.05 - t * 0.45), top + 0.05 + stemH * (0.15 + 0.8 * t), i * 2.4 + 0.3, 0.7 + (1 - t) * 0.35, GREENS[i % GREENS.length]!))
  }
  if (s === 4) {
    const head = new THREE.Group()
    const petals = sp.id === 'lavender' ? 7 : 10
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2
      const p = ball(1, sp.bloom, { emissive: sp.bloom, emissiveIntensity: 0.12 })
      p.scale.set(0.09, 0.03, 0.045)
      p.position.set(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1)
      p.rotation.y = -a
      head.add(p)
    }
    const centre = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), mat(sp.centre))
    centre.scale.y = 0.6
    centre.castShadow = true
    head.add(centre)
    head.position.set(0, top + stemH + 0.03, 0)
    head.rotation.x = -0.25
    g.add(head)
  }
  return g
}
