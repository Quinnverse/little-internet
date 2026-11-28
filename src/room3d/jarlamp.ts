import * as THREE from 'three'
import type { BuildCtx } from './builders.ts'
import { glowTexture } from './materials.ts'

/**
 * A jar of fireflies on the floor: a glass jar, a cork, a loose cloud of small warm lights, and a real soft light.
 *
 * Built from primitives so it needs no model file, and shared by both room renderers (the Blender kit and the code-drawn
 * fallback) so it looks the same in the app and on a visitor's page. It looks the same whatever the owner has caught: how
 * many fireflies they have is private and never reaches the room data.
 */
export function buildJarLamp(ctx: BuildCtx): THREE.Group {
  const g = new THREE.Group()
  // Tells the room's palette pass to leave this alone: the warm light is the point.
  g.userData.calmed = true

  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.15, 0.36, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: '#dff3ee', transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.0, side: THREE.DoubleSide, depthWrite: false }),
  )
  glass.position.y = 0.2
  g.add(glass)

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.025, 24), new THREE.MeshStandardMaterial({ color: '#cfe6e0', transparent: true, opacity: 0.55, roughness: 0.15 }))
  base.position.y = 0.0125
  g.add(base)

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 8, 24), new THREE.MeshStandardMaterial({ color: '#e9f6f2', transparent: true, opacity: 0.6, roughness: 0.2 }))
  rim.rotation.x = Math.PI / 2
  rim.position.y = 0.38
  g.add(rim)

  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.07, 18), new THREE.MeshStandardMaterial({ color: '#b98a5c', roughness: 0.95 }))
  cork.position.y = 0.415
  g.add(cork)

  // The fireflies: small emissive beads in a loose cloud. A fixed pattern, so every client and every export agrees.
  const bead = new THREE.MeshStandardMaterial({ color: '#fff0a8', emissive: '#ffe070', emissiveIntensity: 1.6, roughness: 0.5 })
  ctx.glows.push({ mat: bead, day: 0.7, night: 2.4 })
  const spots: [number, number, number, number][] = [
    [0.0, 0.2, 0.0, 0.026], [0.07, 0.3, 0.03, 0.02], [-0.07, 0.14, 0.05, 0.022], [0.05, 0.1, -0.07, 0.018],
    [-0.05, 0.27, -0.06, 0.02], [0.09, 0.2, 0.0, 0.016], [-0.09, 0.22, -0.02, 0.016], [0.0, 0.33, 0.07, 0.015],
  ]
  for (const [x, y, z, r] of spots) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), bead)
    m.position.set(x, y, z)
    g.add(m)
  }

  // A small, soft, warm light with a halo, driven by the room like every other lamp (on when lamps are on, stronger at night).
  const light = new THREE.PointLight('#ffe08a', 1.1, 3.4, 1.7)
  light.position.set(0, 0.24, 0)
  light.userData.base = 1.1
  g.add(light)
  ctx.lamps.push(light)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffe08a', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }))
  halo.name = 'lamp-halo'
  halo.scale.setScalar(0.62)
  halo.position.copy(light.position)
  light.userData.halo = halo
  g.add(halo)
  // The room is big and the camera is far: a jar the size of a real one would be a speck.
  g.scale.setScalar(1.8)
  return g
}
