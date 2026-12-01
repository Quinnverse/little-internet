import * as THREE from 'three'
import { mat } from './materials.ts'

/**
 * The owner's little person, drawn in code.
 *
 * The KayKit adventurers are fine rogues and mages, but every one of them is a mascot with a hood where a face should
 * be; at one metre next to a sofa they read as a garden gnome. This doll is built the other way round: a four-and-a-half
 * head figure with a round face you can look at, a fringe, calm eyes, a knitted jumper and an A-line pinafore. Everything
 * is rounded, everything shares one warm palette, and the silhouette reads from across the room.
 *
 * Five looks, each a colour story and its own hair (bob, buns, ponytail, long, crop), so the hall mirror is a real
 * wardrobe and not a colour wheel. Parts are handed back by name so Avatar can swing the arms, bend the knees, blink,
 * breathe and turn the head without knowing how the doll is put together.
 */

export type LookId = 'oat' | 'ink' | 'plum' | 'rose' | 'sand'

export type HairStyle = 'bob' | 'buns' | 'pony' | 'long' | 'crop'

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
  hairStyle: HairStyle
}

export const LOOKS: Record<LookId, Palette> = {
  // Cream jumper, terracotta pinafore, honey bob. The default: warm, ordinary, easy to like.
  oat: {
    skin: '#f6d5b8', blush: '#e79b8d', hair: '#6b4530', hairDark: '#513325',
    sweater: '#f7ecdb', dress: '#c2815d', dressDark: '#a96b4b', sock: '#fdf6ea', shoe: '#6b4a36', accent: '#8d5a3e',
    eye: '#3a2a24', hairStyle: 'bob',
  },
  // Navy pinafore, near-black hair in two small buns.
  ink: {
    skin: '#f2cdb0', blush: '#e08f82', hair: '#332b2d', hairDark: '#241d1f',
    sweater: '#f4ecdf', dress: '#4f6280', dressDark: '#41526d', sock: '#f8f2e8', shoe: '#3b3a3d', accent: '#d9b26a',
    eye: '#2b2325', hairStyle: 'buns',
  },
  // Plum pinafore, dark hair in a loose ponytail.
  plum: {
    skin: '#f5d3b9', blush: '#e294a3', hair: '#45323f', hairDark: '#33242f',
    sweater: '#f6eee6', dress: '#7a647f', dressDark: '#665270', sock: '#faf4ee', shoe: '#4b3a45', accent: '#c9a3b8',
    eye: '#33262f', hairStyle: 'pony',
  },
  // Dusty rose pinafore, auburn hair worn long.
  rose: {
    skin: '#f7d8be', blush: '#e59287', hair: '#8a5233', hairDark: '#6d3f27',
    sweater: '#f9efe0', dress: '#c98a94', dressDark: '#b0757f', sock: '#fdf5ec', shoe: '#6b4335', accent: '#f0d9c4',
    eye: '#3d2a22', hairStyle: 'long',
  },
  // Sand pinafore, fair hair cut short.
  sand: {
    skin: '#f6d8bd', blush: '#e59f86', hair: '#b98a54', hairDark: '#9a6f40',
    sweater: '#f8f0e2', dress: '#b8a07a', dressDark: '#9d8763', sock: '#fcf6ec', shoe: '#6a513c', accent: '#7d6b52',
    eye: '#3b2c22', hairStyle: 'crop',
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
const HEAD_Y = 0.930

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

  // Shared materials: one per cloth, so a look change is a handful of colour assignments.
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
    // The turned-down top of a knee sock, so the leg is not one blank tube.
    const cuffTop = mesh(new THREE.TorusGeometry(0.049, 0.011, 8, 16), M.sock)
    cuffTop.rotation.x = Math.PI / 2
    cuffTop.position.y = -0.058
    const shoe = mesh(new THREE.SphereGeometry(0.07, 18, 14), M.shoe)
    shoe.scale.set(1.02, 0.56, 1.52)
    shoe.position.set(0, -0.352, 0.032)
    const strap = mesh(new THREE.BoxGeometry(0.105, 0.012, 0.02), M.accent, false)
    strap.position.set(0, -0.318, 0.03)
    const heel = mesh(new THREE.SphereGeometry(0.05, 14, 10), M.shoe)
    heel.scale.set(0.95, 0.6, 0.85)
    heel.position.set(0, -0.35, -0.038)
    hip.add(thigh, calf, cuffTop, shoe, strap, heel)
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

  // A soft roll-neck: a torus tucked into the jumper, so the head has something to sit on.
  const collar = mesh(new THREE.TorusGeometry(0.068, 0.016, 8, 22), M.sweater)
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
    shoulder.position.set(side * 0.119, SHOULDER_Y, 0)
    shoulder.rotation.z = side * 0.1
    const capShoulder = mesh(new THREE.SphereGeometry(0.049, 14, 12), M.sweater)
    capShoulder.scale.set(1, 1.05, 1)
    capShoulder.position.y = -0.022
    const sleeve = capsule(0.045, 0.095, M.sweater)
    sleeve.position.y = -0.088
    const cuff = mesh(new THREE.CylinderGeometry(0.047, 0.045, 0.028, 14), M.accent)
    cuff.position.y = -0.158
    const hand = mesh(new THREE.SphereGeometry(0.040, 16, 12), M.skin)
    hand.scale.set(1, 1.08, 0.92)
    hand.position.y = -0.198
    const thumb = mesh(new THREE.SphereGeometry(0.016, 10, 8), M.skin)
    thumb.position.set(side * -0.025, -0.186, 0.023)
    shoulder.add(capShoulder, sleeve, cuff, hand, thumb)
    body.add(shoulder)
    arms.push(shoulder)
  }

  // ---------------------------------------------------------------- head
  const head = new THREE.Group()
  head.name = 'head'
  head.position.y = HEAD_Y
  head.scale.setScalar(1.13)

  const skull = mesh(new THREE.SphereGeometry(0.143, 28, 20), M.skin)
  skull.scale.set(1, 1.06, 0.97)
  head.add(skull)

  for (const side of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.031, 12, 10), M.skin)
    ear.scale.set(0.55, 1, 0.8)
    ear.position.set(side * 0.139, -0.012, 0.004)
    head.add(ear)
  }

  const hair = new THREE.Group()
  hair.name = 'hair'
  head.add(hair)
  let worn = p.hairStyle
  buildHair(worn, M, mesh, hair)

  // ---------------------------------------------------------------- face
  const eyes: THREE.Object3D[] = []
  for (const side of [-1, 1]) {
    const socket = new THREE.Group()
    socket.position.set(side * 0.055, -0.014, 0.129)
    // A soft white almond, a dark iris that fills most of it, and one catchlight: readable as a face even up close.
    // Two highlights at this size read as four pupils, so there is one big and one small.
    // Bigger and rounder than the first pass. At the distance the camera actually sits, a small eye
    // becomes a dot and the whole face reads as a mannequin; the catchlight has to survive that too.
    const sclera = mesh(new THREE.SphereGeometry(0.0355, 18, 14), M.white, false)
    sclera.scale.set(1, 0.94, 0.20)
    sclera.position.z = 0.002
    const eye = mesh(new THREE.SphereGeometry(0.0272, 18, 14), M.eye, false)
    eye.scale.set(1, 1.04, 0.26)
    eye.position.z = 0.013
    const shine = mesh(new THREE.SphereGeometry(0.0094, 8, 6), M.shine, false)
    shine.position.set(0.009, 0.012, 0.023)
    const shine2 = mesh(new THREE.SphereGeometry(0.0036, 8, 6), M.shine, false)
    shine2.position.set(-0.008, -0.008, 0.023)
    // A short upper lash line, which is what makes the eye look drawn rather than stuck on.
    const lash = mesh(new THREE.TorusGeometry(0.0335, 0.0036, 6, 16, Math.PI * 0.92), M.eye, false)
    lash.rotation.z = Math.PI * 0.04
    lash.position.z = 0.012
    // A second, thinner line under the eye: it is what stops a painted eye from floating on the face.
    const lower = mesh(new THREE.TorusGeometry(0.0318, 0.0018, 6, 16, Math.PI * 0.55), M.hairDark, false)
    lower.rotation.z = Math.PI * 1.06
    lower.position.set(0, -0.002, 0.014)
    socket.add(sclera, eye, shine, shine2, lash, lower)
    head.add(socket)
    eyes.push(socket)
  }

  for (const side of [-1, 1]) {
    const brow = mesh(new THREE.BoxGeometry(0.036, 0.0072, 0.009), M.hairDark, false)
    brow.position.set(side * 0.058, 0.055, 0.135)
    brow.rotation.z = side * -0.12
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
    const cheek = mesh(new THREE.CircleGeometry(0.0225, 16), M.blush, false)
    cheek.position.set(side * 0.086, -0.05, 0.132)
    cheek.rotation.y = side * 0.3
    head.add(cheek)
  }

  // A very small fill in front of the face. The room is lit from the window and the lamp, which leaves
  // the side of the face turned to the camera in shadow; at this scale that read as a dark oval with
  // two dots. It costs one light and it is what makes the eyes visible in a wide shot.
  const faceFill = new THREE.PointLight('#ffe7d2', 0.42, 1.1, 2)
  faceFill.position.set(0, -0.01, 0.5)
  head.add(faceFill)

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
    if (q.hairStyle !== worn) {
      // The hair is geometry, not colour: a different style means different pieces.
      for (const o of [...hair.children]) {
        hair.remove(o)
        o.traverse((c) => {
          const m = c as THREE.Mesh
          if (m.isMesh) m.geometry.dispose()
        })
      }
      buildHair(q.hairStyle, M, mesh, hair)
      worn = q.hairStyle
    }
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

