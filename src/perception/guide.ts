/**
 * The gesture guide, as a pure state machine.
 *
 * Six small things to try, in the order that makes sense for a first hand: show a hand, wave, open the
 * palm, thumbs up, make a heart with both hands, then pinch to draw. Order is a suggestion, not a
 * requirement: doing any of them ticks that line, because someone who opens their palm first has still
 * learned something. Skipping a line is always allowed, and nothing here is ever required to use the app.
 */
export const GUIDE_STEPS = ['raise', 'wave', 'open_palm', 'thumbs_up', 'heart', 'pinch'] as const
export type GuideStep = (typeof GUIDE_STEPS)[number]

/** What counts for each line. 'raise' is not a gesture: it is satisfied by a hand being seen at all. */
export const GUIDE_SIGNAL: Record<GuideStep, string> = {
  raise: 'hand',
  wave: 'wave',
  open_palm: 'open_palm',
  thumbs_up: 'thumbs_up',
  heart: 'heart',
  pinch: 'pinch_start',
}

export type GuideState = {
  /** Ticked lines, in the order they were tried. */
  done: GuideStep[]
  /** Lines the owner passed on. They stop being "next" but can still be ticked later. */
  skipped: GuideStep[]
}

export const NEW_GUIDE: GuideState = { done: [], skipped: [] }

const STEP_OF_SIGNAL = new Map<string, GuideStep>(GUIDE_STEPS.map((s) => [GUIDE_SIGNAL[s], s]))

/** The line to invite next, or null when there is nothing left to invite. */
export function currentStep(g: GuideState): GuideStep | null {
  return GUIDE_STEPS.find((s) => !g.done.includes(s) && !g.skipped.includes(s)) ?? null
}

/** Ticks whatever line the signal belongs to. Returns the same state object when nothing changed. */
export function mark(g: GuideState, signal: string): { state: GuideState; ticked: GuideStep | null } {
  const step = STEP_OF_SIGNAL.get(signal)
  if (!step || g.done.includes(step)) return { state: g, ticked: null }
  return { state: { ...g, done: [...g.done, step] }, ticked: step }
}

export function skip(g: GuideState, step: GuideStep): GuideState {
  if (g.done.includes(step) || g.skipped.includes(step)) return g
  return { ...g, skipped: [...g.skipped, step] }
}

export function unskip(g: GuideState): GuideState {
  return g.skipped.length ? { ...g, skipped: [] } : g
}

/** "Go again": forget both ticks and passes, so the six lines start from the top. */
export function resetGuide(g: GuideState): GuideState {
  return g.done.length || g.skipped.length ? { done: [], skipped: [] } : g
}

export function guideDone(g: GuideState): boolean {
  return GUIDE_STEPS.every((s) => g.done.includes(s))
}

export function guideProgress(g: GuideState): { done: number; total: number } {
  return { done: g.done.length, total: GUIDE_STEPS.length }
}

/** Restores from storage without trusting it: anything unknown is dropped, duplicates collapse. */
export function readGuide(raw: unknown): GuideState {
  if (!raw || typeof raw !== 'object') return NEW_GUIDE
  const o = raw as { done?: unknown; skipped?: unknown }
  const pick = (v: unknown): GuideStep[] =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is GuideStep => GUIDE_STEPS.includes(x as GuideStep)))] : []
  return { done: pick(o.done), skipped: pick(o.skipped) }
}
