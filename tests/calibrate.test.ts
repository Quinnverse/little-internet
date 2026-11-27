import { describe, expect, it } from 'vitest'
import {
  CALIB_KINDS,
  CALIB_ORDER,
  NEW_CALIBRATION,
  average,
  coverage,
  good,
  kindOfEvent,
  precision,
  rate,
  readCalibration,
  record,
  recordMiss,
  recordNoise,
} from '../src/perception/calibrate.ts'

describe('gesture calibration', () => {
  it('starts empty and covers the four gestures plus the pen', () => {
    expect(CALIB_KINDS).toEqual(['wave', 'heart', 'open_palm', 'thumbs_up', 'pinch'])
    expect([...CALIB_ORDER].sort()).toEqual([...CALIB_KINDS].sort())
    expect(coverage(NEW_CALIBRATION)).toEqual({ tried: 0, total: 5, fired: 0, missed: 0, noise: 0 })
    expect(rate(NEW_CALIBRATION.wave)).toBeNull()
    expect(precision(NEW_CALIBRATION.wave)).toBeNull()
    expect(average(NEW_CALIBRATION.wave)).toBeNull()
  })

  it('files an event under the right row, and ignores everything that is not a gesture', () => {
    expect(kindOfEvent('pinch_start')).toBe('pinch')
    expect(kindOfEvent('heart')).toBe('heart')
    expect(kindOfEvent('pointer_move')).toBeNull()
    expect(kindOfEvent('pinch_end')).toBeNull()
    expect(kindOfEvent('hand_found')).toBeNull()
  })

  it('counts a real detection and remembers the best confidence', () => {
    let c = NEW_CALIBRATION
    c = record(c, 'wave', 0.6)
    c = record(c, 'wave', 0.9)
    c = record(c, 'wave', 0.7)
    expect(c.wave).toEqual({ fired: 3, missed: 0, noise: 0, best: 0.9, sum: 2.2 })
    expect(average(c.wave)).toBeCloseTo(0.733, 3)
    expect(rate(c.wave)).toBe(1)
    expect(precision(c.wave)).toBe(1)
  })

  it('counts a try that did nothing against the rates, without inventing a detection', () => {
    let c = record(NEW_CALIBRATION, 'heart', 0.8)
    c = recordMiss(c, 'heart')
    c = recordMiss(c, 'heart')
    expect(c.heart.fired).toBe(1)
    expect(c.heart.missed).toBe(2)
    expect(rate(c.heart)).toBeCloseTo(1 / 3, 5)
    // Nothing was disowned, so every fire was real.
    expect(precision(c.heart)).toBe(1)
    // A miss must not touch the confidence of what did fire.
    expect(average(c.heart)).toBe(0.8)
  })

  it('takes a disowned fire back from both rates, and never below zero', () => {
    let c = NEW_CALIBRATION
    for (let i = 0; i < 4; i++) c = record(c, 'open_palm', 0.9)
    c = recordMiss(c, 'open_palm')
    expect(rate(c.open_palm)).toBeCloseTo(4 / 5, 5)
    c = recordNoise(c, 'open_palm')
    c = recordNoise(c, 'open_palm')
    expect(c.open_palm.noise).toBe(2)
    expect(good(c.open_palm)).toBe(2)
    // Two of four fires were junk: half of what fired was real…
    expect(precision(c.open_palm)).toBeCloseTo(0.5, 5)
    // …and two real plus one miss means two thirds of the tries worked.
    expect(rate(c.open_palm)).toBeCloseTo(2 / 3, 5)
    // Disowning more than fired does nothing: the count stops at the fires, never past them.
    for (let i = 0; i < 6; i++) c = recordNoise(c, 'open_palm')
    expect(c.open_palm.fired).toBe(4)
    expect(c.open_palm.noise).toBe(4)
    expect(good(c.open_palm)).toBe(0)
    expect(precision(c.open_palm)).toBe(0)
    // Every fire disowned, one miss recorded: no successful try is left, so recall is a real zero, not null.
    expect(rate(c.open_palm)).toBe(0)
  })

  it('does not let a broken tracker poison the numbers', () => {
    let c = record(NEW_CALIBRATION, 'thumbs_up', Number.NaN)
    c = record(c, 'thumbs_up', 9)
    c = record(c, 'thumbs_up', -3)
    expect(c.thumbs_up.best).toBe(1)
    expect(c.thumbs_up.sum).toBe(1)
  })

  it('counts coverage once per gesture that was tried, however many tries', () => {
    let c = record(NEW_CALIBRATION, 'wave', 0.8)
    c = record(c, 'wave', 0.8)
    c = recordMiss(c, 'heart')
    c = recordNoise(c, 'wave')
    expect(coverage(c)).toEqual({ tried: 2, total: 5, fired: 2, missed: 1, noise: 1 })
  })

  it('reads saved counts without trusting them', () => {
    expect(readCalibration(null)).toEqual(NEW_CALIBRATION)
    expect(readCalibration({ wave: { fired: 2.7, best: 3, sum: 'x' } }).wave).toEqual({
      fired: 2,
      missed: 0,
      noise: 0,
      best: 1,
      sum: 0,
    })
    expect(readCalibration({ heart: 'nope' }).heart).toEqual(NEW_CALIBRATION.heart)
    expect(readCalibration({ wave: { fired: -5 } }).wave.fired).toBe(0)
    // Noise can never exceed what fired, even if the saved file says so.
    expect(readCalibration({ wave: { fired: 2, noise: 9 } }).wave.noise).toBe(2)
  })
})
