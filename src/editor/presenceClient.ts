import { newPresenceId, type Anim, type Emote, type Look, type Peer, type Place, type ServerMsg } from '../core/presence.ts'

/**
 * The browser side of the public places: one WebSocket per place, with reconnection.
 *
 * It sends where you are and what you are doing, and nothing else about you: no camera frames, no landmarks, no account.
 * The id is a random string kept on this device, so the same browser comes back as the same seat.
 */

export type PresenceStatus = 'connecting' | 'live' | 'reconnecting' | 'full' | 'offline'

const ID_KEY = 'li-presence-id'
const BLOCK_KEY = 'li-blocked'

export function presenceId(): string {
  try {
    const v = localStorage.getItem(ID_KEY)
    if (v && /^[a-z0-9]{8,32}$/.test(v)) return v
    const id = newPresenceId()
    localStorage.setItem(ID_KEY, id)
    return id
  } catch {
    return newPresenceId()
  }
}

const NAME_KEY = 'li-show-name'
/** Whether to show this home's name to people in public places. Off unless the owner turns it on, per device. */
export function showNamePref(): boolean {
  try {
    return localStorage.getItem(NAME_KEY) === '1'
  } catch {
    return false
  }
}
export function setShowNamePref(v: boolean) {
  try {
    localStorage.setItem(NAME_KEY, v ? '1' : '0')
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
}
/** The name others see. Empty means "Guest XXXX", made from the anonymous id, so nobody is identified by default. */
export const presenceName = (homeTitle: string): string => (showNamePref() ? homeTitle.trim().slice(0, 24) : '')

export function blockedIds(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(BLOCK_KEY) ?? '[]') as unknown
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}
export function blockId(id: string) {
  const s = blockedIds()
  s.add(id)
  try {
    localStorage.setItem(BLOCK_KEY, JSON.stringify([...s].slice(-200)))
  } catch {
    /* private mode: the block lasts until the page closes */
  }
}
export function unblockAll() {
  try {
    localStorage.removeItem(BLOCK_KEY)
  } catch {
    /* nothing to clear */
  }
}

export type PresenceHandlers = {
  onStatus: (s: PresenceStatus) => void
  /** The full list of other people here, whenever it changes (someone arrived, left, or you just connected). */
  onPeers: (peers: Peer[]) => void
  onState: (id: string, x: number, z: number, h: number, a: Anim) => void
  onEmote: (id: string, k: Emote) => void
  onLantern: (i: number, on: boolean, by: string) => void
  onLanterns: (all: boolean[]) => void
  onBurst: (id: string, x: number, y: number, p: number) => void
}

export class PresenceClient {
  readonly id = presenceId()
  private ws: WebSocket | null = null
  private peers = new Map<string, Peer>()
  private closed = false
  private tries = 0
  private timer = 0
  private ping = 0
  private lastPos = 0
  private blocked = blockedIds()
  status: PresenceStatus = 'connecting'

  private opts: { room: Place; name: string; look: Look; url?: string }
  private h: PresenceHandlers

  constructor(opts: { room: Place; name: string; look: Look; url?: string }, h: PresenceHandlers) {
    this.opts = opts
    this.h = h
    this.open()
  }

  private url() {
    if (this.opts.url) return this.opts.url
    const u = new URL('presence', document.baseURI)
    u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
    return u.href
  }

  private set(s: PresenceStatus) {
    if (this.status === s) return
    this.status = s
    this.h.onStatus(s)
  }

