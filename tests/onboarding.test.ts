import { describe, expect, it } from 'vitest'
// Node test env has no localStorage; provide a minimal in-memory one so the
// storage-backed behaviour (including corrupt data) is actually exercised.
if (typeof globalThis.localStorage === 'undefined') {
  const m = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => { m.set(k, v) },
      removeItem: (k: string) => { m.delete(k) },
      clear: () => m.clear(),
    },
    configurable: true,
  })
}
import {
  COMPLETE_AFTER_WALKS,
  JOURNEY_STEPS,
  REQUIRED_STEPS,
  completeGoal,
  currentGoal,
  restartJourney,
  STEP_GOALS,
  completeStep,
  firstDayComplete,
  loadOnboarding,
  localDay,
  nextStep,
  notedWalk,
  progress,
  progressInfo,
  replayJourney,
  saveOnboarding,
  setPaused,
  skipStep,
  status,
  unskipStep,
} from '../src/core/onboarding.ts'

const uid = () => `t-${Math.random()}`

describe('first-run journey', () => {
  it('starts empty, unpaused, and never persists into the Project', () => {
    const o = loadOnboarding(uid())
    expect(o.done).toEqual([])
    expect(o.skipped).toEqual([])
    expect(o.introSeen).toBe(false)
    expect(o.paused).toBe(false)
    expect(o.daily).toEqual([])
  })

  it('has twelve steps, one of which is optional and never gates the journey', () => {
    expect(JOURNEY_STEPS.length).toBe(12)
    expect(JOURNEY_STEPS).toContain('camera')
    expect(REQUIRED_STEPS).not.toContain('camera')
    expect(REQUIRED_STEPS.length).toBe(11)
  })

  it('counts walks and only completes "enter" after enough real moves', () => {
    let o = loadOnboarding(uid())
    for (let i = 1; i < COMPLETE_AFTER_WALKS; i++) {
      o = notedWalk(o)
      expect(o.done).not.toContain('enter')
    }
    o = notedWalk(o)
    expect(o.done).toContain('enter')
    expect(progress(o)).toBeCloseTo(1 / REQUIRED_STEPS.length)
  })

  it('does not double-count a completed step', () => {
    const once = completeStep(loadOnboarding(uid()), 'write')
    const twice = completeStep(once, 'write')
    expect(twice.done).toEqual(['write'])
  })

  it('completes only when every required step is done or skipped', () => {
    let o = loadOnboarding(uid())
    expect(firstDayComplete(o)).toBe(false)
    for (const s of REQUIRED_STEPS) o = completeStep(o, s)
    expect(firstDayComplete(o)).toBe(true)
    expect(progress(o)).toBe(1)
  })

  it('lets the owner skip a step: it settles the step but can be picked up again', () => {
    let o = skipStep(loadOnboarding(uid()), 'web')
    expect(status(o, 'web')).toBe('skipped')
    expect(o.done).not.toContain('web')
    expect(progressInfo(o).skipped).toBe(1)
    o = unskipStep(o, 'web')
    expect(status(o, 'web')).toBe('pending')
    // Completing a skipped step promotes it instead of leaving both marks.
    o = completeStep(skipStep(o, 'mail'), 'mail')
    expect(status(o, 'mail')).toBe('done')
    expect(o.skipped).not.toContain('mail')
  })

  it('never counts the optional camera step as homework', () => {
    let o = loadOnboarding(uid())
    for (const s of REQUIRED_STEPS) o = completeStep(o, s)
    expect(firstDayComplete(o)).toBe(true)
    expect(progressInfo(o).optionalDone).toBe(false)
    o = completeStep(o, 'camera')
    expect(progressInfo(o).optionalDone).toBe(true)
    expect(progress(o)).toBe(1)
  })

  it('suggests the next pending required step, and honours pause', () => {
    let o = loadOnboarding(uid())
    expect(nextStep(o)).toBe('arrive')
    o = completeStep(o, 'arrive')
    expect(nextStep(o)).toBe('key')
    o = setPaused(o, true)
    expect(o.paused).toBe(true)
    // Pausing does not change what is left, only whether Boo keeps nudging.
    expect(nextStep(o)).toBe('key')
  })

  it('replays the guide without losing progress', () => {
    let o = completeStep(loadOnboarding(uid()), 'write')
    o = { ...o, dismissed: true, paused: true }
    const again = replayJourney(o)
    expect(again.dismissed).toBe(false)
    expect(again.paused).toBe(false)
    expect(again.replays).toBe(1)
    expect(again.done).toContain('write')
  })

  it('translates saves made before the journey was rewritten', () => {
    const key = uid()
    localStorage.setItem(
      `li-onboarding:${key}`,
      JSON.stringify({ done: ['walk', 'diary', 'pet', 'decorate', 'website', 'publish'], introSeen: true }),
    )
    const o = loadOnboarding(key)
    expect(o.done.sort()).toEqual(['boo', 'computer', 'enter', 'place', 'web', 'write'])
    expect(o.version).toBe(2)
  })

  it('keeps daily goals for today and clears them on a new day', () => {
    const key = uid()
    let o = completeGoal(loadOnboarding(key), 'write')
    expect(o.daily).toContain('write')
    o = completeGoal(o, 'write')
    expect(o.daily.filter((x) => x === 'write').length).toBe(1)
    saveOnboarding(key, { ...o, day: '2000-01-01' })
    const next = loadOnboarding(key)
    expect(next.day).toBe(localDay())
    expect(next.daily).toEqual([])
  })

  it('points at the step that is really next, and at a place in the room', () => {
    const key = uid()
    let o = loadOnboarding(key)
    // Nothing done yet: the first required step is the goal.
    expect(currentGoal(o)).toBe('arrive')
    o = completeStep(o, 'arrive')
    o = completeStep(o, 'key')
    o = completeStep(o, 'name')
    o = completeStep(o, 'house')
    expect(currentGoal(o)).toBe('enter')
    // Every step knows where it happens, so the guide can point at a real thing.
    for (const step of JOURNEY_STEPS) {
      const g = STEP_GOALS[step]
      expect(g.kind === 'hotspot' || g.kind === 'dom').toBe(true)
      if (g.kind === 'hotspot') expect(typeof g.id).toBe('string')
      else expect(g.selector.length).toBeGreaterThan(0)
    }
    expect(STEP_GOALS.boo).toEqual({ kind: 'hotspot', id: 'pet' })
    expect(STEP_GOALS.write).toEqual({ kind: 'hotspot', id: 'diary' })
    expect(STEP_GOALS.mail).toEqual({ kind: 'hotspot', id: 'mailbox' })
    // The optional camera step is only offered once the rest is settled.
    o = REQUIRED_STEPS.reduce((acc, s) => completeStep(acc, s), o)
    expect(currentGoal(o)).toBe('camera')
    o = completeStep(o, 'camera')
    expect(currentGoal(o)).toBeNull()
  })

  it('moving in again starts the arrival over but keeps the home safe', () => {
    const key = uid()
    let o = loadOnboarding(key)
    o = completeStep(o, 'enter')
    o = completeGoal(o, 'write')
    const again = restartJourney(o)
    expect(again.done).toEqual([])
    expect(again.introSeen).toBe(false)
    expect(again.daily).toContain('write')
  })

  it('ignores corrupt saved progress', () => {
    const key = uid()
    localStorage.setItem(`li-onboarding:${key}`, '{not json')
    const o = loadOnboarding(key)
    expect(o.done).toEqual([])
    expect(o.introSeen).toBe(false)
  })
})
