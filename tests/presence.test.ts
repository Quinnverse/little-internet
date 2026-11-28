import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../server/index.ts'
import { CAPACITY, cleanName, newPresenceId, parseClient, type ClientMsg, type Place, type ServerMsg } from '../src/core/presence.ts'

/** Real server, real sockets, one process. Each Client below is an independent WebSocket, like a second browser. */
let dir: string
let app: ReturnType<typeof createApp>
let port: number

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'li-presence-'))
  app = createApp({ dataDir: dir })
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r))
  port = (app.server.address() as AddressInfo).port
})
afterAll(async () => {
  await app.close()
  rmSync(dir, { recursive: true, force: true })
})

class Client {
  ws: WebSocket
  got: ServerMsg[] = []
  closed: { code: number } | null = null
  id: string
  constructor(id = newPresenceId()) {
    this.id = id
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/presence`)
    this.ws.onmessage = (e) => this.got.push(JSON.parse(String(e.data)))
    this.ws.onclose = (e) => (this.closed = { code: e.code })
  }
  open() {
    return new Promise<this>((r, j) => {
      this.ws.onopen = () => r(this)
      this.ws.onerror = () => j(new Error('socket error'))
    })
  }
  send(m: ClientMsg | Record<string, unknown>) {
    this.ws.send(JSON.stringify(m))
  }
  join(room: Place, name = 'Tester') {
    this.send({ t: 'join', room, id: this.id, name, look: 'warm' })
    return this
  }
  async waitFor<T extends ServerMsg['t']>(t: T, pred: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true, ms = 3000): Promise<Extract<ServerMsg, { t: T }>> {
    const end = Date.now() + ms
    let seen = 0
    for (;;) {
      for (; seen < this.got.length; seen++) {
        const m = this.got[seen]!
        if (m.t === t && pred(m as Extract<ServerMsg, { t: T }>)) return m as Extract<ServerMsg, { t: T }>
      }
      if (Date.now() > end) throw new Error(`timed out waiting for ${t}; got ${this.got.map((g) => g.t).join(',')}`)
      await new Promise((r) => setTimeout(r, 10))
    }
  }
  async waitClosed(ms = 3000) {
    const end = Date.now() + ms
    while (!this.closed && Date.now() < end) await new Promise((r) => setTimeout(r, 10))
    return this.closed
  }
  close() {
    this.ws.close()
  }
}
const connect = async (id?: string) => new Client(id).open()
const stats = async () => ((await (await fetch(`http://127.0.0.1:${port}/api/presence`)).json()) as { places: Record<Place, number> }).places
const settle = (ms = 150) => new Promise((r) => setTimeout(r, ms))

describe('presence: two independent clients in a public place', () => {
  it('each sees the other arrive, move, wave and leave', async () => {
    const a = (await connect()).join('plaza', 'Ada')
    const wa = await a.waitFor('welcome')
    expect(wa.peers).toEqual([])

    const b = (await connect()).join('plaza', 'Ben')
    const wb = await b.waitFor('welcome')
    expect(wb.peers.map((p) => p.name)).toEqual(['Ada'])
    expect((await a.waitFor('join')).peer.name).toBe('Ben')

    a.send({ t: 'pos', x: 3.5, z: -2, h: 1.2, a: 'walk' })
    const st = await b.waitFor('state', (m) => m.peers.some((p) => p.id === a.id))
    expect(st.peers.find((p) => p.id === a.id)).toMatchObject({ x: 3.5, z: -2, a: 'walk' })

    b.send({ t: 'emote', k: 'wave' })
    expect(await a.waitFor('emote', (m) => m.id === b.id)).toMatchObject({ k: 'wave' })

    expect((await stats()).plaza).toBe(2)
    a.close()
    expect((await b.waitFor('leave')).id).toBe(a.id)
    await settle()
    expect((await stats()).plaza).toBe(1)
    b.close()
    await settle()
    expect((await stats()).plaza).toBe(0)
  })

  it('places are separate rooms', async () => {
    const a = (await connect()).join('garden')
    const b = (await connect()).join('lawn')
    await a.waitFor('welcome')
    expect((await b.waitFor('welcome')).peers).toEqual([])
    a.send({ t: 'emote', k: 'heart' })
    await settle(250)
    expect(b.got.some((m) => m.t === 'emote')).toBe(false)
    a.close()
    b.close()
    await settle()
  })

  it('lanterns are shared, and a latecomer sees the ones already lit', async () => {
    const a = (await connect()).join('garden')
    await a.waitFor('welcome')
    a.send({ t: 'lantern', i: 2, on: true })
    a.send({ t: 'lantern', i: 5, on: true })
    await a.waitFor('lantern', (m) => m.i === 5)
    const b = (await connect()).join('garden')
    const w = await b.waitFor('welcome')
    expect(w.lanterns.map((on, i) => (on ? i : -1)).filter((i) => i >= 0)).toEqual([2, 5])
    b.send({ t: 'lantern', i: 2, on: false })
    expect((await a.waitFor('lantern', (m) => m.i === 2 && !m.on)).by).toBe(b.id)
    a.close()
    b.close()
    await settle()
  })

  it('a dropped client can come back under the same id without appearing twice or flickering away', async () => {
    const id = newPresenceId()
    const a = (await connect(id)).join('plaza', 'Ada')
    await a.waitFor('welcome')
    const b = (await connect()).join('plaza', 'Ben')
    await b.waitFor('welcome')
    await b.waitFor('state', () => true, 400).catch(() => undefined)

    const a2 = (await connect(id)).join('plaza', 'Ada')
    const w = await a2.waitFor('welcome')
    expect(w.peers.map((p) => p.name)).toEqual(['Ben'])
    expect((await a.waitClosed())?.code).toBe(4000)
    await settle(200)
    // Ben never saw Ada leave: the seat was handed over, not dropped and re-taken.
    expect(b.got.some((m) => m.t === 'leave')).toBe(false)
    expect((await stats()).plaza).toBe(2)
    a2.close()
    b.close()
    await settle()
  })

  it(`holds ${CAPACITY} people and tells the next one the place is full`, async () => {
    const clients: Client[] = []
    for (let i = 0; i < CAPACITY; i++) {
      const c = (await connect()).join('hill')
      await c.waitFor('welcome')
      clients.push(c)
    }
    const extra = (await connect()).join('hill')
    expect((await extra.waitFor('full')).cap).toBe(CAPACITY)
    expect((await stats()).hill).toBe(CAPACITY)
    // Someone leaves; the waiting person can now get in.
    clients[0]!.close()
    await settle(200)
    const again = (await connect()).join('hill')
    await again.waitFor('welcome')
    for (const c of [...clients, extra, again]) c.close()
    await settle(300)
    expect((await stats()).hill).toBe(0)
  })

  it('refuses garbage without dying: bad JSON, unknown messages, impossible positions, oversize frames', async () => {
    const a = (await connect()).join('plaza')
    await a.waitFor('welcome')
    const b = (await connect()).join('plaza')
    await b.waitFor('welcome')
    a.ws.send('this is not json')
    a.send({ t: 'nope' })
    a.send({ t: 'pos', x: 9999, z: -9999, h: 'sideways', a: 'fly' })
    const st = await b.waitFor('state', (m) => m.peers.some((p) => p.id === a.id))
    expect(st.peers.find((p) => p.id === a.id)).toMatchObject({ x: 26, z: -26, h: 0, a: 'idle' })
    a.ws.send('x'.repeat(5000))
    expect((await a.waitClosed())?.code).toBe(1009)
    expect((await b.waitFor('leave')).id).toBe(a.id)
    b.close()
    await settle()
  })

  it('a client that never joins is not kept waiting around', async () => {
    const lurker = await connect()
    lurker.send({ t: 'emote', k: 'wave' })
    expect((await stats()).plaza).toBe(0)
    lurker.close()
  })
})

describe('presence: what a message may contain', () => {
  it('names are one printable line, short, never empty', () => {
    expect(cleanName('  <b>Ada</b>\n\tLovelace  and a very long tail that goes on')).toBe('bAda/b Lovelace and a ve')
    expect(cleanName('', 'abcd1234')).toBe('Guest ABCD')
    expect(cleanName(42, 'zz')).toBe('Guest ZZ')
  })
  it('only valid shapes become messages', () => {
    expect(parseClient({ t: 'join', room: 'plaza', id: 'abc', name: 'x' })).toBeNull() // id too short
    expect(parseClient({ t: 'join', room: 'moon', id: 'abcdefgh1234', name: 'x' })).toBeNull() // no such place
    expect(parseClient({ t: 'lantern', i: 8, on: true })).toBeNull() // only 0..7
    expect(parseClient({ t: 'emote', k: 'insult' })).toBeNull()
    expect(parseClient(null)).toBeNull()
    expect(parseClient({ t: 'burst', x: 5, y: -5, p: 2 })).toEqual({ t: 'burst', x: 1, y: -1, p: 1 })
  })
})
