import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { defaultRoom, type House } from '../../core/room.ts'
import type { Project, Result } from '../../core/schema.ts'
import type { HomeData, RoomView } from '../../room3d/view.ts'
import { createProject } from '../commands.ts'
import { getLang, setLang, t, useLang } from '../i18n.ts'
import { ta } from '../i18nAtelier.ts'
import { suggestSiteSlug } from '../ids.ts'
import { Icon } from './icons.tsx'
import { Scene } from './Scene.tsx'
import { primeSound, sfx } from './sfx.ts'

/**
 * First arrival. You are standing outside a small house at night, the light is on, Boo is at the door.
 * There is no form: one action opens the door and takes you in. The name on the door is optional, and
 * everything else (house, clothes, address, demo homes, restoring a backup) is reachable from inside or
 * from the quiet link at the bottom.
 *
 * Plays the same choreography a visitor sees when they ring the bell (open door, step to the doorway,
 * fade, enter), so the owner's first minute and a guest's first minute feel like the same place.
 */
export function Arrival(props: { onDone: (p: Project) => Result<Project>; onMore: () => void }) {
  const lang = useLang()
  const reduce = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const [view, setView] = useState<RoomView | null>(null)
  const [name, setName] = useState('')
  const [phase, setPhase] = useState<'outside' | 'entering'>('outside')
  const [dark, setDark] = useState(!reduce)
  const [fade, setFade] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const skipped = useRef(false)
  const alive = useRef(true)
  useEffect(() => () => void (alive.current = false), [])
  // The scene fades up from black a moment after mount, so the first thing you see is the lit window, not a loading box.
  useEffect(() => {
    const id = window.setTimeout(() => setDark(false), 260)
    return () => window.clearTimeout(id)
  }, [])

  const data: HomeData = useMemo(() => {
    const r = defaultRoom()
    return { house: 'cabin' as House, wall: r.wall, floor: r.floor, light: 'auto', decor: r.decor, memory: [], welcome: false, pet: { enabled: true, name: 'Boo', color: 'white' } }
  }, [])

  const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, reduce || skipped.current ? 0 : ms))

  const create = (): Result<Project> => {
    const title = name.trim() || t('setup.defaultName')
    // Two homes both called "My little home" must not both want the address "my-home" on a shared server.
    const base = suggestSiteSlug(name)
    const slug = base === 'my-home' ? `my-home-${Math.random().toString(36).slice(2, 6)}` : base
    const project = createProject({ lang: getLang(), title, slug, style: 'keepsake', ghostName: 'Boo', ghostColor: 'white' })
    project.room = { ...project.room, house: 'cabin' }
    return props.onDone(project)
  }

  const enter = async () => {
    if (phase !== 'outside') return
    setPhase('entering')
    primeSound()
    sfx('door')
    if (view) {
      view.petState('react')
      await wait(650)
      view.openFrontDoor()
      await wait(900)
      view.flyTo(0.1, 1.45, 2.4, view.doorway)
      await wait(850)
    }
    setFade(true)
    await wait(550)
    if (!alive.current) return
    const r = create()
    if (!r.ok) {
      setError(r.reason)
      setFade(false)
      setPhase('outside')
    }
  }

  const skip = () => {
    skipped.current = true
    if (phase === 'outside') void enter()
  }

  // Enter / Space on the page opens the door once the door button has focus; the whole house is also a button.
  return (
    <div class={`arrival${dark ? ' is-dark' : ''}${phase === 'entering' ? ' is-entering' : ''}${view ? ' has-scene' : ''}`}>
      <Scene
        entrance
        data={data}
        hotspots={[]}
        decorate={false}
        selected={null}
        onPick={(id) => {
          if (id === 'bell' || id === 'pet') void enter()
        }}
        onView={setView}
      />

      <button type="button" class="round lang-float" onClick={() => setLang(lang === 'en' ? 'zh' : 'en')} aria-label={t('hud.lang')}>
        <Icon name="globe" size={18} />
        <span class="lang-text">{lang === 'en' ? '中文' : 'EN'}</span>
      </button>

      <main class="arrival-card">
        <h1 class="arrival-line">{ta('arrive.line')}</h1>
        <p class="arrival-boo">
          <span class="arrival-boo-name">Boo</span> {ta('arrive.boo')}
        </p>

        <label class="arrival-plate">
          <span class="arrival-plate-label">{ta('arrive.plate')}</span>
          <input
            value={name}
            maxLength={80}
            disabled={phase !== 'outside'}
            placeholder={t('setup.namePh')}
            onInput={(e) => setName(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void enter()
            }}
          />
        </label>

        <button type="button" class="arrival-door" onClick={() => void enter()} disabled={phase !== 'outside'}>
          <Icon name="door" size={20} />
          <span>{phase === 'outside' ? ta('arrive.open') : ta('arrive.entering')}</span>
        </button>

        {error && <p class="error" role="alert">{error}</p>}
        {!view && <p class="arrival-note muted small">{ta('arrive.noScene')}</p>}
      </main>

      <div class="arrival-foot">
        <button type="button" class="arrival-link" onClick={props.onMore} disabled={phase !== 'outside'}>
          {ta('arrive.more')}
        </button>
        {phase === 'entering' && (
          <button type="button" class="arrival-link" onClick={skip}>
            {ta('arrive.skip')}
          </button>
        )}
      </div>

      {/* Building the room takes a moment on a cold start. A line on the curtain is the difference between "it is
          loading" and "it is broken". */}
      <div class={`arrival-fade${fade ? ' on' : ''}`} aria-hidden="true">
        <span>{lang === 'zh' ? '正在开门……' : 'Unlocking the door…'}</span>
      </div>
    </div>
  )
}
