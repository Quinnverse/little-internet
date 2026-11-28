import { appendFileSync } from 'node:fs'
import type { IncomingMessage, Server } from 'node:http'
import { join } from 'node:path'
import type { Duplex } from 'node:stream'
import { WebSocket, WebSocketServer } from 'ws'
import { CAPACITY, LANTERNS, PLACES, parseClient, type ClientMsg, type Peer, type Place, type ServerMsg } from '../src/core/presence.ts'

/**
 * Real-time presence for the public places. One WebSocket endpoint, `/presence`, and one room per place.
 *
 * What it does: tells people in the same place who else is there and where, passes along emotes, the shared lanterns and
 * starlight bursts, and removes someone when they leave or their connection dies. What it does not do: store anything
 * about a person, accept free text from one person for another, or invent anyone. The count of people in a place is the
 * number of open sockets in it.
 *
 * Rooms live in memory. Restarting the server empties them, which is the right behaviour for "who is here right now".
 */

type Client = { ws: WebSocket; peer: Peer; room: Place; lastSeen: number; bucket: number; bucketAt: number; strikes: number }

export type PresenceStats = Record<Place, number>

export function attachPresence(server: Server, opts: { dataDir?: string; tickMs?: number; path?: string } = {}) {
  const path = opts.path ?? '/presence'
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false })
  const rooms = new Map<Place, Map<string, Client>>(PLACES.map((p) => [p, new Map()]))
  const lanterns = new Map<Place, boolean[]>(PLACES.map((p) => [p, Array.from({ length: LANTERNS }, () => false)]))
  const dirty = new Set<string>()

  const send = (ws: WebSocket, m: ServerMsg) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m))
  }
  const broadcast = (room: Place, m: ServerMsg, except?: string) => {
    const data = JSON.stringify(m)
    for (const c of rooms.get(room)!.values()) if (c.peer.id !== except && c.ws.readyState === WebSocket.OPEN) c.ws.send(data)
  }

  function leave(c: Client) {
    const r = rooms.get(c.room)!
    // Only remove this exact socket: a reconnect may already have replaced it under the same id.
    if (r.get(c.peer.id) !== c) return
    r.delete(c.peer.id)
    dirty.delete(c.peer.id)
    broadcast(c.room, { t: 'leave', id: c.peer.id })
    if (r.size === 0) lanterns.set(c.room, Array.from({ length: LANTERNS }, () => false))
  }

  function onMessage(state: { c: Client | null }, ws: WebSocket, raw: string) {
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return
    }
    const m = parseClient(parsed)
    if (!m) return void send(ws, { t: 'error', why: 'bad message' })

    if (m.t === 'ping') return void send(ws, { t: 'pong' })

    if (m.t === 'join') {
      if (state.c) return
      const r = rooms.get(m.room)!
      const previous = r.get(m.id)
      // The same browser coming back (after a dropped connection) takes over its own seat instead of being locked out.
      if (!previous && r.size >= CAPACITY) return void send(ws, { t: 'full', room: m.room, cap: CAPACITY })
      if (previous) {
        r.delete(m.id)
        previous.ws.close(4000, 'replaced')
      }
      // A seat handed over (a rename) keeps where you stand; a first join starts at the middle.
      const peer: Peer = { id: m.id, name: m.name, look: m.look, x: previous?.peer.x ?? 0, z: previous?.peer.z ?? 0, h: previous?.peer.h ?? 0, a: previous?.peer.a ?? 'idle' }
      const c: Client = { ws, peer, room: m.room, lastSeen: Date.now(), bucket: 40, bucketAt: Date.now(), strikes: 0 }
      state.c = c
      send(ws, { t: 'welcome', you: peer.id, room: m.room, cap: CAPACITY, peers: [...r.values()].map((x) => x.peer), lanterns: lanterns.get(m.room)! })
      r.set(peer.id, c)
      broadcast(m.room, { t: 'join', peer }, peer.id)
      return
    }

    const c = state.c
    if (!c) return
    switch (m.t) {
      case 'pos':
        c.peer.x = m.x
        c.peer.z = m.z
        c.peer.h = m.h
        c.peer.a = m.a
        dirty.add(c.peer.id)
        break
      case 'emote':
        broadcast(c.room, { t: 'emote', id: c.peer.id, k: m.k })
        break
      case 'lantern': {
        const l = lanterns.get(c.room)!
        l[m.i] = m.on
        broadcast(c.room, { t: 'lantern', i: m.i, on: m.on, by: c.peer.id })
        break
      }
      case 'burst':
        broadcast(c.room, { t: 'burst', id: c.peer.id, x: m.x, y: m.y, p: m.p }, c.peer.id)
        break
      case 'report':
        // A report is a line in a file for a human to read. Nothing happens automatically to the person named.
        if (opts.dataDir) {
          try {
            appendFileSync(join(opts.dataDir, 'reports.jsonl'), JSON.stringify({ at: new Date().toISOString(), room: c.room, from: c.peer.id, about: m.id, why: m.why }) + '\n')
          } catch {
            /* a failed log write must not break the room */
          }
        }
        break
    }
  }

  wss.on('connection', (ws: WebSocket) => {
    const state: { c: Client | null } = { c: null }
    let joinedWindow = setTimeout(() => ws.close(4001, 'no join'), 8000)
    ws.on('message', (data: Buffer) => {
      const now = Date.now()
      const c = state.c
      // A token bucket: 40 messages of burst, 30 per second sustained. Faster than a person can play.
      if (c) {
        c.bucket = Math.min(40, c.bucket + ((now - c.bucketAt) / 1000) * 30)
        c.bucketAt = now
        c.lastSeen = now
        if (c.bucket < 1) {
          if (++c.strikes > 200) ws.close(4008, 'slow down')
          return
        }
        c.bucket -= 1
      }
      onMessage(state, ws, data.toString('utf8'))
      if (state.c) clearTimeout(joinedWindow)
    })
    const gone = () => {
      clearTimeout(joinedWindow)
      if (state.c) leave(state.c)
    }
    ws.on('close', gone)
    ws.on('error', gone)
  })

  // 10 Hz: send the positions that changed since the last tick, one message per room.
  const tick = setInterval(() => {
    for (const [room, r] of rooms) {
      const moved = [...dirty].map((id) => r.get(id)).filter((c): c is Client => !!c)
      if (!moved.length) continue
      broadcast(room, { t: 'state', peers: moved.map((c) => ({ id: c.peer.id, x: c.peer.x, z: c.peer.z, h: c.peer.h, a: c.peer.a })) })
    }
    dirty.clear()
  }, opts.tickMs ?? 100)

  // Connections that went silent (a phone put in a pocket) are closed so they stop counting as someone being there.
  const sweep = setInterval(() => {
    const cutoff = Date.now() - 45_000
    for (const r of rooms.values()) for (const c of r.values()) if (c.lastSeen < cutoff) c.ws.terminate()
  }, 10_000)

  const onUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    if ((req.url ?? '').split('?')[0] !== path) return
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req))
  }
  server.on('upgrade', onUpgrade)

  return {
    stats(): PresenceStats {
      return Object.fromEntries(PLACES.map((p) => [p, rooms.get(p)!.size])) as PresenceStats
    },
    close() {
      clearInterval(tick)
      clearInterval(sweep)
      server.off('upgrade', onUpgrade)
      for (const client of wss.clients) client.terminate()
      wss.close()
    },
  }
}

export type { ClientMsg }
