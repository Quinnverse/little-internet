/**
 * The last time the owner was in this home, on this device.
 *
 * It lives in localStorage, not in the project: it is "when did I last open it here", not part of the home, so it never
 * goes into a backup, an export or a presence message. Nothing here is ever sent anywhere.
 *
 * The demo clock (`?demoNow=2027-03-01T10:00` in the address) changes what `now()` returns so a reviewer can see how the home
 * greets someone after a long time away. It only changes what is shown: while it is on, the real last-visit record is not
 * written, so trying it never changes a real record.
 */
const KEY = 'li-last-visit'

type Store = Pick<Storage, 'getItem' | 'setItem'>

export function demoNow(search: string): Date | null {
  const v = new URLSearchParams(search).get('demoNow')
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

export function lastVisit(store: Store): Date | null {
  try {
    const v = store.getItem(KEY)
    if (!v) return null
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? null : d
  } catch {
    return null
  }
}

/**
 * Reads the previous visit, then records this one (unless the demo clock is on). Returns what to greet with: the previous
 * visit, which is what the greeting compares against, not the one just recorded.
 */
export function enterHome(store: Store, search: string, real: Date): { last: Date | null; now: Date; demo: boolean } {
  const demo = demoNow(search)
  const last = lastVisit(store)
  if (!demo) {
    try {
      store.setItem(KEY, real.toISOString())
    } catch {
      /* private mode or full storage: the greeting just will not remember */
    }
  }
  return { last, now: demo ?? real, demo: !!demo }
}
