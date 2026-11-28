// Two independent WebSocket clients against a running server: enter the same place, see each other, sync position,
// wave, light a shared lantern, leave, reconnect, and check that /api/presence reports only real open connections.
//
//   BASE=http://127.0.0.1:8788 node scripts/presence-proof.mjs
//   BASE=https://preview-little.quinnverse.tech node scripts/presence-proof.mjs   (also proves the proxy passes upgrades)
//
// This proves the protocol and the server (and the proxy when BASE is the public address). It does not prove how the
// places look or feel in a browser; scripts for that drive real pages. Exit code 1 if any check fails.
import WebSocket from 'ws'

const BASE = (process.env.BASE ?? 'http://127.0.0.1:8788').replace(/\/$/, '')
const WS = BASE.replace(/^http/, 'ws') + '/presence'
const ROOM = process.env.ROOM ?? 'garden'
const rid = () => Array.from({ length: 12 }, () => Math.floor(Math.random() * 36).toString(36)).join('')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`)
}

class Client {
  constructor(name) {
    this.name = name
    this.id = rid()
    this.msgs = []
    this.ws = null
  }
  open() {
    return new Promise((resolve, reject) => {
      this.msgs = []
      this.ws = new WebSocket(WS)
      this.ws.on('message', (d) => this.msgs.push(JSON.parse(String(d))))
      this.ws.once('open', resolve)
      this.ws.once('error', reject)
    })
  }
  send(m) {
    this.ws.send(JSON.stringify(m))
  }
  join(name = '') {
    this.send({ t: 'join', room: ROOM, id: this.id, name, look: 'warm' })
  }
  close() {
    this.ws.close()
  }
  find(pred) {
    return this.msgs.find(pred)
  }
  async until(pred, ms = 3000) {
    const end = Date.now() + ms
    while (Date.now() < end) {
      const m = this.find(pred)
      if (m) return m
      await wait(50)
    }
    return null
  }
}

const counts = async () => (await (await fetch(`${BASE}/api/presence`)).json()).places

const before = await counts()
const a = new Client('A')
const b = new Client('B')

await a.open()
a.join()
const wa = await a.until((m) => m.t === 'welcome')
check('A joins and gets a welcome for the right room', wa?.room === ROOM && wa.you === a.id && wa.peers.length === 0 && wa.lanterns.length === 8)

await b.open()
b.join('Bea')
const wb = await b.until((m) => m.t === 'welcome')
check('B joins the same room and is told A is there', wb?.peers.some((p) => p.id === a.id) === true)
check('A is told B arrived, with the name B chose', (await a.until((m) => m.t === 'join' && m.peer.id === b.id))?.peer.name === 'Bea')
check('anonymous join gets a neutral guest name', wb?.peers.find((p) => p.id === a.id)?.name.startsWith('Guest') === true)

const during = await counts()
check('/api/presence counts exactly the two open connections', during[ROOM] - before[ROOM] === 2, `${before[ROOM]} -> ${during[ROOM]}`)

a.send({ t: 'pos', x: 4.5, z: -3.25, h: 1.2, a: 'walk' })
const moved = await b.until((m) => m.t === 'state' && m.peers.some((p) => p.id === a.id && Math.abs(p.x - 4.5) < 0.01 && Math.abs(p.z + 3.25) < 0.01 && p.a === 'walk'))
check("B sees A's position and animation", !!moved)

a.send({ t: 'emote', k: 'wave' })
check('B sees A wave', (await b.until((m) => m.t === 'emote' && m.id === a.id && m.k === 'wave')) !== null)

a.send({ t: 'lantern', i: 3, on: true })
const lit = await b.until((m) => m.t === 'lantern' && m.i === 3 && m.on === true)
check('B sees the lantern A lit', lit?.by === a.id)

// Out of range or malformed input must not crash anything or reach the other client as-is.
a.send({ t: 'lantern', i: 99, on: true })
a.send({ t: 'pos', x: 9999, z: -9999, h: 0, a: 'idle' })
await wait(400)
const clamped = [...b.msgs].reverse().find((m) => m.t === 'state' && m.peers.some((p) => p.id === a.id))
const pa = clamped?.peers.find((p) => p.id === a.id)
check('positions outside the place are clamped', !!pa && Math.abs(pa.x) <= 26 && Math.abs(pa.z) <= 26, pa ? `x=${pa.x} z=${pa.z}` : 'no state')
check('a lantern index out of range is ignored', b.find((m) => m.t === 'lantern' && m.i === 99) === undefined)

a.close()
check('B is told when A leaves', (await b.until((m) => m.t === 'leave' && m.id === a.id)) !== null)
await wait(300)
check('the count drops when A disconnects', (await counts())[ROOM] - before[ROOM] === 1)

// Reconnect with the same id: back in the room, B sees A again, and the lantern A lit is still lit.
const a2 = new Client('A2')
a2.id = a.id
await a2.open()
a2.join()
const w2 = await a2.until((m) => m.t === 'welcome')
check('A reconnects with the same id and sees B', w2?.peers.some((p) => p.id === b.id) === true)
check('the lantern A lit is still lit for A after reconnecting', w2?.lanterns[3] === true)
check('B sees A come back', b.msgs.filter((m) => m.t === 'join' && m.peer.id === a.id).length >= 1)

// Rename: a second socket joins under the same id with a new name. Others see the new name, no leave, and the position stays.
a2.send({ t: 'pos', x: 7, z: 2, h: 0, a: 'idle' })
await wait(300)
const leavesBefore = b.msgs.filter((m) => m.t === 'leave' && m.id === a.id).length
const a3 = new Client('A3')
a3.id = a.id
await a3.open()
a3.join('Ann')
const w3 = await a3.until((m) => m.t === 'welcome')
const renamed = await b.until((m) => m.t === 'join' && m.peer.id === a.id && m.peer.name === 'Ann')
check('rename: B sees the new name', !!renamed)
check('rename: B sees no leave for A', b.msgs.filter((m) => m.t === 'leave' && m.id === a.id).length === leavesBefore)
check('rename: A keeps their position', !!renamed && Math.abs(renamed.peer.x - 7) < 0.01 && Math.abs(renamed.peer.z - 2) < 0.01, renamed ? `x=${renamed.peer.x} z=${renamed.peer.z}` : '')
check('rename: the old socket is closed by the server', (await new Promise((r) => (a2.ws.readyState === 3 ? r(true) : (a2.ws.once('close', () => r(true)), setTimeout(() => r(false), 2000))))) === true)
check('rename: the count is still two, not three', (await counts())[ROOM] - before[ROOM] === 2)
void w3

a3.close()
b.close()
await wait(400)
const after = await counts()
check('the count returns to where it started', after[ROOM] === before[ROOM], `${before[ROOM]} -> ${after[ROOM]}`)

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed')
process.exit(failed ? 1 : 0)
