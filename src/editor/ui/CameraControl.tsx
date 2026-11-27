import { useEffect, useRef, useState } from 'preact/hooks'
import { cameraSupported, CameraSession, type CamHint, type CamState } from '../../perception/camera.ts'
import { ContextRouter, type Action, type Mode } from '../../perception/router.ts'
import type { Hand, PerceptionEvent } from '../../perception/types.ts'
import { ta } from '../i18nAtelier.ts'
import { newClientId } from '../people.ts'
import { CameraStage } from './CameraStage.tsx'
import { GestureCalibration } from './GestureCalibration.tsx'
import { GestureGuide } from './GestureGuide.tsx'
import { Icon } from './icons.tsx'
import { GUIDE_SIGNAL, NEW_GUIDE, mark, readGuide, resetGuide, skip, type GuideState, type GuideStep } from '../../perception/guide.ts'
import { NEW_CALIBRATION, kindOfEvent, readCalibration, record, recordMiss, recordNoise, type CalibKind, type Calibration } from '../../perception/calibrate.ts'

/** Owner-tuned forgiveness, remembered on this device only. */
type Tuning = { minScore: number; holdMs: number }
const TUNING_KEY = 'li-gesture-tuning'
const GUIDE_KEY = 'li-gesture-guide'
const CALIB_KEY = 'li-gesture-calib'
const TUNING_DEFAULTS: Tuning = { minScore: 0.6, holdMs: 300 }

function loadTuning(): Tuning {
  try {
    const raw = JSON.parse(localStorage.getItem(TUNING_KEY) ?? 'null') as Partial<Tuning> | null
    const minScore = Math.min(0.8, Math.max(0.4, Number(raw?.minScore ?? TUNING_DEFAULTS.minScore)))
    const holdMs = Math.min(600, Math.max(150, Number(raw?.holdMs ?? TUNING_DEFAULTS.holdMs)))
    return { minScore, holdMs }
  } catch {
    return TUNING_DEFAULTS
  }
}

function loadGuide(): GuideState {
  try {
    return readGuide(JSON.parse(localStorage.getItem(GUIDE_KEY) ?? 'null'))
  } catch {
    return NEW_GUIDE
  }
}

function loadCalibration(): Calibration {
  try {
    return readCalibration(JSON.parse(localStorage.getItem(CALIB_KEY) ?? 'null'))
  } catch {
    return NEW_CALIBRATION
  }
}

/** MediaPipe's 21-point hand, as bones. Drawing them makes "it sees me" obvious at a glance. */
const BONES: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]

/**
 * The only door to the camera. Off until pressed. While on it shows a centred live card (mirrored picture, what is
 * detected, a hold ring before a pose counts) and a Stop button that really stops the tracks.
 * Video never leaves the page: only small gesture events go out, and the router decides what they may do.
 */
