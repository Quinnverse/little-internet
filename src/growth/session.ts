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
}
