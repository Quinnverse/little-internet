import { describe, expect, it } from 'vitest'
import { chooseMove, PERSON_HEIGHT } from '../src/room3d/people.ts'

const base = { moving: false, fast: false, pose: 'stand' as const, reduceMotion: false }

describe('which animation a person plays', () => {
  it('stands still when nothing is happening', () => expect(chooseMove(base, 0, 1)).toBe('idle'))
  it('walks while moving, runs only when the speed is high', () => {
    expect(chooseMove({ ...base, moving: true }, 0, 1)).toBe('walk')
    expect(chooseMove({ ...base, moving: true, fast: true }, 0, 1)).toBe('run')
  })
  it('never runs for someone who asked for reduced motion', () => {
    expect(chooseMove({ ...base, moving: true, fast: true, reduceMotion: true }, 0, 1)).toBe('walk')
  })
  it('sitting plays the sit-down once, then holds the sit loop', () => {
    const sit = { ...base, pose: 'sit' as const }
    expect(chooseMove(sit, 0, 1.2)).toBe('sit-down')
    expect(chooseMove(sit, 1.19, 1.2)).toBe('sit-down')
    expect(chooseMove(sit, 1.2, 1.2)).toBe('sit')
    expect(chooseMove(sit, 60, 1.2)).toBe('sit')
  })
  it('getting up and walking off beats sitting', () => {
    expect(chooseMove({ ...base, pose: 'sit', moving: true }, 5, 1)).toBe('walk')
  })
  it('a wave is the cheer animation, and only when standing', () => {
    expect(chooseMove({ ...base, pose: 'wave' }, 0, 1)).toBe('cheer')
    expect(chooseMove({ ...base, pose: 'wave', moving: true }, 0, 1)).toBe('walk')
  })
  it('people are meant to stand about as tall as the doorframes allow', () => {
    expect(PERSON_HEIGHT).toBeGreaterThan(1)
    expect(PERSON_HEIGHT).toBeLessThan(2)
  })
})
