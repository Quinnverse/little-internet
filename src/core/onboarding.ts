/**
 * The first-run journey ("Welcome Home") and gentle daily goals.
 *
 * Deliberately stored in localStorage, keyed by site slug — NOT in the Project.
 * Reason: onboarding is a device/owner preference, not part of the portable,
 * private-by-default home. Keeping it out of Project preserves backup/export
 * compatibility and the privacy model (a visitor never sees any of this).
 *
 * Design rules (from the V5.2 spec, §2):
 *  - one continuous, Boo-led journey instead of a chain of popups;
 *  - every step is skippable, the whole guide can be paused, resumed and replayed;
 *  - nothing is ever marked done by the UI pretending: steps complete from real
 *    product state (a post really saved, the atelier really opened…);
 *  - the optional camera step never gates completion, and no step punishes.
 */

/** The twelve steps of arriving, in the order a person actually meets them. */
export const JOURNEY_STEPS = [
  'arrive', // 1 the door opens (opening narration)
  'key', // 2 the keys to this home
  'name', // 3 your name and your character
  'house', // 4 cabin or villa
  'enter', // 5 walk into the home
  'boo', // 6 meet Boo for the first time
  'place', // 7 place or move one piece of furniture
  'write', // 8 write the first record
  'computer', // 9 use the computer to reach your website
  'web', // 10 decorate the website once
  'mail', // 11 meet the mailbox, friends and gifts
  'camera', // 12 (optional) camera interaction and drawing in the air
] as const

export type JourneyStep = (typeof JOURNEY_STEPS)[number]
/** Kept as an alias so older imports keep working. */
export type FirstDayStep = JourneyStep

/** Steps that never block "the journey is done" — they are an invitation, not a task. */
export const OPTIONAL_STEPS: readonly JourneyStep[] = ['camera']
export const REQUIRED_STEPS: readonly JourneyStep[] = JOURNEY_STEPS.filter((s) => !OPTIONAL_STEPS.includes(s))

export const DAILY_GOALS = ['write', 'company', 'neighbour', 'mail'] as const
export type DailyGoal = (typeof DAILY_GOALS)[number]

export type StepStatus = 'pending' | 'done' | 'skipped'

/**
 * Where the current step happens in the room, so the guide can point at it instead of describing it.
 * A hotspot id is a thing in the 3D room; a selector is a button in the interface.
 */
export type Goal = { kind: 'hotspot'; id: string } | { kind: 'dom'; selector: string }

/** The place each step is really done, and where the guide points while it is still pending. */
export const STEP_GOALS: Record<JourneyStep, Goal> = {
  arrive: { kind: 'hotspot', id: 'door' },
  key: { kind: 'hotspot', id: 'door' },
  name: { kind: 'dom', selector: '.hud-actions .round[aria-label]' },
  house: { kind: 'dom', selector: '.hud-actions .round.wide' },
  enter: { kind: 'dom', selector: '.hud-hint' },
  boo: { kind: 'hotspot', id: 'pet' },
  place: { kind: 'dom', selector: '.hud-actions .round.wide' },
  write: { kind: 'hotspot', id: 'diary' },
  computer: { kind: 'hotspot', id: 'computer' },
  web: { kind: 'dom', selector: '.dock .dock-more-btn' },
  mail: { kind: 'hotspot', id: 'mailbox' },
  camera: { kind: 'dom', selector: '.hud-actions .round[aria-label="Boo perception"]' },
}

/**
 * The step the guide is pointing at right now: the first required one still pending. The optional camera
 * step is only offered when everything else is settled, so it can never look like unfinished homework.
 */
export function currentGoal(o: Onboarding): JourneyStep | null {
  const next = REQUIRED_STEPS.find((s) => status(o, s) === 'pending')
  if (next) return next
  return status(o, 'camera') === 'pending' ? 'camera' : null
}

export type Onboarding = {
  /** Bumped when the step list changes; used to migrate old saves. */
  version: number
  introSeen: boolean
  /** The whole guide card is hidden (the owner closed it for good). */
  dismissed: boolean
  /** The guide is paused: the card stays, but Boo stops nudging. */
  paused: boolean
  done: JourneyStep[]
  skipped: JourneyStep[]
  walkCount: number
  /** How many times the walkthrough was replayed from the beginning. */
  replays: number
  /** Local date (YYYY-MM-DD) the daily goals were last refreshed. */
  day: string
  daily: DailyGoal[]
}

export const JOURNEY_VERSION = 2

export const EMPTY_ONBOARDING: Onboarding = {
  version: JOURNEY_VERSION,
  introSeen: false,
  dismissed: false,
  paused: false,
  done: [],
  skipped: [],
  walkCount: 0,
  replays: 0,
  day: '',
  daily: [],
}

/**
 * Saves made before the journey was rewritten used six short step names. They are
 * translated instead of thrown away, so an existing owner does not lose progress.
 */
const LEGACY_STEPS: Record<string, JourneyStep> = {
  walk: 'enter',
  diary: 'write',
  pet: 'boo',
  decorate: 'place',
  website: 'web',
  publish: 'computer',
}

export function localDay(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const key = (slug: string) => `li-onboarding:${slug}`

/**
 * A tiny in-memory stand-in so the pure logic also runs where localStorage is
 * absent (node tests, privacy-restricted browsers). Real browsers use the real
 * localStorage — nothing here ever reaches the server or the Project.
 */
const memory = new Map<string, string>()
const store = {
  get(k: string) {
    try { return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : memory.get(k) ?? null }
    catch { return memory.get(k) ?? null }
  },
  set(k: string, v: string) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(k, v)
      else memory.set(k, v)
    } catch { memory.set(k, v) }
  },
}

