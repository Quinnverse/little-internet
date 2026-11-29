import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { chooseMove, isOnce, PERSON_HEIGHT, POSE_CLIPS, POSES, type Pose } from '../src/room3d/people.ts'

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

describe('the pose table', () => {
  /** The animation names are stored in the glb's JSON chunk; read them from the file the game actually ships. */
  function clipNames(): string[] {
    const buf = readFileSync(new URL('../public/people/animations.glb', import.meta.url))
    const len = buf.readUInt32LE(12)
    const json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8')) as { animations: { name: string }[] }
    return json.animations.map((a) => a.name)
  }

  it('only names clips that are in the shipped animation file', () => {
    const have = new Set(clipNames())
    for (const c of POSE_CLIPS) expect(have.has(c), c).toBe(true)
    expect(have.has('walk') && have.has('run') && have.has('idle')).toBe(true)
  })

  it('lying plays lie-down, then holds lie, and getting up from it is lie-up', () => {
    const lie = { ...base, pose: 'lie' as Pose }
    expect(chooseMove(lie, 0, 3)).toBe('lie-down')
    expect(chooseMove(lie, 2.9, 3)).toBe('lie-down')
    expect(chooseMove(lie, 3, 3)).toBe('lie')
    expect(chooseMove({ ...base, pose: 'lieup' }, 0, 0)).toBe('lie-up')
  })

  it('one-shot actions play their own clip and need no way in', () => {
    expect(chooseMove({ ...base, pose: 'pickup' }, 0, 0)).toBe('pickup')
    expect(chooseMove({ ...base, pose: 'use' }, 0, 0)).toBe('use')
    expect(chooseMove({ ...base, pose: 'interact' }, 0, 0)).toBe('interact')
  })

  it('walking beats every pose', () => {
    for (const pose of Object.keys(POSES) as Pose[]) expect(chooseMove({ ...base, pose, moving: true }, 9, 1), pose).toBe('walk')
  })

  it('ways in and one-shot actions play once; holds loop', () => {
    for (const m of ['sit-down', 'lie-down', 'floor-down', 'sit-up', 'lie-up', 'floor-up', 'cheer', 'pickup', 'use', 'interact'] as const) expect(isOnce(m), m).toBe(true)
    for (const m of ['sit', 'lie', 'floor', 'idle', 'walk'] as const) expect(isOnce(m), m).toBe(false)
  })

  it('every pose that goes out (getting up) is a one-shot', () => {
    for (const [name, d] of Object.entries(POSES)) if (d.out) expect(d.once, name).toBe(true)
  })
})