export function CameraControl(props: { mode: Mode; onAction: (a: Action) => void; hint: string; immersive?: boolean; softwareRenderer?: boolean; onFace?: (cue: import('../../perception/face.ts').FaceCue) => void }) {
  const [state, setState] = useState<CamState>('off')
  const [msg, setMsg] = useState('')
  const [hint, setHint] = useState<CamHint>('ok')
  const [hands, setHands] = useState(true)
  const [face, setFace] = useState(false)
  const [seen, setSeen] = useState('')
  const [pen, setPen] = useState(false)
  const [folded, setFolded] = useState(false)
  const [slow, setSlow] = useState(false)
  const [sighting, setSighting] = useState({ hands: 0, score: 0 })
  const [hold, setHold] = useState<{ kind: string; p: number } | null>(null)
  const [tuning, setTuning] = useState<Tuning>(loadTuning)
  const [guide, setGuide] = useState<GuideState>(loadGuide)
  const [cal, setCal] = useState<Calibration>(loadCalibration)
  const [hot, setHot] = useState<CalibKind | null>(null)
  // The fire you can still take back. It only ever points at the most recent one, and it expires on its own.
  const [fire, setFire] = useState<{ kind: CalibKind; conf: number; seq: number } | null>(null)
  // Which panel is showing under the picture. First time only it opens itself, and never before the camera runs.
  const [panel, setPanel] = useState<'guide' | 'calib' | null>(null)
  const autoShown = useRef(false)
  const saveGuide = (g: GuideState) => {
    setGuide(g)
    try {
      localStorage.setItem(GUIDE_KEY, JSON.stringify(g))
    } catch {
      /* a full disk must not break the camera */
    }
  }
  const saveCal = (c: Calibration) => {
    setCal(c)
    try {
      localStorage.setItem(CALIB_KEY, JSON.stringify(c))
    } catch {
      /* ignore */
    }
  }
  const tune = (patch: Partial<Tuning>) => {
    const next = { ...tuning, ...patch }
    setTuning(next)
    session.current?.setTuning(patch)
    try {
      localStorage.setItem(TUNING_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }
  const video = useRef<HTMLVideoElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const session = useRef<CameraSession | null>(null)
  const router = useRef(new ContextRouter())
  const seenAt = useRef(0)
  const onAction = useRef(props.onAction)
  onAction.current = props.onAction

  const emit = (actions: Action[]) => {
    for (const a of actions) {
      if (a.kind === 'draw') setPen(a.op !== 'end')
      onAction.current(a)
    }
  }
  useEffect(() => emit(router.current.setMode(props.mode)), [props.mode])

  useEffect(() => {
    const stop = () => session.current?.stop()
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      session.current?.stop()
      session.current = null
    }
  }, [])

  useEffect(() => {
    if (state !== 'on' || autoShown.current) return
    autoShown.current = true
    if (!loadGuide().done.length) setPanel('guide')
  }, [state])

  // The row that just fired glows for a moment, then goes quiet again.
  useEffect(() => {
    if (!hot) return
    const id = window.setTimeout(() => setHot(null), 1200)
    return () => window.clearTimeout(id)
  }, [hot])

  // "Not me" is only offered for a few seconds: after that the fire is history and guessing would be dishonest.
  useEffect(() => {
    if (!fire) return
    const id = window.setTimeout(() => setFire(null), 5000)
    return () => window.clearTimeout(id)
  }, [fire])

  // Loading that silently drags on looks broken. Say so after a few seconds.
  useEffect(() => {
    if (state !== 'loading') return setSlow(false)
    const id = window.setTimeout(() => setSlow(true), 9000)
    return () => window.clearTimeout(id)
  }, [state])

  // A small, honest read-out: what the tracker sees, and how close a held pose is to counting.
  useEffect(() => {
    if (state !== 'on') return
    const id = window.setInterval(() => {
      const s = session.current
      if (!s) return
      setSighting(s.sighting)
      setHold(s.holdInfo)
      if (seenAt.current && Date.now() - seenAt.current > 2600) setSeen('')
    }, 160)
    return () => window.clearInterval(id)
  }, [state])

  const paint = (list: readonly Hand[]) => {
    const c = overlay.current
    const g = c?.getContext('2d')
    if (!c || !g) return
    g.clearRect(0, 0, c.width, c.height)
    for (const h of list) {
      // Points arrive in image space; the picture is mirrored, so x flips here too.
      const px = (i: number) => (1 - (h.points[i]?.x ?? 0)) * c.width
      const py = (i: number) => (h.points[i]?.y ?? 0) * c.height
      g.strokeStyle = 'rgba(255, 211, 110, .85)'
      g.lineWidth = 1.6
      g.beginPath()
      for (const [a, b] of BONES) {
        g.moveTo(px(a), py(a))
        g.lineTo(px(b), py(b))
      }
      g.stroke()
      g.fillStyle = '#fff3cf'
      for (let i = 0; i < h.points.length; i++) g.fillRect(px(i) - 1.4, py(i) - 1.4, 2.8, 2.8)
    }
  }

  const start = async () => {
    if (!video.current) return
    if (session.current?.isLive) return
    setMsg('')
    setFolded(false)
    const s = new CameraSession(
      video.current,
      {
        onEvent: (e: PerceptionEvent) => {
          const kind = kindOfEvent(e.eventType)
          if (kind) {
            setHot(kind)
            setFire({ kind, conf: e.confidence, seq: Date.now() })
            setCal((c) => {
              const next = record(c, kind, e.confidence)
              try {
                localStorage.setItem(CALIB_KEY, JSON.stringify(next))
              } catch {
                /* ignore */
              }
              return next
            })
          }
          setGuide((g) => {
            const { state: next, ticked } = mark(g, e.eventType)
            if (!ticked) return g
            try {
              localStorage.setItem(GUIDE_KEY, JSON.stringify(next))
            } catch {
              /* ignore */
            }
            return next
          })
          if (['wave', 'heart', 'open_palm', 'thumbs_up'].includes(e.eventType)) {
            setSeen(ta(`cam.g.${e.eventType}`))
            seenAt.current = Date.now()
          }
          emit(router.current.route(e))
        },
        onState: (st, message) => {
          setState(st)
          if (message) setMsg(message)
          if (st === 'off' || st === 'error') {
            setPen(false)
            setHold(null)
            paint([])
            emit(router.current.setMode(router.current.mode))
          }
        },
        onHint: setHint,
        hands,
        preferCPU: !!props.softwareRenderer,
        ...(face && props.onFace ? { onFace: props.onFace } : {}),
        onFrame: (list) => {
          paint(list)
          // "Raise a hand" is not a gesture: seeing a hand at all is the whole point of that line.
          if (list.length) {
            setGuide((g) => {
              const { state: next, ticked } = mark(g, GUIDE_SIGNAL.raise)
              if (!ticked) return g
              try {
                localStorage.setItem(GUIDE_KEY, JSON.stringify(next))
              } catch {
                /* ignore */
              }
              return next
            })
          }
        },
        tuning,
      },
      newClientId(),
    )
    session.current = s
    await s.start()
  }
  const stop = () => {
    session.current?.stop()
    session.current = null
    setFolded(false)
  }
  const live = state === 'on' || state === 'loading' || state === 'asking'
  // One panel, two homes: inside the live card it sits right under the picture; before the camera is on there is
  // no card, so it stands on its own in the panel. Exactly one of the two is ever mounted. The tab strip travels
  // with it, because switching between teaching and measuring should not need the camera.
  const panelNode =
    panel === null ? null : (
      <div class="gs-panel">
        <div class="gs-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={panel === 'guide'}
            class={`gs-tab${panel === 'guide' ? ' is-on' : ''}`}
            onClick={() => setPanel('guide')}
          >
            {ta('gg.title')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panel === 'calib'}
            class={`gs-tab${panel === 'calib' ? ' is-on' : ''}`}
            onClick={() => setPanel('calib')}
          >
            {ta('gc.title')}
          </button>
        </div>
        {panel === 'guide' ? (
          <GestureGuide
            g={guide}
            live={live}
            hands={sighting.hands}
            hold={hold}
            tuning={tuning}
            onTuning={tune}
            onSkip={(s: GuideStep) => saveGuide(skip(guide, s))}
            onStart={() => void start()}
            onClose={() => setPanel(null)}
            onReset={() => saveGuide(resetGuide(guide))}
          />
        ) : (
          <GestureCalibration
            cal={cal}
            live={live}
            hot={hot}
            onMiss={(k: CalibKind) => saveCal(recordMiss(cal, k))}
            onNoise={(k: CalibKind) => saveCal(recordNoise(cal, k))}
            onReset={() => saveCal(NEW_CALIBRATION)}
            onStart={() => void start()}
            onClose={() => setPanel(null)}
          />
        )}
      </div>
    )

  if (!cameraSupported()) return <p class="muted small">{ta('cam.unsupported')}</p>
  return (
    <div class="camera-control">
      {!live && (
        <div class="choice-row">
          <button type="button" class="btn btn-small" disabled={!hands && !face} onClick={() => void start()}>
            <Icon name="eye" size={16} /> {ta('cam.use')}
          </button>
          {hands && (
            <button type="button" class="btn btn-small" onClick={() => setPanel('guide')}>
              <Icon name="compass" size={15} /> {ta('gg.title')}
            </button>
          )}
        </div>
      )}
      {!live && !msg && <p class="muted small">{ta('cam.privacy')}</p>}
      {!live && msg && <p class="error small" role="alert">{msg}</p>}
      {!live && props.immersive && (
        <details class="cam-options">
          <summary>{ta('cam.options')}</summary>
          <label>
            <input type="checkbox" checked={hands} onChange={(e) => setHands(e.currentTarget.checked)} /> {ta('cam.toggleHands')}
          </label>
          <label>
            <input type="checkbox" checked={face} onChange={(e) => setFace(e.currentTarget.checked)} /> {ta('cam.toggleFace')}
          </label>
        </details>
      )}
      {live && !folded && <p class="muted small">{props.hint}</p>}
      <CameraStage
        state={state}
        msg={msg}
        hint={hint}
        hold={hold}
        sighting={sighting}
        seen={seen}
        pen={pen}
        mode={props.mode}
        videoRef={video}
        overlayRef={overlay}
        folded={folded}
        slow={slow}
        panelOpen={!!panel}
        fire={fire}
        onDisown={() => {
          if (fire) saveCal(recordNoise(cal, fire.kind))
          setFire(null)
        }}
        onGuide={() => setPanel((p) => (p ? null : 'guide'))}
        onFold={() => setFolded((v) => !v)}
        onStop={stop}
        onRetry={() => void start()}
      >
        {panelNode}
      </CameraStage>
      {!live && panelNode}
    </div>
  )
}
