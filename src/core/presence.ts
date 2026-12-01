/**
 * Shared, pure rules for the public places: who may be where, what a message may contain, how big a room is.
 * Used by the server (to refuse bad input) and by the client (to build only valid messages), so the two cannot drift.
 *
 * What travels is small and anonymous: a position, a heading, an animation name, an emote name. Never video, never a
 * face, never a landmark. The camera stays on the owner's device.
 */

export const PLACES = ['plaza', 'garden', 'lawn', 'hill', 'temple'] as const
export type Place = (typeof PLACES)[number]
export const isPlace = (v: unknown): v is Place => typeof v === 'string' && (PLACES as readonly string[]).includes(v)

export const CAPACITY = 24
export const LANTERNS = 8
export const ANIMS = ['idle', 'walk', 'sit', 'wave'] as const
export type Anim = (typeof ANIMS)[number]
export const EMOTES = ['wave', 'heart', 'cheer'] as const
export type Emote = (typeof EMOTES)[number]
export const LOOKS = ['warm', 'cool'] as const
export type Look = (typeof LOOKS)[number]

/** Half the width of every public place, in world units. Positions outside are clamped, not trusted. */
export const BOUNDS = 26

export type Peer = { id: string; name: string; look: Look; x: number; z: number; h: number; a: Anim }

export type ClientMsg =
  | { t: 'join'; room: Place; id: string; name: string; look: Look }
  | { t: 'pos'; x: number; z: number; h: number; a: Anim }
  | { t: 'emote'; k: Emote }
  | { t: 'lantern'; i: number; on: boolean }
  | { t: 'burst'; x: number; y: number; p: number }
  | { t: 'report'; id: string; why: string }
  | { t: 'ping' }

export type ServerMsg =
  | { t: 'welcome'; you: string; room: Place; cap: number; peers: Peer[]; lanterns: boolean[] }
  | { t: 'join'; peer: Peer }
  | { t: 'leave'; id: string }
  | { t: 'state'; peers: { id: string; x: number; z: number; h: number; a: Anim }[] }
  | { t: 'emote'; id: string; k: Emote }
  | { t: 'lantern'; i: number; on: boolean; by: string }
  | { t: 'burst'; id: string; x: number; y: number; p: number }
  | { t: 'full'; room: Place; cap: number }
  | { t: 'pong' }
  | { t: 'error'; why: string }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

/** A name anyone can read: printable, one line, short. Empty becomes a neutral guest name. */
export function cleanName(v: unknown, id = ''): string {
  const s = typeof v === 'string' ? v.replace(/[\t\n\r\u2028\u2029]+/g, ' ').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) : ''
  return s || `Guest ${id.slice(0, 4).toUpperCase() || '0000'}`
}

export const cleanId = (v: unknown): string | null => (typeof v === 'string' && /^[a-z0-9]{8,32}$/.test(v) ? v : null)

/** Turns whatever arrived into a valid message, or null. Never throws. */
export function parseClient(raw: unknown): ClientMsg | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  switch (m.t) {
    case 'join': {
      const id = cleanId(m.id)
      if (!id || !isPlace(m.room)) return null
      return { t: 'join', room: m.room, id, name: cleanName(m.name, id), look: (LOOKS as readonly unknown[]).includes(m.look) ? (m.look as Look) : 'warm' }
    }
    case 'pos':
      return {
        t: 'pos',
        x: clamp(num(m.x), -BOUNDS, BOUNDS),
        z: clamp(num(m.z), -BOUNDS, BOUNDS),
        h: clamp(num(m.h), -7, 7),
        a: (ANIMS as readonly unknown[]).includes(m.a) ? (m.a as Anim) : 'idle',
      }
    case 'emote':
      return (EMOTES as readonly unknown[]).includes(m.k) ? { t: 'emote', k: m.k as Emote } : null
    case 'lantern': {
      const i = num(m.i, -1)
      return Number.isInteger(i) && i >= 0 && i < LANTERNS && typeof m.on === 'boolean' ? { t: 'lantern', i, on: m.on } : null
    }
    case 'burst':
      return { t: 'burst', x: clamp(num(m.x), -1, 1), y: clamp(num(m.y), -1, 1), p: clamp(num(m.p, 0.5), 0, 1) }
    case 'report': {
      const id = cleanId(m.id)
      return id ? { t: 'report', id, why: typeof m.why === 'string' ? m.why.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120) : '' } : null
    }
    case 'ping':
      return { t: 'ping' }
    default:
      return null
  }
}

/** A fresh anonymous id for this browser. It is not an account and carries no personal data. */
export function newPresenceId(rand: () => number = Math.random): string {
  let s = ''
  while (s.length < 16) s += Math.floor(rand() * 36).toString(36)
  return s
}
