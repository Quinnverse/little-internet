import * as THREE from 'three'

/**
 * The two things the plaza gets for the season: a tree that is still lit in the afternoon, and a
 * carousel that turns whether or not anyone is watching. Both are built from the same flat-shaded
 * primitives as the rest of the outdoors, so they read as objects in this world, not as decorations
 * dropped in from another one.
 */

export type Prop = { group: THREE.Group; tick: (t: number, dt: number) => void }

const WARM = ['#ffd79a', '#ffb066', '#ffe9c4', '#ff9e6e', '#f6e2a8']

export function buildChristmasTree(night: boolean): Prop {
  const group = new THREE.Group()
  const green = new THREE.MeshStandardMaterial({ color: night ? '#2f5544' : '#3d7050', roughness: 1, flatShading: true, emissive: night ? '#1d3a2c' : '#000000', emissiveIntensity: night ? 0.5 : 0 })
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.9, 8), new THREE.MeshStandardMaterial({ color: '#6b4a32', roughness: 1 }))
  trunk.position.y = 0.45
  group.add(trunk)
  // Four skirts, each narrower and higher, with a slight turn so the tree is not a stack of identical cones.
  for (let i = 0; i < 4; i++) {
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(1.85 - i * 0.38, 1.5, 10), green)
    skirt.position.y = 1.18 + i * 0.82
    skirt.rotation.y = i * 0.22
    group.add(skirt)
  }
  // Baubles hung where the skirts meet, so they catch the light instead of floating in the silhouette.
  const bulbs: THREE.MeshStandardMaterial[] = []
  for (let i = 0; i < 22; i++) {
    const ring = i % 4
    const a = (i / 22) * Math.PI * 2 * 3.1
    const rad = 1.72 - ring * 0.36
    const mat = new THREE.MeshStandardMaterial({ color: WARM[i % WARM.length], emissive: WARM[i % WARM.length], emissiveIntensity: night ? 0.95 : 0.5, roughness: 0.4 })
    bulbs.push(mat)
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mat)
    b.position.set(Math.cos(a) * rad, 1.28 + ring * 0.8 + Math.sin(a * 2) * 0.06, Math.sin(a) * rad)
    group.add(b)
  }
  // A star that is a star, not a ball.
  const starMat = new THREE.MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffcf6a', emissiveIntensity: night ? 1.5 : 0.8, roughness: 0.3 })
  const star = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 4), starMat)
  star.position.y = 4.44
  const star2 = star.clone()
  star2.rotation.y = Math.PI / 4
  star2.position.y = 4.36
  group.add(star, star2)
  // Tinsel: one thin gold ring where each skirt begins, so the tree reads as decorated even when the bulbs are dim.
  const tinsel = new THREE.MeshStandardMaterial({ color: '#e8c179', roughness: 0.35, metalness: 0.35, emissive: '#6b4a1c', emissiveIntensity: night ? 0.5 : 0.2 })
  for (let i = 0; i < 4; i++) {
    const r = (1.85 - i * 0.38) * 0.72
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 6, 24), tinsel)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 1.18 + i * 0.82 - 0.28
    group.add(ring)
  }
  // Three parcels at the foot, because a tree with nothing under it is a tree in a shop window.
  const paper = ['#b9503f', '#3f6f8f', '#d8a94b']
  const ribbon = new THREE.MeshStandardMaterial({ color: '#f6e6c8', roughness: 0.6 })
  for (let i = 0; i < 3; i++) {
    const w = 0.34 + i * 0.05
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26 + i * 0.04, w * 0.86), new THREE.MeshStandardMaterial({ color: paper[i], roughness: 0.85, flatShading: true }))
    const a = i * 2.1 + 0.6
    box.position.set(Math.cos(a) * 1.15, 0.13 + i * 0.02, Math.sin(a) * 1.15)
    box.rotation.y = a
    const band = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.055, w * 0.2), ribbon)
    band.position.copy(box.position)
    band.position.y += 0.05
    band.rotation.y = a
    group.add(box, band)
  }
  const light = new THREE.PointLight('#ffc27a', night ? 2.1 : 0.8, 9, 1.8)
  light.position.y = 2.6
  group.add(light)

  return {
    group,
    tick(t) {
      // One slow breath through the whole tree: the bulbs do not blink individually, the tree warms and cools.
      const k = 0.72 + 0.28 * Math.sin(t * 0.9)
      for (let i = 0; i < bulbs.length; i++) bulbs[i]!.emissiveIntensity = (night ? 0.7 : 0.34) + (((i * 7) % 5) / 5) * 0.25 * k
      starMat.emissiveIntensity = (night ? 1.2 : 0.7) + 0.35 * k
      light.intensity = (night ? 1.7 : 0.65) + 0.4 * k
    },
  }
}

