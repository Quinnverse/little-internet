/**
 * The little ghost's name.
 *
 * The room used to call it Boo no matter what. Now the owner names it once and every surface that speaks
 * to it — the bubble over its head, the tour, the chat panel, the published room — says the same name.
 * `privateHome.petName` is the owner's own word for it; `ghost.name` stays in step for older saves and
 * for the public room, which reads the ghost block.
 */
export const DEFAULT_PET = 'Boo'

export function petNameOf(p: { privateHome?: { petName?: string } | undefined; ghost: { name?: string } }): string {
  const own = p.privateHome?.petName?.trim()
  if (own) return own.slice(0, 24)
  const old = p.ghost.name?.trim()
  return old ? old.slice(0, 24) : DEFAULT_PET
}

/** A name is a name: trim it, keep it one line, cap it, and never let it be empty. */
export function cleanPetName(raw: string): string {
  const flat = raw.replace(/\s+/g, ' ').trim().slice(0, 24)
  return flat || DEFAULT_PET
}