type MatSet = Record<string, THREE.Material>
type MeshFn = (g: THREE.BufferGeometry, m: THREE.Material, cast?: boolean) => THREE.Mesh

/**
 * Hair is what a look is mostly made of, so each one is a small piece of modelling rather than a recolour. Every style
 * shares the same skull-covering cap (it has to sit a little outside the head, or the front of the cap disappears inside
 * it) and then adds its own mass: a bob that hangs to the jaw, two buns, a ponytail, long hair over the shoulders, or a
 * short crop with a side parting.
 */
function buildHair(style: HairStyle, M: MatSet, mesh: MeshFn, into: THREE.Group) {
  const cap = mesh(new THREE.SphereGeometry(0.1525, 30, 24, 0, Math.PI * 2, 0, Math.PI * 0.50), M.hair as THREE.Material)
  cap.scale.set(1.0, 1.03, 1.0)
  cap.position.set(0, 0.006, 0.001)
  into.add(cap)

  const back = (sx: number, sy: number, sz: number, y: number, z: number) => {
    const m = mesh(new THREE.SphereGeometry(0.1505, 26, 20), M.hair as THREE.Material)
    m.scale.set(sx, sy, sz)
    m.position.set(0, y, z)
    return m
  }

  // A fringe cut across the brow, and a shorter piece beside it that breaks the line of the cut.
  const fringe = () => {
    const f = mesh(new THREE.SphereGeometry(0.092, 20, 12), M.hair as THREE.Material)
    f.scale.set(1.40, 0.40, 0.52)
    f.position.set(0.022, 0.062, 0.106)
    f.rotation.z = -0.16
    const side = mesh(new THREE.SphereGeometry(0.052, 16, 12), M.hair as THREE.Material)
    side.scale.set(1.05, 0.42, 0.5)
    side.position.set(-0.088, 0.048, 0.104)
    side.rotation.z = 0.34
    into.add(f, side)
  }

  const locks = () => {
    for (const side of [-1, 1]) {
      const lock = capsule(0.0235, 0.058, M.hair as THREE.Material, 10)
      lock.position.set(side * 0.1305, -0.062, 0.006)
      lock.rotation.z = side * 0.12
      lock.scale.set(1, 1, 0.8)
      const tip = mesh(new THREE.SphereGeometry(0.0235, 10, 8), M.hair as THREE.Material)
      tip.position.set(side * 0.1345, -0.092, 0.004)
      into.add(lock, tip)
    }
  }

  switch (style) {
    case 'bob': {
      into.add(back(0.99, 0.90, 0.94, -0.034, -0.028))
      const bun = mesh(new THREE.SphereGeometry(0.040, 14, 10), M.hairDark as THREE.Material)
      bun.scale.set(1.3, 0.85, 0.9)
      bun.position.set(0, -0.088, -0.128)
      into.add(bun)
      fringe()
      locks()
      break
    }
    case 'buns': {
      into.add(back(0.98, 0.88, 0.92, -0.030, -0.026))
      for (const side of [-1, 1]) {
        const bun = mesh(new THREE.SphereGeometry(0.056, 16, 12), M.hair as THREE.Material)
        bun.scale.set(1, 0.95, 1)
        bun.position.set(side * 0.108, 0.108, -0.052)
        const tie = mesh(new THREE.TorusGeometry(0.030, 0.010, 8, 14), M.accent as THREE.Material)
        tie.position.set(side * 0.108, 0.070, -0.052)
        tie.rotation.x = Math.PI / 2
        into.add(bun, tie)
      }
      fringe()
      break
    }
    case 'pony': {
      into.add(back(0.97, 0.86, 0.92, -0.028, -0.024))
      const tail = capsule(0.052, 0.20, M.hair as THREE.Material, 12)
      tail.position.set(0, -0.075, -0.175)
      tail.rotation.x = 0.42
      tail.scale.set(1, 1, 0.85)
      const end = mesh(new THREE.SphereGeometry(0.052, 14, 10), M.hair as THREE.Material)
      end.scale.set(1, 1.1, 0.9)
      end.position.set(0, -0.175, -0.235)
      const tie = mesh(new THREE.TorusGeometry(0.032, 0.011, 8, 14), M.accent as THREE.Material)
      tie.position.set(0, 0.005, -0.150)
      tie.rotation.x = Math.PI / 2.4
      into.add(tail, end, tie)
      fringe()
      locks()
      break
    }
    case 'long': {
      into.add(back(1.02, 1.22, 0.94, -0.115, -0.020))
      for (const side of [-1, 1]) {
        const fall = capsule(0.050, 0.20, M.hair as THREE.Material, 12)
        fall.position.set(side * 0.128, -0.155, -0.010)
        fall.scale.set(0.95, 1, 0.9)
        into.add(fall)
      }
      fringe()
      break
    }
    default: {
      // crop: short all round, with a parting pushed to one side.
      into.add(back(0.96, 0.80, 0.94, -0.018, -0.020))
      const sweep = mesh(new THREE.SphereGeometry(0.086, 18, 12), M.hair as THREE.Material)
      sweep.scale.set(1.50, 0.40, 0.54)
      sweep.position.set(-0.026, 0.056, 0.106)
      sweep.rotation.z = 0.30
      into.add(sweep)
      break
    }
  }
}
