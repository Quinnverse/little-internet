import type { Keep, Project } from './schema.ts'

/**
 * The jar: what the owner has kept from play outside. Pure functions over the project, so the UI applies them as an
 * ordinary editor command and the project is validated and saved like any other change.
 *
 * Keeps are private. They sit in `privateHome`, which is never in a site export, a backup meant for sharing, or a
 * presence message.
 */
export const MAX_KEEPS = 300

export function keepsOf(p: Pick<Project, 'privateHome'>): readonly Keep[] {
  return p.privateHome?.keeps ?? []
}

export function countKeeps(p: Pick<Project, 'privateHome'>, kind: Keep['kind']): number {
  return keepsOf(p).filter((k) => k.kind === kind).length
}

/** Adds one keepsake. When the jar is full the oldest goes, so keeping something never fails. */
export function addKeep(keep: Keep): (p: Project) => Project {
  return (p) => {
    const next = [...keepsOf(p), keep]
    return { ...p, privateHome: { ...p.privateHome, keeps: next.length > MAX_KEEPS ? next.slice(next.length - MAX_KEEPS) : next } }
  }
}

/** Fireflies it takes to be able to make one jar lamp. Keeping fireflies is never spent: a lamp does not use them up. */
export const FIREFLIES_PER_LAMP = 3

/** How many jar lamps the owner has earned so far. */
export const lampsEarned = (p: Pick<Project, 'privateHome'>): number => Math.floor(countKeeps(p, 'firefly') / FIREFLIES_PER_LAMP)
