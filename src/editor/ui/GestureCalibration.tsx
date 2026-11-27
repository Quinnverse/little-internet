import { CALIB_ORDER, average, coverage, rate, type CalibKind, type Calibration } from '../../perception/calibrate.ts'
import { ta } from '../i18nAtelier.ts'
import { Icon } from './icons.tsx'

/**
 * Calibration: one row per gesture, three numbers each — how often it fired, how often it did not, and the best
 * confidence seen. It answers the only question the guide cannot: does this work on *this* hand?
 *
 * Every count comes from a real recogniser event or from the owner pressing "didn't work". Nothing is simulated,
 * and the numbers never leave the device.
 */
export function GestureCalibration(props: {
  cal: Calibration
  live: boolean
  hot: CalibKind | null
  onMiss: (k: CalibKind) => void
  onReset: () => void
  onStart: () => void
  onClose: () => void
}) {
  const cov = coverage(props.cal)
  const totalTries = cov.fired + cov.missed
  const overall = totalTries === 0 ? null : cov.fired / totalTries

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
          const best = average(t)
          return (
            <li class={`gc-row${props.hot === k ? ' is-hot' : ''}`} key={k}>
              <span class={`gc-dot${t.fired ? ' has' : ''}`} aria-hidden="true" />
              <span class="gc-name">
                <strong>{ta(`gg.step.${k}`)}</strong>
                <em>
                  {t.fired ? ta('gc.hits', { n: t.fired }) : t.missed ? ta('gc.missedCount', { n: t.missed }) : ta('gc.never')}
                  {t.fired && t.missed ? ` · ${ta('gc.missedCount', { n: t.missed })}` : ''}
                </em>
              </span>
              <span class="gc-rate" title={ta('gc.rateHint')}>
                {r === null ? '—' : `${Math.round(r * 100)}%`}
              </span>
              <span class="gc-best" title={ta('gc.bestHint')}>
                {best === null ? '' : `best ${Math.round(Math.min(1, best) * 100)}%`}
              </span>
              <button
                type="button"
                class="gc-miss"
                disabled={!props.live}
                onClick={() => props.onMiss(k)}
                aria-label={`${ta('gc.miss')}: ${ta(`gg.step.${k}`)}`}
              >
                {ta('gc.miss')}
              </button>
            </li>
          )
        })}
      </ul>

      <p class="gc-sum">
        {totalTries === 0
          ? ta('gc.empty')
          : overall === null
            ? ta('gc.onlyMisses')
            : ta('gc.summary', { fired: cov.fired, missed: cov.missed, pct: Math.round(overall * 100) })}
      </p>
    </section>
  )
}
