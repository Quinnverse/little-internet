import { useEffect, useRef } from 'preact/hooks'
import { currentStep, GUIDE_STEPS, guideDone, guideProgress, type GuideState, type GuideStep } from '../../perception/guide.ts'
import { ta } from '../i18nAtelier.ts'
import { Icon } from './icons.tsx'

/**
 * The first-run gesture guide, sitting directly under the camera card so the picture, the skeleton and the
 * list are one thing. Each line ticks when that gesture is really recognised — nothing ticks on a timer and
 * nothing is simulated. Sliders change how forgiving the tracker is, for this device only.
 */
export function GestureGuide(props: {
  g: GuideState
  live: boolean
  hands: number
  hold: { kind: string; p: number } | null
  tuning: { minScore: number; holdMs: number }
  onTuning: (t: Partial<{ minScore: number; holdMs: number }>) => void
  onSkip: (s: GuideStep) => void
  onStart: () => void
  onClose: () => void
  onReset: () => void
}) {
  const now = currentStep(props.g)
  const done = guideDone(props.g)
  const { done: n, total } = guideProgress(props.g)
  const list = useRef<HTMLOListElement>(null)

  // The list is short enough to scroll, so keep the line being invited in view without moving the page.
  useEffect(() => {
    const el = list.current
    if (!el || el.scrollHeight <= el.clientHeight + 4) return
    const row = el.querySelector('.is-now') as HTMLElement | null
    if (!row) return
    const want = row.offsetTop - el.offsetTop - (el.clientHeight - row.offsetHeight) / 2
    if (typeof el.scrollTo === 'function') el.scrollTo({ top: Math.max(0, want), behavior: 'smooth' })
  }, [now])

  return (
    <section class="gg" aria-label={ta('gg.title')}>
      <header class="gg-head">
        <strong>{ta('gg.title')}</strong>
        <span class="gg-count">{n}/{total}</span>
        <span class="gg-grow" />
        <button type="button" class="gs-icon" onClick={props.onClose} aria-label={ta('gg.close')} title={ta('gg.close')}>
          <Icon name="close" size={16} />
        </button>
      </header>

      {props.live && (
        <p class={`gg-sees${props.hands ? ' is-seeing' : ''}`}>
          <span class="gg-see-dot" aria-hidden="true" />
          {props.hands === 1 ? ta('gg.seesOne') : props.hands ? ta('gg.sees', { n: props.hands }) : ta('gg.noHand')}
        </p>
      )}

      {!props.live && (
        <p class="gg-off">
          {ta('gg.off')}{' '}
          <button type="button" class="btn btn-small" onClick={props.onStart}>
            <Icon name="eye" size={15} /> {ta('gg.start')}
          </button>
        </p>
      )}

      <ol class="gg-list" ref={list}>
        {GUIDE_STEPS.map((s) => {
          const isDone = props.g.done.includes(s)
          const isNow = s === now
          const isSkipped = props.g.skipped.includes(s)
          return (
            <li class={`gg-item${isDone ? ' is-done' : ''}${isNow ? ' is-now' : ''}${isSkipped ? ' is-skipped' : ''}`} key={s}>
              <span class="gg-tick" aria-hidden="true">
                {isDone ? <Icon name="check" size={14} /> : <span class="gg-n">{GUIDE_STEPS.indexOf(s) + 1}</span>}
              </span>
              <span class="gg-text">
                <strong>{ta(`gg.step.${s}`)}</strong>
                <em>{ta(`gg.hint.${s}`)}</em>
              </span>
              {isNow && !isDone && (
                <button type="button" class="gg-skip" onClick={() => props.onSkip(s)}>
                  {ta('gg.skip')}
                </button>
              )}
            </li>
          )
        })}
      </ol>

      {done ? (
        <p class="gg-done" role="status">
          <Icon name="check" size={15} /> {ta('gg.done')}{' '}
          <button type="button" class="gg-link" onClick={props.onReset}>
            {ta('gg.again')}
          </button>
        </p>
      ) : (
        <p class="gg-now" role="status">
          {now ? ta('gg.now', { what: ta(`gg.step.${now}`) }) : ta('gg.done')}
          {props.hold && props.hold.p < 1 && <span class="gg-meter" aria-hidden="true"><span style={{ width: `${Math.round(props.hold.p * 100)}%` }} /></span>}
        </p>
      )}


      <details class="gg-tune">
        <summary>{ta('gg.tuning')}</summary>
        <label class="gg-slider">
          <span>{ta('gg.sensitivity')}</span>
          <input
            type="range"
            min={40}
            max={80}
            step={2}
            value={Math.round(props.tuning.minScore * 100)}
            onInput={(e) => props.onTuning({ minScore: Number(e.currentTarget.value) / 100 })}
          />
          <code>{Math.round(props.tuning.minScore * 100)}</code>
        </label>
        <label class="gg-slider">
          <span>{ta('gg.hold')}</span>
          <input
            type="range"
            min={150}
            max={600}
            step={50}
            value={props.tuning.holdMs}
            onInput={(e) => props.onTuning({ holdMs: Number(e.currentTarget.value) })}
          />
          <code>{props.tuning.holdMs}ms</code>
        </label>
        <p class="muted small">{ta('gg.tuneHint')}</p>
      </details>
    </section>
  )
}