  private open() {
    if (this.closed) return
    let ws: WebSocket
    try {
      ws = new WebSocket(this.url())
    } catch {
      this.set('offline')
      return
    }
    this.ws = ws
    ws.onopen = () => {
      this.tries = 0
      ws.send(JSON.stringify({ t: 'join', room: this.opts.room, id: this.id, name: this.opts.name, look: this.opts.look }))
      window.clearInterval(this.ping)
      this.ping = window.setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('{"t":"ping"}'), 15_000)
    }
    ws.onmessage = (e) => {
      if (this.ws !== ws) return
      let m: ServerMsg
      try {
        m = JSON.parse(String(e.data)) as ServerMsg
      } catch {
        return
      }
      this.handle(m)
    }
    ws.onclose = (e) => {
      // A socket that was replaced on purpose (a rename opens the new one first) must not touch the live state.
      if (this.ws !== ws) return
      window.clearInterval(this.ping)
      if (this.closed) return
      this.peers.clear()
      this.h.onPeers([])
      // 4000: the same browser took this seat from another tab. Do not fight it.
      if (e.code === 4000) return void this.set('offline')
      if (this.status === 'full') return
      this.set(this.tries === 0 && this.status === 'connecting' ? 'offline' : 'reconnecting')
      // The first connect failing means there is no server to talk to (a static host); keep trying quietly.
      const wait = Math.min(10_000, 1000 * 2 ** Math.min(this.tries++, 4))
      this.timer = window.setTimeout(() => this.open(), wait)
    }
    ws.onerror = () => undefined
  }

  private emitPeers() {
    this.h.onPeers([...this.peers.values()].filter((p) => !this.blocked.has(p.id)))
  }

  private handle(m: ServerMsg) {
    switch (m.t) {
      case 'welcome':
        this.peers = new Map(m.peers.filter((p) => p.id !== this.id).map((p) => [p.id, p]))
        this.set('live')
        this.emitPeers()
        this.h.onLanterns(m.lanterns)
        break
      case 'join':
        if (m.peer.id !== this.id) {
          this.peers.set(m.peer.id, m.peer)
          this.emitPeers()
        }
        break
      case 'leave':
        if (this.peers.delete(m.id)) this.emitPeers()
        break
      case 'state':
        for (const p of m.peers) {
          const known = this.peers.get(p.id)
          if (!known || p.id === this.id || this.blocked.has(p.id)) continue
          Object.assign(known, p)
          this.h.onState(p.id, p.x, p.z, p.h, p.a)
        }
        break
      case 'emote':
        if (!this.blocked.has(m.id)) this.h.onEmote(m.id, m.k)
        break
      case 'lantern':
        this.h.onLantern(m.i, m.on, m.by)
        break
      case 'burst':
        if (!this.blocked.has(m.id)) this.h.onBurst(m.id, m.x, m.y, m.p)
        break
      case 'full':
        this.set('full')
        break
    }
  }

  private send(m: Record<string, unknown>) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m))
  }

  pos(x: number, z: number, h: number, a: Anim) {
    const now = performance.now()
    if (now - this.lastPos < 90) return
    this.lastPos = now
    this.send({ t: 'pos', x: +x.toFixed(2), z: +z.toFixed(2), h: +h.toFixed(2), a })
  }
  emote(k: Emote) {
    this.send({ t: 'emote', k })
  }
  lantern(i: number, on: boolean) {
    this.send({ t: 'lantern', i, on })
  }
  burst(x: number, y: number, p: number) {
    this.send({ t: 'burst', x, y, p })
  }
  report(id: string, why = '') {
    this.send({ t: 'report', id, why })
  }
  block(id: string) {
    blockId(id)
    this.blocked = blockedIds()
    this.peers.delete(id)
    this.emitPeers()
  }
  rename(name: string) {
    if (name === this.opts.name) return
    this.opts.name = name
    if (this.ws?.readyState === WebSocket.OPEN) {
      // Join again under the same id on a new socket first. The server hands the seat over without a `leave`, so other
      // people see the name change, not you walking out and back in. The old socket is closed by the server (4000).
      const old = this.ws
      this.open()
      old.close(4002, 'rename')
    }
  }
  get others() {
    return [...this.peers.values()].filter((p) => !this.blocked.has(p.id))
  }
  close() {
    this.closed = true
    window.clearTimeout(this.timer)
    window.clearInterval(this.ping)
    this.ws?.close()
  }
}
