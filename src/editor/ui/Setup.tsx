import { useEffect, useMemo, useState } from 'preact/hooks'
import { canPlaceDecor, defaultRoom, firstFreeCell, type House } from '../../core/room.ts'
import { HOME_CHOICES, MOVEIN_STEPS, STARTER_KITS, starterKit, type MoveinStep } from '../../core/movein.ts'
import { StoryIntro } from './StoryIntro.tsx'
import { GHOST_COLORS, SITE_SLUG_PATTERN, type Project, type Result } from '../../core/schema.ts'
import type { HomeData } from '../../room3d/view.ts'
import { STYLES, type StyleId } from '../../core/design.ts'
import { createProject } from '../commands.ts'
import { DEMO_IDS, DEMO_TITLES, demoCopy } from '../../demo/homes.ts'
import { getLang, setLang, t, useLang, type Key } from '../i18n.ts'
import { suggestSiteSlug } from '../ids.ts'
import { ta } from '../i18nAtelier.ts'
import { ringHomes, siteUrl, type RingHome } from '../publish.ts'
import { Field, GhostIcon } from './common.tsx'
import { Icon } from './icons.tsx'
import { describeProject, pickProjectFile } from './files.ts'
import { Scene } from './Scene.tsx'

/** First run. The little house is already there behind the card, turning slowly. */
export function Setup(props: { onDone: (p: Project) => Result<Project> }) {
  const lang = useLang()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [house, setHouse] = useState<House>('cabin')
  const [style, setStyle] = useState<StyleId>('retro')
  const [demos, setDemos] = useState(false)
  const [live, setLive] = useState<RingHome[]>([])
  // Published demo homes on this server (real addresses, same webring that visitors walk).
  useEffect(() => {
    ringHomes('').then((h) => setLive(h.filter((x) => x.demo)), () => undefined)
  }, [])
  const [petName, setPetName] = useState('Boo')
  const [petColor, setPetColor] = useState<(typeof GHOST_COLORS)[number]>('white')
  const [error, setError] = useState<string | null>(null)
  /** The first minute, in three beats: who you are, what you carry, which house it all goes into. */
  const [step, setStep] = useState<MoveinStep>('who')
  const [kit, setKit] = useState<string>(STARTER_KITS[0]!.id)
  const [look, setLook] = useState<'warm' | 'cool'>('warm')
  const [story, setStory] = useState(true)

  const effectiveSlug = slugTouched ? slug : suggestSiteSlug(name)
  const slugOk = SITE_SLUG_PATTERN.test(effectiveSlug)

  const data: HomeData = useMemo(() => {
    const r = defaultRoom()
    return { house, wall: r.wall, floor: r.floor, light: 'day', decor: r.decor, memory: [], welcome: false, pet: { enabled: true, name: petName, color: petColor } }
  }, [house, petColor, petName])

  const create = () => {
    const title = name.trim() || t('setup.defaultName')
    if (!slugOk) return setError(t('setup.addressBad'))
    const project = createProject({ lang: getLang(), title, slug: effectiveSlug, style, ghostName: petName.trim() || 'Boo', ghostColor: petColor })
    // The house you move into starts with the one thing you brought. Everything else is yours to place.
    const chosen = starterKit(kit)
    const room = { ...project.room, house }
    // Not on the very front row: the first thing you see should be inside the room, not at its edge.
    const free = firstFreeCell(room)
    const inner = free && free[1] >= 5 ? ([free[0], free[1] - 1] as [number, number]) : free
    const spot = inner && canPlaceDecor(room, undefined, inner[0], inner[1]) === null ? inner : free
    project.room = {
      ...project.room,
      house,
      decor: spot ? [{ id: 'starter-1', kind: chosen.kind, x: spot[0], z: spot[1], rot: 0 }] : [],
    }
    // The owner's look belongs to this device, like the rest of the small preferences.
    try { localStorage.setItem(`li-look:${effectiveSlug}`, look) } catch { /* ignore */ }
    const r = props.onDone(project)
    if (!r.ok) setError(r.reason)
  }

  const load = async (kind: 'site' | 'backup') => {
    const r = await pickProjectFile(kind)
    if (!r) return
    if (!r.ok) return setError(r.reason)
    if (confirm(t('setup.open', { what: describeProject(r.value) }))) props.onDone(r.value)
  }

  return (
    <div class="setup-wrap">
      {story && <StoryIntro onDone={() => setStory(false)} />}
      <Scene data={data} hotspots={[]} decorate={false} selected={null} drift onPick={() => undefined} />
      <button type="button" class="round lang-float" onClick={() => setLang(lang === 'en' ? 'zh' : 'en')} aria-label={t('hud.lang')}>
        <Icon name="globe" size={18} /><span class="lang-text">{lang === 'en' ? '中文' : 'EN'}</span>
      </button>
      <main class="setup setup-steps">
        <div class="setup-hero">
          <ol class="setup-stepper" aria-label={ta('movein.steps')}>
            {MOVEIN_STEPS.map((st, i) => (
              <li key={st} class={`${st === step ? 'is-now' : ''}${MOVEIN_STEPS.indexOf(step) > i ? ' is-done' : ''}`}>
                <span class="setup-step-no" aria-hidden="true">{i + 1}</span>
                <span>{ta(`movein.step.${st}`)}</span>
              </li>
            ))}
          </ol>
        </div>

        {step === 'who' && (
          <section class="setup-step" aria-label={ta('movein.step.who')}>
            <h2>{ta('movein.whoTitle')}</h2>
            <Field label={t('setup.name')}>
              <input value={name} maxLength={80} placeholder={t('setup.namePh')} onInput={(e) => setName(e.currentTarget.value)} />
            </Field>
            <fieldset class="field">
              <legend class="field-label">{ta('movein.look')}</legend>
              <div class="choice-row">
                {(['warm', 'cool'] as const).map((v) => (
                  <button type="button" key={v} class={`look-chip look-${v}${look === v ? ' selected' : ''}`} aria-pressed={look === v} onClick={() => setLook(v)}>
                    <span class="look-figure" aria-hidden="true" />
                    <span>{ta(`movein.look_${v}`)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <Field label={t('setup.petName')}>
              <input value={petName} maxLength={24} onInput={(e) => setPetName(e.currentTarget.value)} />
            </Field>
            <fieldset class="field">
              <legend class="field-label">{t('setup.petColor')}</legend>
              <div class="choice-row">
                {GHOST_COLORS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    class={`ghost-chip ${petColor === c ? 'selected' : ''}`}
                    aria-label={t(`color.${c}` as Key)}
                    aria-pressed={petColor === c}
                    onClick={() => setPetColor(c)}
                  >
                    <GhostIcon color={c} size={36} />
                  </button>
                ))}
              </div>
            </fieldset>
          </section>
        )}

        {step === 'carry' && (
          <section class="setup-step" aria-label={ta('movein.step.carry')}>
            <h2>{ta('movein.carryTitle')}</h2>
            <p class="muted">{ta('movein.carrySub')}</p>
            <div class="kit-pick" role="radiogroup" aria-label={ta('movein.carryTitle')}>
              {STARTER_KITS.map((k) => (
                <button
                  type="button"
                  key={k.id}
                  role="radio"
                  aria-checked={kit === k.id}
                  class={`kit-card${kit === k.id ? ' is-on' : ''}`}
                  onClick={() => setKit(k.id)}
                >
                  <span class={`kit-art kit-${k.kind}`} aria-hidden="true" />
                  <strong>{getLang() === 'zh' ? k.label.zh : k.label.en}</strong>
                  <span class="muted small">{getLang() === 'zh' ? k.hint.zh : k.hint.en}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 'home' && (
          <section class="setup-step" aria-label={ta('movein.step.home')}>
            <h2>{ta('movein.homeTitle')}</h2>
            <div class="home-pick" role="radiogroup" aria-label={ta('movein.homeTitle')}>
              {HOME_CHOICES.map((h) => (
                <button
                  type="button"
                  key={h.id}
                  role="radio"
                  aria-checked={house === h.id}
                  class={`home-card home-${h.id}${house === h.id ? ' is-on' : ''}`}
                  onClick={() => setHouse(h.id)}
                >
                  <span class="home-art" aria-hidden="true" />
                  <strong>{getLang() === 'zh' ? h.label.zh : h.label.en}</strong>
                  <span class="muted small">{getLang() === 'zh' ? h.body.zh : h.body.en}</span>
                </button>
              ))}
            </div>
            <fieldset class="field">
              <legend class="field-label">{ta('setup.style')}</legend>
              <div class="style-pick">
                {STYLES.map((st) => (
                  <button type="button" key={st} class={`style-swatch sw-${st}${style === st ? ' selected' : ''}`} aria-pressed={style === st} onClick={() => setStyle(st)}>
                    <span class="sw-art" aria-hidden="true" />
                    <span class="sw-name">{ta(`style.${st}`)}</span>
                  </button>
                ))}
              </div>
              <span class="field-hint">{ta('setup.styleHint')}</span>
            </fieldset>

            {error && <p class="error" role="alert">{error}</p>}

            <button type="button" class="btn btn-primary btn-block movein-start" onClick={create}>
              {ta('movein.start')}
            </button>

            <details class="more-opts">
              <summary>{ta('setup.more')}</summary>
              <Field label={t('setup.address')} hint={t('setup.addressHint', { slug: effectiveSlug || '…' })}>
                <input
                  value={effectiveSlug}
                  maxLength={32}
                  autocapitalize="off"
                  autocomplete="off"
                  spellcheck={false}
                  aria-invalid={!slugOk}
                  onInput={(e) => {
                    setSlugTouched(true)
                    setSlug(e.currentTarget.value.toLowerCase())
                  }}
                />
              </Field>
            </details>

            <div class="setup-alt">
              <p class="muted">{t('setup.have')}</p>
              <div class="choice-row">
                <button type="button" class="btn" onClick={() => load('backup')}>{t('setup.restore')}</button>
                <button type="button" class="btn" onClick={() => load('site')}>{t('setup.import')}</button>
              </div>
            </div>

            <div class="card demo-card">
              {live.length > 0 && (
                <div class="demo-links">
                  <p><strong>{ta('demo.visit')}</strong></p>
                  <ul>
                    {live.map((h) => (
                      <li key={h.slug}>
                        <a href={siteUrl(h.slug, '')} target="_blank" rel="noopener">{h.title}</a>
                        <span class="muted small"> · {h.tagline}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p>{ta('demo.pitch')}</p>
              {!demos ? (
                <button type="button" class="btn btn-block" onClick={() => setDemos(true)}>{ta('demo.try')}</button>
              ) : (
                <div class="demo-pick" role="group" aria-label={ta('demo.pick')}>
                  {DEMO_IDS.map((id) => (
                    <button
                      type="button"
                      key={id}
                      class="btn btn-block"
                      onClick={() => {
                        const r = props.onDone(demoCopy(id, `${location.origin}/`))
                        if (!r.ok) setError(r.reason)
                      }}
                    >
                      {DEMO_TITLES[id]}
                    </button>
                  ))}
                  <p class="muted small">{ta('demo.copyNote')}</p>
                </div>
              )}
            </div>
          </section>
        )}

        <nav class="setup-nav">
          <button type="button" class="btn" onClick={() => {
            const i = MOVEIN_STEPS.indexOf(step)
            if (i > 0) setStep(MOVEIN_STEPS[i - 1]!)
          }} disabled={MOVEIN_STEPS.indexOf(step) === 0}>
            {ta('movein.back')}
          </button>
          <button type="button" class="btn btn-primary" onClick={() => {
            const i = MOVEIN_STEPS.indexOf(step)
            if (i < MOVEIN_STEPS.length - 1) setStep(MOVEIN_STEPS[i + 1]!)
          }} disabled={MOVEIN_STEPS.indexOf(step) === MOVEIN_STEPS.length - 1}>
            {ta('movein.next')}
          </button>
        </nav>
      </main>
    </div>
  )
}
