/**
 * Keeps an expensive thing (the hand model) alive between users.
 *
 * Building the hand landmarker is the slowest part of starting hand play, and it used to be thrown away every time the
 * camera stopped. Turning hands off and on, or moving from one place to another and using them there, paid for it again.
 *
 * `acquire` returns a handle. The first one builds the thing; anyone asking while it is being built waits for the same
 * build. `release` does not close it: it stays for `idleMs` in case somebody comes back, then it is closed for real
 * and its memory goes. A failed build is not remembered, so the next try starts fresh.
 */
export type Closable = { close: () => void }

export type Handle<T extends Closable> = { value: T; release: () => void }

type Entry<T extends Closable> = { promise: Promise<T>; refs: number; timer: ReturnType<typeof setTimeout> | null; value: T | null; dead: boolean }

export class Pool<T extends Closable> {
  private entries = new Map<string, Entry<T>>()
  private idleMs: number

  constructor(idleMs: number) {
    this.idleMs = idleMs
  }

  async acquire(key: string, build: () => Promise<T>): Promise<Handle<T>> {
    let e = this.entries.get(key)
    if (e && e.dead) e = undefined
    if (!e) {
      const entry: Entry<T> = { promise: undefined as unknown as Promise<T>, refs: 0, timer: null, value: null, dead: false }
      entry.promise = build().then(
        (v) => ((entry.value = v), v),
        (err) => {
          // Do not remember a failure.
          entry.dead = true
          if (this.entries.get(key) === entry) this.entries.delete(key)
          throw err
        },
      )
      this.entries.set(key, entry)
      e = entry
    }
    const entry = e
    entry.refs++
    if (entry.timer) {
      clearTimeout(entry.timer)
      entry.timer = null
    }
    let value: T
    try {
      value = await entry.promise
    } catch (err) {
      entry.refs--
      throw err
    }
    let released = false
    return {
      value,
      release: () => {
        if (released) return
        released = true
        entry.refs--
        if (entry.refs > 0 || entry.dead) return
        entry.timer = setTimeout(() => {
          entry.timer = null
          if (entry.refs > 0 || entry.dead) return
          entry.dead = true
          if (this.entries.get(key) === entry) this.entries.delete(key)
          try {
            value.close()
          } catch {
            /* already closed */
          }
        }, this.idleMs)
      },
    }
  }

  /** How many things are alive (in use or waiting out their idle time). For tests and the cache status line. */
  get size() {
    return this.entries.size
  }

  /** Closes and forgets one entry even if it is in use (the thing broke). Handles already given out stay harmless. */
  evict(key: string): void {
    const e = this.entries.get(key)
    if (!e) return
    if (e.timer) clearTimeout(e.timer)
    e.dead = true
    this.entries.delete(key)
    try {
      e.value?.close()
    } catch {
      /* already closed */
    }
  }

  /** What a call to `acquire(key)` right now would find: nothing, a build in progress, or a finished one. */
  state(key: string): 'none' | 'building' | 'ready' {
    const e = this.entries.get(key)
    if (!e || e.dead) return 'none'
    return e.value ? 'ready' : 'building'
  }

  /** Closes everything that nobody is using, now. */
  drain() {
    for (const [key, e] of this.entries) {
      if (e.refs > 0) continue
      if (e.timer) clearTimeout(e.timer)
      e.dead = true
      this.entries.delete(key)
      try {
        e.value?.close()
      } catch {
        /* already closed */
      }
    }
  }
}
