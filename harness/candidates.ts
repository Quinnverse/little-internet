// Look at licensed candidate models in the room's kind of light before deciding to use them. Not shipped.
//   /harness/candidates.html?char=Rogue_Hooded&anim=Sit_Chair_Idle&furn=armchair_pillows,lamp_standing,bed_single_A
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const q = new URLSearchParams(location.search)
const SRC = q.get('src') ?? '/src-assets'
const r = new THREE.WebGLRenderer({ antialias: true })
r.setSize(innerWidth, innerHeight)
r.toneMapping = THREE.ACESFilmicToneMapping
r.shadowMap.enabled = true
document.body.append(r.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color('#3a2f44')
scene.add(new THREE.HemisphereLight('#a8a0d0', '#3a2a22', 0.9))
const sun = new THREE.DirectionalLight('#ffd9a8', 1.6)
sun.position.set(3, 5, 4)
sun.castShadow = true
scene.add(sun)
const warm = new THREE.PointLight('#ffc98a', 6, 7)
warm.position.set(-1.2, 1.5, 0.4)
scene.add(warm)
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color: '#8a7a6a', roughness: 1 }))
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)
const cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 50)
cam.position.set(Number(q.get('camx') ?? 2.6), Number(q.get('camy') ?? 2.1), Number(q.get('camz') ?? 4.2))
cam.lookAt(0, Number(q.get('look') ?? 0.7), 0)

const loader = new GLTFLoader()
const load = (url: string) => new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((res, rej) => loader.load(url, res, undefined, rej))
const mixers: THREE.AnimationMixer[] = []

;(async () => {
  const furn = (q.get('furn') ?? '').split(',').filter(Boolean)
  let x = -2.4
  for (const name of furn) {
    const g = await load(`${SRC}/furniture/${name}.gltf`)
    g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true } })
    const b = new THREE.Box3().setFromObject(g.scene)
    g.scene.position.set(q.get('furnAtOrigin') ? 0 : x - (b.min.x + b.max.x) / 2 + (b.max.x - b.min.x) / 2, 0, 0)
    x += b.max.x - b.min.x + 0.5
    scene.add(g.scene)
  }
  const ch = q.get('char')
  const win = window as unknown as { clips: string[]; bound: number; total: number; missing: string[]; ready: boolean }
  if (ch) {
    // A person (body only) and the one shared animation file. The tracks bind by bone name.
    const g = await load(`${SRC}/people/${ch}.glb`)
    const shared = await load(`${SRC}/people/animations.glb`)
    g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true } })
    g.scene.position.set(Number(q.get('cx') ?? 0.4), Number(q.get('cy') ?? 0), Number(q.get('cz') ?? 1.4))
    g.scene.rotation.y = Number(q.get('rot') ?? 0)
    g.scene.scale.setScalar(Number(q.get('scale') ?? 1))
    scene.add(g.scene)
    const mixer = new THREE.AnimationMixer(g.scene)
    const want = q.get('anim') ?? 'idle'
    const clip = shared.animations.find((a) => a.name === want)
    if (clip) mixer.clipAction(clip).play()
    mixers.push(mixer)
    win.clips = shared.animations.map((a) => a.name)
    // How many of the clip's tracks found a bone on this person.
    const bones = new Set<string>()
    g.scene.traverse((o) => bones.add(o.name))
    const tracks = clip?.tracks ?? []
    win.total = tracks.length
    win.missing = tracks.filter((tr) => !bones.has(tr.name.split('.')[0]!)).map((tr) => tr.name)
    win.bound = tracks.length - win.missing.length
  }
  const t = Number(q.get('t') ?? 1.2)
  mixers.forEach((m) => m.update(t))
  r.render(scene, cam)
  ;(window as unknown as { ready: boolean }).ready = true
})().catch((e) => { document.title = 'ERR ' + e.message })
