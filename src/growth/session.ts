// growth: remembers, for this page load only, when the owner was last here BEFORE this visit was recorded, so Boo can say
// "you were away N days" truthfully even after the visit has been written. Not stored; a reload reads it from the project again.
let captured = false
let previous: string | undefined

export function capturePreviousSeen(lastSeen: string | undefined): void {
  if (captured) return
  captured = true
  previous = lastSeen
}
export const previousSeen = (): string | undefined => previous
/** Test hook. */
export function resetSession(): void {
  captured = false
  previous = undefined
  returnComputed = false
  returnValue = null
  returnShown = false
}

// The "it grew" line is worked out once per page load, from the stored visit BEFORE this one was recorded. If the home is
// mounted more than once in a session (it is rebuilt when the owner moves between places), later mounts reuse the same line
// instead of finding the visit already recorded; it is shown at most once.
let returnComputed = false
let returnValue: { en: string; zh: string } | null = null
let returnShown = false

export function sessionReturnLine(compute: () => { en: string; zh: string } | null): { en: string; zh: string } | null {
  if (!returnComputed) {
    returnComputed = true
    returnValue = compute()
  }
  return returnShown ? null : returnValue
}
export function markReturnShown(): void {
  returnShown = true
}
