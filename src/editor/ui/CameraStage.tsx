import type { CamHint, CamState } from '../../perception/camera.ts'
import type { Mode } from '../../perception/router.ts'
import { ta } from '../i18nAtelier.ts'
import { Icon } from './icons.tsx'
import type { ComponentChildren } from 'preact'

/**
 * The camera, made visible. A centred card with the live (mirrored) picture, what the tracker is doing right now,
 * and a hold ring before a pose counts. Hiding the picture keeps the camera running — only Stop stops it, and Stop
 * is always one tap away. Nothing is recorded: the video element is a local preview, frames are read and dropped.
 *
 * The <video> never moves in the DOM (it is positioned by CSS per state), because a re-created element would lose
 * the MediaStream and leave the camera light on.
 */
export function CameraStage(props: {
  state: CamState
  msg: string
  hint: CamHint
  hold: { kind: string; p: number } | null
  sighting: { hands: number; score: number }
  seen: string
  pen: boolean
  mode: Mode
  videoRef: { current: HTMLVideoElement | null }
  overlayRef: { current: HTMLCanvasElement | null }
  folded: boolean
  slow: boolean
  panelOpen?: boolean
  fire?: { kind: string; conf: number } | null
  onDisown?: () => void
  onGuide?: () => void
  children?: ComponentChildren
  onFold: () => void
  onStop: () => void
  onRetry: () => void
}) {
  const live = props.state === 'on'
  const status =
    props.state === 'asking'
      ? ta('cam.asking')
      : props.state === 'loading'
        ? ta('cam.loading')
        : props.state === 'error'
          ? props.msg
          : props.hint === 'dark'
            ? ta('cam.dark')
            : props.hint === 'no-hand'
              ? ta('cam.nohand')
              : props.sighting.hands === 1
                ? ta('cam.handsOne')
                : props.sighting.hands > 1
                  ? ta('cam.hands', { n: props.sighting.hands })
                  : ta('cam.ready')

  return (
    <section class={`gesture-stage${props.folded ? ' is-folded' : ''}`} data-state={props.state} aria-live="polite">
      <header class="gs-head">
        <span class={`gs-dot${live ? ' on' : ''}`} aria-hidden="true" />
        <strong>{live ? ta('cam.on') : props.state === 'error' ? ta('cam.failed') : ta('cam.stageTitle')}</strong>
        <span class="gs-grow" />
        {live && !props.folded && props.onGuide && (
          <button
            type="button"
            class={`gs-icon${props.panelOpen ? ' is-on' : ''}`}
            onClick={props.onGuide}
            aria-pressed={!!props.panelOpen}
            aria-label={ta('gg.title')}
            title={ta('gg.title')}
          >
            <Icon name="compass" size={16} />
          </button>
        )}
        <button type="button" class="gs-icon" onClick={props.onFold} aria-label={props.folded ? ta('cam.show') : ta('cam.hide')} title={props.folded ? ta('cam.show') : ta('cam.hide')}>
          <Icon name={props.folded ? 'eye' : 'minus'} size={16} />
        </button>
        <button type="button" class="gs-stop" onClick={props.onStop}>
          <Icon name="stop" size={14} /> {ta('cam.stop')}
        </button>
      </header>

      <div class="gs-frame">
        <video ref={props.videoRef} muted playsInline aria-label={ta('cam.preview')} />
        <canvas ref={props.overlayRef} width={192} height={144} aria-hidden="true" />
        <span class="gs-mirror-tag" aria-hidden="true">↔</span>
        {(props.state === 'asking' || props.state === 'loading') && (
          <div class="gs-veil">
            <span class="gs-spin" aria-hidden="true" />
            <p>{status}</p>
            {props.slow && <p class="muted small">{ta('cam.slow')}</p>}
          </div>
        )}
        {props.state === 'error' && (
          <div class="gs-veil is-error">
            <p role="alert">{props.msg}</p>
            <button type="button" class="btn btn-small" onClick={props.onRetry}>
              {ta('cam.retry')}
            </button>
          </div>
        )}
      </div>

      {live && !props.folded && (
        <>
          <p class="gs-status">
            <span>✋ {status}</span>
            <span class="muted">{ta('cam.confidence', { n: Math.round(props.sighting.score * 100) })}</span>
          </p>
          <div class="gs-meter" aria-hidden="true">
            <span style={{ width: `${Math.round((props.hold?.p ?? 0) * 100)}%` }} />
          </div>
          <p class="gs-now">
            {props.fire
              ? ta('cam.fireNow')
              : props.hold && props.hold.p < 1
                ? ta('cam.holding', { what: ta(`cam.g.${props.hold.kind}`) })
                : props.seen
                  ? ta('cam.seen', { what: props.seen })
                  : props.mode === 'draw'
                    ? props.pen
                      ? ta('cam.penDown')
                      : ta('cam.penUp')
                    : ta('cam.waiting')}
          </p>
          {props.fire && props.onDisown && (
            <p class="gs-fire">
              <span class="gs-fire-what">
                {ta(`cam.g.${props.fire.kind}`)} · {Math.round(props.fire.conf * 100)}%
              </span>
              <button type="button" class="gs-fire-no" onClick={props.onDisown}>
                {ta('gc.disown')}
              </button>
            </p>
          )}
          {props.hint === 'no-hand' && <p class="gs-coach">{ta('cam.coach')}</p>}
          {props.children}
          <p class="gs-privacy">{ta('cam.privacyShort')}</p>
        </>
      )}
      {props.folded && <p class="gs-status">{live ? ta('cam.folded') : status}</p>}
    </section>
  )
}
