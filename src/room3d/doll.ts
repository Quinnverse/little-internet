import * as THREE from 'three'
import { mat } from './materials.ts'

/**
 * The owner's little person, drawn in code.
 *
 * The KayKit adventurers are fine rogues and mages, but every one of them is a mascot with a hood where a face should
 * be; at one metre next to a sofa they read as a garden gnome. This doll is built the other way round: a four-and-a-half
 * head figure with a round face you can look at, a fringe, calm eyes, a knitted jumper, an A-line pinafore and tiny
 * shoes. Everything is rounded, everything shares one warm palette, and the silhouette reads from across the room.
 *
 * Parts are handed back by name so Avatar can swing the arms, bend the knees, blink and breathe without knowing how the
 * doll is put together. Three palettes are offered; the mirror picks one.
 */

export type LookId = 'moss' | 'clay' | 'lilac'

type Palette = {
  skin: string
  blush: string
  hair: string
  hairDark: string
  sweater: string
  dress: string
  dressDark: string
  sock: string
  shoe: string
  accent: string
  eye: string
}

export const LOOKS: Record<LookId, Palette> = {
  moss: {
    skin: '#f4d2b4', blush: '#e79c8f', hair: '#6d4a35', hairDark: '#553729',
    sweater: '#f2e6d2', dress: '#6d7f5f', dressDark: '#5b6c4f', sock: '#f7f0e4', shoe: '#6b4632', accent: '#d9945c',
    eye: '#3a2a24',
  },
  clay: {
    skin: '#f0c9a8', blush: '#e08a76', hair: '#332823', hairDark: '#241b17',
    sweater: '#f8e0c8', dress: '#7c8ea5', dressDark: '#69798d', sock: '#f6ecdd', shoe: '#5e4030', accent: '#c06a48',
    eye: '#2c2320',
  },
  lilac: {
    skin: '#f6d6bd', blush: '#e393a6', hair: '#3b2f3c', hairDark: '#2a2029',
    sweater: '#efe6ef', dress: '#6e647f', dressDark: '#5b5269', sock: '#f7f0ea', shoe: '#59415a', accent: '#9c86a8',
    eye: '#2f2433',
  },
}

export type Doll = {
  root: THREE.Group
  /** Everything that bobs when walking: head, torso, arms, skirt. */
  body: THREE.Group
  head: THREE.Group
  armL: THREE.Group
  armR: THREE.Group
  legL: THREE.Group
  legR: THREE.Group
  /** The eye groups; Avatar squashes them for a blink. */
  eyes: THREE.Object3D[]
  setLook: (look: LookId) => void
  dispose: () => void
}

const HIP_Y = 0.40
const SHOULDER_Y = 0.745
const HEAD_Y = 0.925

