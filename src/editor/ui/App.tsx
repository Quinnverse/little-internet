import { useCallback, useEffect, useRef, useState } from 'preact/hooks'
import { saveBytes } from '../download.ts'
import { setLang, t, useLang } from '../i18n.ts'
import { ta } from '../i18nAtelier.ts'
import { useProjectStore } from '../store.ts'
import type { Ctx } from './common.tsx'
import { Arrival } from './Arrival.tsx'
import type { PlaceId } from '../../world/places.ts'
import { Guide } from './Guide.tsx'
import { guide } from '../guide.ts'
import { Home } from './Home.tsx'
import { Setup } from './Setup.tsx'

type Toast = { msg: string; kind: 'ok' | 'error'; n: number }

export function App() {
  useLang()
  const store = useProjectStore()
  const [toast, setToast] = useState<Toast | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  // First run opens on the doorstep. The old form (restore, import, demo homes, house and pet) stays one tap away.
  const [advanced, setAdvanced] = useState(false)
  // After the door closes behind you, the room fades up from black instead of snapping in.
  const [curtain, setCurtain] = useState(false)
  // Where you are in the world. Home is the room; everything else is outside it. The outdoor views are loaded the first
  // time you step out, so the home screen never pays for them.
  const [at, setAt] = useState<{ place: PlaceId; arrive?: { x: number; z: number; h: number } }>({ place: 'home' })
  const [mapOpen, setMapOpenRaw] = useState(false)
  const setMapOpen = (v: boolean) => {
    if (v) guide.complete('map')
    setMapOpenRaw(v)
  }
  const [veil, setVeil] = useState(false)
  const [outdoor, setOutdoor] = useState<{ PlaceScreen: typeof import('./PlaceScreen.tsx').PlaceScreen; SkyHill: typeof import('./SkyHill.tsx').SkyHill; WorldMap: typeof import('./WorldMap.tsx').WorldMap } | null>(null)
  const loadOutdoor = () =>
    outdoor
      ? Promise.resolve(outdoor)
      : Promise.all([import('./PlaceScreen.tsx'), import('./SkyHill.tsx'), import('./WorldMap.tsx')]).then(([a, b, c]) => {
          const m = { PlaceScreen: a.PlaceScreen, SkyHill: b.SkyHill, WorldMap: c.WorldMap }
          setOutdoor(m)
          return m
        })
  const go = (to: PlaceId, arrive?: { x: number; z: number; h: number }) => {
    const quick = matchMedia('(prefers-reduced-motion: reduce)').matches
    setVeil(true)
    if (to === 'yard') guide.complete('outside')
    const ready = to === 'home' ? Promise.resolve() : loadOutdoor().then(() => undefined)
    void Promise.all([ready, new Promise((r) => window.setTimeout(r, quick ? 0 : 380))]).then(() => {
      setAt(arrive ? { place: to, arrive } : { place: to })
      setMapOpen(false)
      window.setTimeout(() => setVeil(false), quick ? 0 : 120)
    })
  }

  // The task card can ask to change place (its door job). One listener, so the card never grows its own router.
  useEffect(() => {
    const onGo = (e: Event) => {
      const place = (e as CustomEvent<{ place?: 'yard' | 'home' | 'map' }>).detail?.place
      if (!place) return
      if (place === 'map') {
        void loadOutdoor().then(() => setMapOpen(true))
        return
      }
      go(place)
    }
    window.addEventListener('li-guide-go', onGo)
    return () => window.removeEventListener('li-guide-go', onGo)
  }, [])

  const showToast = useCallback((msg: string, kind: 'ok' | 'error' = 'ok') => {
    window.clearTimeout(toastTimer.current)
    setToast((cur) => ({ msg, kind, n: (cur?.n ?? 0) + 1 }))
    toastTimer.current = window.setTimeout(() => setToast(null), kind === 'error' ? 6000 : 3000)
  }, [])

  const { state } = store
  const savedLang = state.status === 'ready' ? state.project.site.lang : undefined
  // A loaded home remembers its language; the owner's choice is stored with it.
  useEffect(() => {
    if (savedLang) setLang(savedLang)
  }, [savedLang])

  if (state.status === 'loading') return <div class="splash" aria-busy="true">{t('app.opening')}</div>

  if (state.status === 'corrupt') {
    return (
      <main class="setup setup-plain">
        <h1>{t('corrupt.title')}</h1>
        <p class="error">{state.reason}</p>
        <p>{t('corrupt.body')}</p>
        <button
          type="button"
          class="btn btn-primary"
          onClick={() =>
            saveBytes(
              new TextEncoder().encode(JSON.stringify(state.raw, (_k, v) => (v instanceof Uint8Array ? Array.from(v) : v))),
              'little-internet-raw.json',
              'application/json',
            )
          }
        >
          {t('corrupt.download')}
        </button>
      </main>
    )
  }

  const toasts = (toast || store.saveError) && (
    <div class={`toast toast-${store.saveError ? 'error' : toast!.kind}`} role="status" key={toast?.n}>
      {store.saveError ?? toast!.msg}
    </div>
  )

  if (state.status === 'empty') {
    return (
      <>
        {advanced ? (
          <>
            <Setup onDone={store.replace} />
            <button type="button" class="arrival-back" onClick={() => setAdvanced(false)}>← {ta('arrive.open')}</button>
          </>
        ) : (
          <Arrival
            onMore={() => setAdvanced(true)}
            onDone={(p) => {
              const r = store.replace(p)
              if (r.ok && !matchMedia('(prefers-reduced-motion: reduce)').matches) setCurtain(true)
              return r
            }}
          />
        )}
        {toasts}
      </>
    )
  }

  const ctx: Ctx = { project: state.project, apply: store.apply, replace: store.replace, toast: showToast }
  return (
    <div class="app">
      {at.place === 'home' || !outdoor ? (
        <Home ctx={ctx} onGo={go} onMap={() => void loadOutdoor().then(() => setMapOpen(true))} />
      ) : at.place === 'hill' ? (
        <outdoor.SkyHill ctx={ctx} onGo={go} onMap={() => setMapOpen(true)} />
      ) : (
        <outdoor.PlaceScreen key={at.place} ctx={ctx} place={at.place} arrive={at.arrive} onGo={go} onMap={() => setMapOpen(true)} />
      )}
      {mapOpen && outdoor && <outdoor.WorldMap here={at.place} onGo={(to) => go(to)} onClose={() => setMapOpen(false)} />}
      <Guide compact={at.place !== 'home'} />
      <div class={`place-veil${veil ? ' on' : ''}`} aria-hidden="true" />
      {curtain && <div class="arrival-curtain" aria-hidden="true" onAnimationEnd={() => setCurtain(false)} />}
      {toasts}
    </div>
  )
}
