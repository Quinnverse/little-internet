import * as THREE from 'three'
import type { BuildCtx } from '../room3d/builders.ts'
import { heartOutline } from './patterns.ts'

/**
 * The glass heart that sits on a shelf, desk or sill: a small glowing heart on a wooden foot. Drawn in code (there is no model
 * file for it), so it is the same in the kit path and in the fallback path.
 *
 * It breathes: the room clock (`uWind`, the one the curtains use) scales it a few percent and lifts its glow. With reduced motion
 * the room does not advance that clock, so the heart simply sits there lit.
 */
export function buildHeartKeepsake(ctx: BuildCtx): THREE.Group {
  const g = new THREE.Group()
  g.name = 'heart-keepsake'

  const shape = new THREE.Shape()
  heartOutline(64).forEach((p, i) => (i === 0 ? shape.moveTo(p.x * 0.085, p.y * 0.085) : shape.lineTo(p.x * 0.085, p.y * 0.085)))
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.014, bevelSegments: 4, curveSegments: 4 })
  geo.center()

  const glass = new THREE.MeshStandardMaterial({ color: '#ff8aa6', emissive: '#ff4f7c', emissiveIntensity: 1.1, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.93 })
  glass.name = 'heart-glass'
  glass.customProgramCacheKey = () => 'li-heart-pulse'
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = { value: 0 }
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float uWind;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed *= 1.0 + 0.045 * sin(uWind * 2.4);')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uWind;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= 0.78 + 0.3 * sin(uWind * 2.4);')
    ;(glass.userData.shaders ??= [] as unknown[]) // the room's clock reads uniforms from here
    ;(glass.userData.shaders as unknown[]).push(shader)
  }
  ctx.winds.push(glass)
  ctx.glows.push({ mat: glass, day: 0.45, night: 1.3 })

  const heart = new THREE.Mesh(geo, glass)
  heart.position.y = 0.155
  heart.rotation.y = 0.18
  g.add(heart)

  const wood = new THREE.MeshStandardMaterial({ color: '#8a5a35', roughness: 0.7 })
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.022, 20), wood)
  foot.position.y = 0.011
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.05, 10), new THREE.MeshStandardMaterial({ color: '#c9a36d', roughness: 0.5, metalness: 0.2 }))
  stem.position.y = 0.047
  g.add(foot, stem)

  // A small rose-coloured light and halo, on only when it is dark, like the other lamps in the room.
  const l = new THREE.PointLight('#ff8fae', 0.7, 1.5, 1.6)
  l.position.set(0, 0.17, 0.06)
  l.userData.base = 0.7
  g.add(l)
  ctx.lamps.push(l)
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true } })
  return g
}