/** A rounded, tapered limb: a capsule reads softer than a cylinder at this size. */
function capsule(r: number, len: number, m: THREE.Material, cap = 8) {
  const g = new THREE.CapsuleGeometry(r, len, 4, cap)
  const mesh = new THREE.Mesh(g, m)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

export function buildDoll(look: LookId): Doll {
  const p = LOOKS[look]
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  // Shared materials: one per cloth, so a look change is three colour assignments.
  const M = {
    skin: mat(p.skin, { roughness: 0.9 }),
    hair: mat(p.hair, { roughness: 0.7 }),
    hairDark: mat(p.hairDark, { roughness: 0.7 }),
    sweater: mat(p.sweater, { roughness: 0.95 }),
    dress: mat(p.dress, { roughness: 0.9, side: THREE.DoubleSide }),
    dressDark: mat(p.dressDark, { roughness: 0.9 }),
    sock: mat(p.sock, { roughness: 0.95 }),
    shoe: mat(p.shoe, { roughness: 0.85 }),
    accent: mat(p.accent, { roughness: 0.8 }),
    eye: mat(p.eye, { roughness: 0.95, metalness: 0 }),
    white: mat('#fffaf2', { roughness: 0.45 }),
    blush: new THREE.MeshBasicMaterial({ color: p.blush, transparent: true, opacity: 0.18, depthWrite: false }),
    mouth: mat('#b3715f'),
    shine: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  }
  const allMats = Object.values(M)

  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = true) => {
    const o = new THREE.Mesh(g, m)
    o.castShadow = cast
    o.receiveShadow = true
    return o
  }

  // ---------------------------------------------------------------- legs
  const legs: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const hip = new THREE.Group()
    hip.position.set(side * 0.082, HIP_Y, 0)
    const thigh = capsule(0.051, 0.075, M.sock)
    thigh.position.y = -0.085
    const calf = capsule(0.044, 0.085, M.sock)
    calf.position.y = -0.212
    const cuffTop = mesh(new THREE.TorusGeometry(0.049, 0.011, 8, 16), M.sock)
    cuffTop.rotation.x = Math.PI / 2
    cuffTop.position.y = -0.058
    const shoe = mesh(new THREE.SphereGeometry(0.07, 18, 14), M.shoe)
    shoe.scale.set(1.02, 0.56, 1.52)
    shoe.position.set(0, -0.352, 0.032)
    const heel = mesh(new THREE.SphereGeometry(0.05, 14, 10), M.shoe)
    heel.scale.set(0.95, 0.6, 0.85)
    heel.position.set(0, -0.35, -0.038)
    hip.add(thigh, calf, cuffTop, shoe, heel)
    body.add(hip)
    legs.push(hip)
  }

  // ---------------------------------------------------------------- body
  const profile: THREE.Vector2[] = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10 // 0 at the waist, 1 at the hem
    const y = 0.118 - t * 0.235
    // A-line with a soft hip: tight under the ribcage, then it falls away.
    const r = 0.112 + 0.021 * Math.sin(t * Math.PI * 0.5) + (0.208 - 0.112) * Math.pow(t, 1.55)
    profile.push(new THREE.Vector2(r, y))
  }
  const skirt = mesh(new THREE.LatheGeometry(profile, 26), M.dress)
  skirt.position.y = 0.447
  const hem = mesh(new THREE.TorusGeometry(0.192, 0.011, 8, 28), M.dressDark)
  hem.rotation.x = Math.PI / 2
  hem.position.y = 0.332

  const torso = mesh(new THREE.CapsuleGeometry(0.108, 0.14, 6, 18), M.sweater)
  torso.position.y = 0.655
  torso.scale.set(1.06, 1, 0.76)

  const bib = mesh(new THREE.SphereGeometry(0.093, 20, 16), M.dress)
  bib.scale.set(0.88, 1.02, 0.42)
  bib.position.set(0, 0.660, 0.058)

  const collar = mesh(new THREE.TorusGeometry(0.068, 0.014, 8, 22), M.accent)
  collar.rotation.x = Math.PI / 2
  collar.position.y = 0.787

  const pocket = mesh(new THREE.BoxGeometry(0.088, 0.058, 0.012), M.dressDark)
  pocket.position.set(0.05, 0.435, 0.165)
  pocket.rotation.x = -0.08

  const star = mesh(new THREE.CircleGeometry(0.017, 5), M.accent, false)
  star.position.set(0, 0.725, 0.108)

  const straps: THREE.Object3D[] = []
  for (const side of [-1, 1]) {
    const strap = mesh(new THREE.BoxGeometry(0.03, 0.185, 0.018), M.dress)
    strap.position.set(side * 0.06, 0.82, 0.078)
    strap.rotation.z = side * 0.07
    const button = mesh(new THREE.SphereGeometry(0.015, 10, 8), M.accent)
    button.position.set(side * 0.05, 0.738, 0.1)
    straps.push(strap, button)
  }

  // ---------------------------------------------------------------- arms
  const arms: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group()
    shoulder.position.set(side * 0.132, SHOULDER_Y, 0)
    shoulder.rotation.z = side * 0.1
    const capShoulder = mesh(new THREE.SphereGeometry(0.049, 14, 12), M.sweater)
    capShoulder.scale.set(1, 1.05, 1)
    capShoulder.position.y = -0.022
    const sleeve = capsule(0.048, 0.125, M.sweater)
    sleeve.position.y = -0.105
    const cuff = mesh(new THREE.CylinderGeometry(0.05, 0.048, 0.032, 14), M.accent)
    cuff.position.y = -0.19
    const hand = mesh(new THREE.SphereGeometry(0.0415, 16, 12), M.skin)
    hand.scale.set(1, 1.08, 0.92)
    hand.position.y = -0.236
    const thumb = mesh(new THREE.SphereGeometry(0.017, 10, 8), M.skin)
    thumb.position.set(side * -0.026, -0.222, 0.024)
    shoulder.add(capShoulder, sleeve, cuff, hand, thumb)
    body.add(shoulder)
    arms.push(shoulder)
  }

  // ---------------------------------------------------------------- head
  const head = new THREE.Group()
  head.position.y = HEAD_Y
  head.scale.setScalar(1.075)

  const skull = mesh(new THREE.SphereGeometry(0.143, 28, 20), M.skin)
  skull.scale.set(1, 1.06, 0.97)
  head.add(skull)

  for (const side of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.031, 12, 10), M.skin)
    ear.scale.set(0.55, 1, 0.8)
    ear.position.set(side * 0.139, -0.012, 0.004)
    head.add(ear)
  }

  // Hair: one shell that comes forward to the brow, a fuller mass behind the ears, and a short fringe
  // cut across the forehead. Built from three overlapping pieces so there is no seam of skin between them.
  // It has to sit a little outside the skull, or the front of the cap disappears inside the head.
  // The cap runs past the ear line at the sides, otherwise a wedge of skin shows between it and the back mass.
  const cap = mesh(new THREE.SphereGeometry(0.1525, 30, 24, 0, Math.PI * 2, 0, Math.PI * 0.50), M.hair)
  cap.scale.set(1.0, 1.03, 1.0)
  cap.position.set(0, 0.006, 0.001)
  // The mass behind and beside the head: it hangs to the jaw at the back, so the bob has a silhouette.
  const backHair = mesh(new THREE.SphereGeometry(0.1505, 26, 20), M.hair)
  backHair.scale.set(0.99, 0.90, 0.94)
  backHair.position.set(0, -0.034, -0.028)
  const bun = mesh(new THREE.SphereGeometry(0.040, 14, 10), M.hairDark)
  bun.scale.set(1.3, 0.85, 0.9)
  bun.position.set(0, -0.088, -0.128)
  // A fringe cut straight across the brow: a shallow band of the same sphere, slightly lower than the cap.
  const fringe = mesh(new THREE.SphereGeometry(0.092, 20, 12), M.hair)
  fringe.scale.set(1.42, 0.34, 0.52)
  fringe.position.set(0.022, 0.0505, 0.108)
  fringe.rotation.z = -0.16
  // Two short pieces that break the cut, one on each side of the parting.
  const fringeSide = mesh(new THREE.SphereGeometry(0.052, 16, 12), M.hair)
  fringeSide.scale.set(1.05, 0.42, 0.5)
  fringeSide.position.set(-0.088, 0.048, 0.104)
  fringeSide.rotation.z = 0.34
  // Locks in front of the ears, thin and short — they read as hair without becoming sideburns.
  const strands: THREE.Object3D[] = []
  for (const side of [-1, 1]) {
    const lock = capsule(0.0235, 0.058, M.hair, 10)
    lock.position.set(side * 0.1305, -0.062, 0.006)
    lock.rotation.z = side * 0.12
    lock.scale.set(1, 1, 0.8)
    strands.push(lock)
    const tip = mesh(new THREE.SphereGeometry(0.0235, 10, 8), M.hair)
    tip.position.set(side * 0.1345, -0.092, 0.004)
    strands.push(tip)
  }
  head.add(cap, backHair, bun, fringe, fringeSide, ...strands)

  // ---------------------------------------------------------------- face
  const eyes: THREE.Object3D[] = []
  for (const side of [-1, 1]) {
    const socket = new THREE.Group()
    socket.position.set(side * 0.055, -0.018, 0.129)
    // One calm dark eye with a single catchlight: two highlights read as four pupils at this size.
    // A soft white almond, a dark iris that fills most of it, and one catchlight: readable as a face even up close.
    const sclera = mesh(new THREE.SphereGeometry(0.030, 18, 14), M.white, false)
    sclera.scale.set(0.98, 0.86, 0.20)
    sclera.position.z = 0.002
    const eye = mesh(new THREE.SphereGeometry(0.0215, 18, 14), M.eye, false)
    eye.scale.set(1, 1.06, 0.26)
    eye.position.z = 0.013
    const shine = mesh(new THREE.SphereGeometry(0.0072, 8, 6), M.shine, false)
    shine.position.set(0.007, 0.009, 0.021)
    const shine2 = mesh(new THREE.SphereGeometry(0.003, 8, 6), M.shine, false)
    shine2.position.set(-0.006, -0.006, 0.021)
    socket.add(sclera, eye, shine, shine2)
    head.add(socket)
    eyes.push(socket)
  }

  for (const side of [-1, 1]) {
    const brow = mesh(new THREE.BoxGeometry(0.034, 0.0065, 0.009), M.hairDark, false)
    brow.position.set(side * 0.057, 0.058, 0.133)
    brow.rotation.z = side * -0.14
    head.add(brow)
  }

  const nose = mesh(new THREE.SphereGeometry(0.016, 12, 10), M.skin, false)
  nose.scale.set(1, 0.75, 0.7)
  nose.position.set(0, -0.021, 0.146)
  head.add(nose)

  const mouth = mesh(new THREE.TorusGeometry(0.0125, 0.0028, 6, 14, Math.PI * 0.85), M.mouth, false)
  mouth.position.set(0, -0.058, 0.134)
  mouth.rotation.z = Math.PI
  head.add(mouth)

  for (const side of [-1, 1]) {
    const cheek = mesh(new THREE.CircleGeometry(0.019, 16), M.blush, false)
    cheek.position.set(side * 0.088, -0.048, 0.132)
    cheek.rotation.y = side * 0.3
    head.add(cheek)
  }

  // The neck lives under the head, so a tilt carries it.
  const neck = mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.09, 12), M.skin)
  neck.position.y = -0.155

  body.add(skirt, hem, torso, bib, collar, pocket, star, neck, head, ...straps)

  const setLook = (next: LookId) => {
    const q = LOOKS[next]
    M.skin.color.set(q.skin)
    M.hair.color.set(q.hair)
    M.hairDark.color.set(q.hairDark)
    M.sweater.color.set(q.sweater)
    M.dress.color.set(q.dress)
    M.dressDark.color.set(q.dressDark)
    M.sock.color.set(q.sock)
    M.shoe.color.set(q.shoe)
    M.accent.color.set(q.accent)
    M.eye.color.set(q.eye)
    ;(M.blush as THREE.MeshBasicMaterial).color.set(q.blush)
  }

  const dispose = () => {
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) m.geometry.dispose()
    })
    for (const m of allMats) m.dispose()
  }

  return { root, body, head, armL: arms[0]!, armR: arms[1]!, legL: legs[0]!, legR: legs[1]!, eyes, setLook, dispose }
}