export function buildCarousel(night: boolean): Prop {
  const group = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: '#b98a5c', roughness: 0.9, flatShading: true })
  const cream = new THREE.MeshStandardMaterial({ color: '#f4e3c4', roughness: 0.85, flatShading: true })
  const red = new THREE.MeshStandardMaterial({ color: '#b9503f', roughness: 0.8, flatShading: true })
  const gold = new THREE.MeshStandardMaterial({ color: '#e0b463', roughness: 0.5, metalness: 0.15 })

  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.7, 0.28, 20), wood)
  base.position.y = 0.14
  group.add(base)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.09, 8, 32), gold)
  rim.rotation.x = Math.PI / 2
  rim.position.y = 0.29
  group.add(rim)

  // Everything that turns lives in one group, so the horses, poles and canopy can never drift apart.
  const turn = new THREE.Group()
  turn.position.y = 0.28
  group.add(turn)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.2, 10), gold)
  pole.position.y = 2.1
  turn.add(pole)
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.5, 14), cream)
  canopy.position.y = 4.3
  turn.add(canopy)
  // Ribs on the canopy: alternating red wedges, the way a fairground roof is stitched.
  for (let i = 0; i < 14; i += 2) {
    const wedge = new THREE.Mesh(new THREE.ConeGeometry(2.76, 1.5, 14, 1, true, (i / 14) * Math.PI * 2, (Math.PI * 2) / 14), red)
    wedge.position.y = 4.3
    turn.add(wedge)
  }
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), gold)
  finial.position.y = 5.15
  turn.add(finial)

  const horses: { g: THREE.Group; phase: number }[] = []
  const horse = () => {
    const g = new THREE.Group()
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.42, 0.32), cream)
    body.position.y = 0.42
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.26), cream)
    neck.position.set(0.34, 0.68, 0)
    neck.rotation.z = -0.35
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.24, 0.26), cream)
    head.position.set(0.56, 0.86, 0)
    head.rotation.z = 0.2
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.28), red)
    mane.position.set(0.28, 0.8, 0)
    mane.rotation.z = -0.4
    g.add(body, neck, head, mane)
    for (const [x, z] of [[-0.28, -0.11], [0.26, -0.11], [-0.28, 0.11], [0.26, 0.11]] as const) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), wood)
      leg.position.set(x, 0.1, z)
      leg.rotation.x = z > 0 ? 0.3 : -0.3
      g.add(leg)
    }
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.36), red)
    saddle.position.set(-0.05, 0.66, 0)
    g.add(saddle)
    return g
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    const arm = new THREE.Group()
    arm.position.set(Math.cos(a) * 1.75, 0, Math.sin(a) * 1.75)
    arm.rotation.y = -a + Math.PI / 2
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.9, 8), gold)
    rod.position.y = 2.1
    arm.add(rod)
    const h = horse()
    h.position.y = 0.4
    arm.add(h)
    turn.add(arm)
    horses.push({ g: h, phase: a })
  }
  // Lights under the canopy: the only light the carousel makes on its own.
  const bulbs: THREE.MeshStandardMaterial[] = []
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    const mat = new THREE.MeshStandardMaterial({ color: '#ffe2ae', emissive: '#ffb56a', emissiveIntensity: night ? 1.2 : 0.5, roughness: 0.4 })
    bulbs.push(mat)
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat)
    b.position.set(Math.cos(a) * 2.62, 4.02, Math.sin(a) * 2.62)
    turn.add(b)
  }
  const light = new THREE.PointLight('#ffc98c', night ? 1.6 : 0.6, 8, 1.8)
  light.position.y = 3.4
  group.add(light)

  return {
    group,
    tick(t, dt) {
      turn.rotation.y += dt * 0.32
      // The horses ride: a slow bob, out of phase with each other so the ring never looks welded.
      for (const h of horses) h.g.position.y = 0.4 + Math.sin(t * 1.5 + h.phase * 2) * 0.13
      const k = 0.75 + 0.25 * Math.sin(t * 1.7)
      for (let i = 0; i < bulbs.length; i++) bulbs[i]!.emissiveIntensity = (night ? 0.9 : 0.4) + ((i % 3) / 3) * 0.5 * k
      light.intensity = (night ? 1.4 : 0.55) + 0.3 * k
    },
  }
}
