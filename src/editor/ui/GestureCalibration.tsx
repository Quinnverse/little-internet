import {
  CALIB_ORDER,
  average,
  coverage,
  good,
  precision,
  rate,
  type CalibKind,
  type Calibration,
} from '../../perception/calibrate.ts'
import { ta } from '../i18nAtelier.ts'
import { Icon } from './icons.tsx'

/**
 * Calibration: one row per gesture — how often it fired, how often it did not, how often you disowned a fire,
 * the best confidence seen, and the two rates that follow. It answers the only question the guide cannot: does
 * this work on *this* hand?
 *
 * Every count comes from a real recogniser event or from the owner pressing a button. Nothing is simulated, and
 * the numbers never leave the device.
 */
export function GestureCalibration(props: {
  cal: Calibration
  live: boolean
  hot: CalibKind | null
  onMiss: (k: CalibKind) => void
  onNoise: (k: CalibKind) => void
  onReset: () => void
  onStart: () => void
  onClose: () => void
}) {
  const cov = coverage(props.cal)
  const totalTries = cov.fired + cov.missed
  const real = Math.max(0, cov.fired - cov.noise)
  const overall = totalTries === 0 ? null : real / Math.max(1, real + cov.missed)

  return (
    <section class="gc" aria-label={ta('gc.title')}>
      <header class="gc-head">
        <strong>{ta('gc.title')}</strong>
        <span class="gc-count">{cov.tried}/{cov.total}</span>
        <span class="gg-grow" />
        {totalTries > 0 && (
          <button type="button" class="gc-link" onClick={props.onReset}>
            {ta('gc.reset')}
          </button>
        )}
        <button type="button" class="gs-icon" onClick={props.onClose} aria-label={ta('gc.close')} title={ta('gc.close')}>
          <Icon name="close" size={16} />
        </button>
      </header>

      {!props.live && (
        <p class="gc-off">
          {ta('gc.off')}{' '}
          <button type="button" class="btn btn-small" onClick={props.onStart}>
            <Icon name="eye" size={15} /> {ta('gc.start')}
          </button>
        </p>
      )}

      {props.live && <p class="gc-intro">{ta('gc.intro')}</p>}

      <ul class="gc-list">
        {CALIB_ORDER.map((k) => {
          const t = props.cal[k]
          const r = rate(t)
          const p = precision(t)
          const best = average(t)
          const detail = t.fired
            ? `${ta('gc.hits', { n: good(t) })}${t.noise ? ` · ${ta('gc.noiseN', { n: t.noise })}` : ''}`
            : t.missed
              ? ta('gc.missedCount', { n: t.missed })
              : ta('gc.never')
          return (
            <li class={`gc-row${props.hot === k ? ' is-hot' : ''}`} key={k}>
              <span class={`gc-dot${good(t) ? ' has' : ''}`} aria-hidden="true" />
              <span class="gc-name">
                <strong>{ta(`gg.step.${k}`)}</strong>
                <em>
                  {detail}
                  {t.fired && t.missed ? ` · ${ta('gc.missedCount', { n: t.missed })}` : ''}
                  {best === null ? '' : ` · ${ta('gc.bestShort', { pct: Math.round(Math.min(1, best) * 100) })}`}
                </em>
              </span>
              <span class="gc-score">
                <b title={ta('gc.rateHint')}>{r === null ? '—' : `${Math.round(r * 100)}%`}</b>
                <i title={ta('gc.precHint')}>{p === null || p >= 1 ? '' : ta('gc.prec', { pct: Math.round(p * 100) })}</i>
              </span>
              <span class="gc-acts">
                <button
                  type="button"
                  class="gc-miss"
                  disabled={!props.live || t.fired <= t.noise}
                  onClick={() => props.onNoise(k)}
                  aria-label={`${ta('gc.disown')}: ${ta(`gg.step.${k}`)}`}
                >
                  {ta('gc.disown')}
                </button>
                <button
                  type="button"
                  class="gc-miss"
                  disabled={!props.live}
                  onClick={() => props.onMiss(k)}
                  aria-label={`${ta('gc.miss')}: ${ta(`gg.step.${k}`)}`}
                >
                  {ta('gc.miss')}
                </button>
              </span>
            </li>
          )
        })}
      </ul>

      <p class="gc-sum">
        {totalTries === 0
          ? ta('gc.empty')
          : overall === null
            ? ta('gc.onlyMisses')
            : cov.noise > 0
              ? ta('gc.summaryNoise', { fired: cov.fired, noise: cov.noise, missed: cov.missed, pct: Math.round(overall * 100) })
              : ta('gc.summary', { fired: cov.fired, missed: cov.missed, pct: Math.round(overall * 100) })}
      </p>
    </section>
  )
}
