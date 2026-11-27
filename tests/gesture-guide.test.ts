import { describe, expect, it } from 'vitest'
import { GUIDE_STEPS, currentStep, guideDone, guideProgress, mark, NEW_GUIDE, readGuide, resetGuide, skip, unskip } from '../src/perception/guide.ts'

describe('gesture guide', () => {
  it('starts by inviting a hand', () => {
    expect(currentStep(NEW_GUIDE)).toBe('raise')
    expect(guideProgress(NEW_GUIDE)).toEqual({ done: 0, total: 6 })
  })

  it('ticks the line a signal belongs to, then moves on', () => {
    const a = mark(NEW_GUIDE, 'hand')
    expect(a.ticked).toBe('raise')
    expect(currentStep(a.state)).toBe('wave')
    const b = mark(a.state, 'wave')
    expect(currentStep(b.state)).toBe('open_palm')
  })

  it('counts a gesture tried out of order, without skipping the lines before it', () => {
    const s = mark(NEW_GUIDE, 'thumbs_up').state
    expect(s.done).toEqual(['thumbs_up'])
    expect(currentStep(s)).toBe('raise')
    expect(guideProgress(s).done).toBe(1)
  })

  it('ignores signals that are not gestures, and double ticks change nothing', () => {
    expect(mark(NEW_GUIDE, 'pointer_move').ticked).toBeNull()
    const once = mark(NEW_GUIDE, 'heart').state
    const twice = mark(once, 'heart')
    expect(twice.ticked).toBeNull()
    expect(twice.state.done).toEqual(['heart'])
  })

  it('lets a line be passed on, and invites the next one instead', () => {
    const s = skip(NEW_GUIDE, 'raise')
    expect(currentStep(s)).toBe('wave')
    expect(guideProgress(s)).toEqual({ done: 0, total: 6 })
    // Passing on it does not forbid doing it later.
    expect(mark(s, 'hand').state.done).toEqual(['raise'])
  })

  it('is done only when every line has really been tried', () => {
    let s = NEW_GUIDE
    for (const step of GUIDE_STEPS) s = mark(s, step === 'raise' ? 'hand' : step === 'pinch' ? 'pinch_start' : step).state
    expect(guideDone(s)).toBe(true)
    expect(currentStep(s)).toBeNull()
    expect(guideProgress(s)).toEqual({ done: 6, total: 6 })
    // Skipping everything is not the same as doing everything.
    expect(guideDone({ done: [], skipped: [...GUIDE_STEPS] })).toBe(false)
  })

  it('can bring passed-on lines back', () => {
    expect(unskip({ done: [], skipped: ['raise', 'wave'] }).skipped).toEqual([])
  })

  it('goes again from the top, and does not churn when there is nothing to forget', () => {
    const used = { done: ['raise', 'wave'] as const, skipped: ['heart'] as const }
    const fresh = resetGuide({ done: [...used.done], skipped: [...used.skipped] })
    expect(fresh).toEqual(NEW_GUIDE)
    expect(currentStep(fresh)).toBe('raise')
    // Same object back when already empty, so the caller can skip a pointless write.
    expect(resetGuide(NEW_GUIDE)).toBe(NEW_GUIDE)
  })

  it('reads saved state without trusting it', () => {
    expect(readGuide(null)).toEqual(NEW_GUIDE)
    expect(readGuide({ done: ['wave', 'wave', 'nope'], skipped: 'x' })).toEqual({ done: ['wave'], skipped: [] })
    expect(readGuide({ done: ['pinch', 'raise'] }).done).toEqual(['pinch', 'raise'])
  })
})