const isStep = (x: unknown): x is JourneyStep => typeof x === 'string' && (JOURNEY_STEPS as readonly string[]).includes(x)

function readSteps(raw: unknown): JourneyStep[] {
  if (!Array.isArray(raw)) return []
  const out: JourneyStep[] = []
  for (const x of raw) {
    if (isStep(x)) out.push(x)
    else if (typeof x === 'string' && LEGACY_STEPS[x]) out.push(LEGACY_STEPS[x]!)
  }
  return [...new Set(out)]
}

/** Read progress. Unknown/corrupt shapes fall back to the empty state. */
export function loadOnboarding(slug: string): Onboarding {
  try {
    const raw = store.get(key(slug))
    if (!raw) return { ...EMPTY_ONBOARDING, done: [], skipped: [], daily: [] }
    const o = JSON.parse(raw) as Partial<Onboarding>
    const done = readSteps(o.done)
    const skipped = readSteps(o.skipped).filter((s) => !done.includes(s))
    const daily = Array.isArray(o.daily) ? o.daily.filter((x): x is DailyGoal => DAILY_GOALS.includes(x as DailyGoal)) : []
    const today = localDay()
    return {
      version: JOURNEY_VERSION,
      introSeen: o.introSeen === true,
      dismissed: o.dismissed === true,
      paused: o.paused === true,
      done,
      skipped,
      walkCount: typeof o.walkCount === 'number' && o.walkCount >= 0 ? Math.floor(o.walkCount) : 0,
      replays: typeof o.replays === 'number' && o.replays >= 0 ? Math.floor(o.replays) : 0,
      day: today,
      daily: o.day === today ? [...new Set(daily)] : [],
    }
  } catch {
    return { ...EMPTY_ONBOARDING, done: [], skipped: [], daily: [] }
  }
}

export function saveOnboarding(slug: string, o: Onboarding): void {
  store.set(key(slug), JSON.stringify(o))
}

export function status(o: Onboarding, step: JourneyStep): StepStatus {
  if (o.done.includes(step)) return 'done'
  if (o.skipped.includes(step)) return 'skipped'
  return 'pending'
}

export function completeStep(o: Onboarding, step: JourneyStep): Onboarding {
  if (o.done.includes(step)) return o
  return { ...o, done: [...o.done, step], skipped: o.skipped.filter((s) => s !== step) }
}

/** "Not now" — the step stays visible as skipped and can be picked up later. */
export function skipStep(o: Onboarding, step: JourneyStep): Onboarding {
  if (o.done.includes(step) || o.skipped.includes(step)) return o
  return { ...o, skipped: [...o.skipped, step] }
}

export function unskipStep(o: Onboarding, step: JourneyStep): Onboarding {
  return o.skipped.includes(step) ? { ...o, skipped: o.skipped.filter((s) => s !== step) } : o
}

export function setPaused(o: Onboarding, paused: boolean): Onboarding {
  return o.paused === paused ? o : { ...o, paused }
}

/**
 * "Move in again": the whole arrival starts over — the opening, the key, every step. Only the guide's own
 * memory is touched; the home, its furniture and its records are not.
 */
export function restartJourney(o: Onboarding): Onboarding {
  return {
    ...EMPTY_ONBOARDING,
    day: o.day,
    daily: [...o.daily],
  }
}

/**
 * "Show me that again": the card comes back, the guide is un-paused, but nothing
 * is un-done — the owner keeps the progress they already made.
 */
export function replayJourney(o: Onboarding): Onboarding {
  return { ...o, dismissed: false, paused: false, replays: o.replays + 1 }
}

/** Three small walks count as "you have explored your home" — no precise gestures required. */
export const COMPLETE_AFTER_WALKS = 3
export function notedWalk(o: Onboarding): Onboarding {
  const walkCount = o.walkCount + 1
  return walkCount >= COMPLETE_AFTER_WALKS ? completeStep({ ...o, walkCount }, 'enter') : { ...o, walkCount }
}

export function completeGoal(o: Onboarding, goal: DailyGoal): Onboarding {
  const today = localDay()
  const base = o.day === today ? o : { ...o, day: today, daily: [] }
  if (base.daily.includes(goal)) return base
  return { ...base, daily: [...base.daily, goal] }
}

/** The next step Boo would suggest: the first required one that is still pending. */
export function nextStep(o: Onboarding): JourneyStep | null {
  return REQUIRED_STEPS.find((s) => status(o, s) === 'pending') ?? null
}

/**
 * Where the journey stands. `remaining` counts required steps that are neither done
 * nor skipped; the optional camera step is reported separately so it can be shown
 * as an invitation without ever looking like unfinished homework.
 */
export function progressInfo(o: Onboarding): { done: number; skipped: number; total: number; ratio: number; optionalDone: boolean } {
  const done = REQUIRED_STEPS.filter((s) => status(o, s) === 'done').length
  const skipped = REQUIRED_STEPS.filter((s) => status(o, s) === 'skipped').length
  return {
    done,
    skipped,
    total: REQUIRED_STEPS.length,
    ratio: (done + skipped) / REQUIRED_STEPS.length,
    optionalDone: status(o, 'camera') === 'done',
  }
}

/** Progress 0..1 for the task card (skipped steps count as settled, not as failures). */
export function progress(o: Onboarding): number {
  return progressInfo(o).ratio
}

export function firstDayComplete(o: Onboarding): boolean {
  return REQUIRED_STEPS.every((s) => status(o, s) !== 'pending')
}
