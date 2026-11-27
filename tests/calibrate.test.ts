import { describe, expect, it } from 'vitest'
import {
  CALIB_KINDS,
  NEW_CALIBRATION,
  average,
  coverage,
  kindOfEvent,
  rate,
  readCalibration,
  record,
  recordMiss,
} from '../src/perception/calibrate.ts'

describe('gesture calibration', () => {
  it('starts empty and covers the four gestures plus the pen', () => {
    expect(CALIB_KINDS).toEqual(['wave', 'heart', 'open_palm', 'thumbs_up', 'pinch'])
    expect(coverage(NEW_CALIBRATION)).toEqual({ tried: 0, total: 5, fired: 0, missed: 0 })
    expect(rate(NEW_CALIBRATION.wave)).toBeNull()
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
    expect(c.wave).toEqual({ fired: 3, missed: 0, best: 0.9, sum: 2.2 })
    expect(average(c.wave)).toBeCloseTo(0.733, 3)
    expect(rate(c.wave)).toBe(1)
  })

  it('counts a try that did nothing against the rate, without inventing a detection', () => {
    let c = record(NEW_CALIBRATION, 'heart', 0.8)
    c = recordMiss(c, 'heart')
    c = recordMiss(c, 'heart')
    expect(c.heart.fired).toBe(1)
    expect(c.heart.missed).toBe(2)
    expect(rate(c.heart)).toBeCloseTo(1 / 3, 5)
    // A miss must not touch the confidence of what did fire.
    expect(average(c.heart)).toBe(0.8)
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
    expect(coverage(c)).toEqual({ tried: 2, total: 5, fired: 2, missed: 1 })
  })

  it('reads saved counts without trusting them', () => {
    expect(readCalibration(null)).toEqual(NEW_CALIBRATION)
    expect(readCalibration({ wave: { fired: 2.7, best: 3, sum: 'x' } }).wave).toEqual({ fired: 2, missed: 0, best: 1, sum: 0 })
    expect(readCalibration({ heart: 'nope' }).heart).toEqual(NEW_CALIBRATION.heart)
    expect(readCalibration({ wave: { fired: -5 } }).wave.fired).toBe(0)
  })
})
