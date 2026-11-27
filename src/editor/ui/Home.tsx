import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { publicProjection } from '../../core/privacy.ts'
import type { Post, Project } from '../../core/schema.ts'
import type { RoomView } from '../../room3d/view.ts'
import { moveDecor, updateRoomSkin, updateSite, type Command } from '../commands.ts'
import { getLang, setLang, t, useLang, type Key } from '../i18n.ts'
import { run, type Ctx } from './common.tsx'
import { Decorate } from './Decorate.tsx'
import { EntrySheet } from './EntrySheet.tsx'
import { Icon, type IconName } from './icons.tsx'
import { Journal } from './Journal.tsx'
import { OwnerGhost } from './OwnerGhost.tsx'
import { Preview } from './Preview.tsx'
import { PRIMARY_HOTSPOTS, Scene, sceneFailed, toHomeData } from './Scene.tsx'
import { Settings } from './Settings.tsx'
import { VoiceSheet } from './VoiceSheet.tsx'
import { Website } from './Website.tsx'
import { WebAtelier } from './atelier/WebAtelier.tsx'
import { ComputerSheet, DoorSheet, MoveSheet, republish, WalkSheet, type ComputerChoice } from './Neighbourhood.tsx'
import { ta } from '../i18nAtelier.ts'
import { hasKey, savedServer, siteStatus, siteUrl } from '../publish.ts'
import { LIGHTS, maxDecorFor } from '../../core/room.ts'
import { Sheet } from './common.tsx'
import { PEOPLE_ON, PeopleSheet } from './PeopleSheet.tsx'
import {CameraControl} from './CameraControl.tsx'
import { LivingClock } from './LivingClock.tsx'
import { MomentStudio } from './MomentStudio.tsx'
import { BooBubble, type BubbleTone } from './BooBubble.tsx'
import { FirstDay } from './FirstDay.tsx'
import { DailyGoals } from './DailyGoals.tsx'
import { Arrival } from './Arrival.tsx'
import { LivingSpace, type LivingScene } from './living/LivingSpace.tsx'
import {
  completeGoal,
  completeStep,
  loadOnboarding,
  currentGoal,
  notedWalk,
  restartJourney,
  STEP_GOALS,
  progressInfo,
  replayJourney,
  saveOnboarding,
  setPaused,
  skipStep,
  type DailyGoal,
  type JourneyStep,
  type Onboarding,
} from '../../core/onboarding.ts'
import { flushOutbox, inbox as fetchInbox } from '../people.ts'

type Panel =
  | null
  | { kind: 'entry'; post?: Post }
  | { kind: 'journal'; archive?: import('../../core/archive.ts').PostKind }
  | { kind: 'voice' }
  | { kind: 'pet' }
  | { kind: 'computer' }
  | { kind: 'publishing' }
  | { kind: 'door' }
  | { kind: 'walk' }
  | { kind: 'move' }
  | { kind: 'settings' }
  | { kind: 'light' }
  | { kind: 'people'; startTab?: 'inbox' | 'friends' | 'sent' }
  | { kind: 'living'; scene: LivingScene }
  | { kind: 'moments' }

const ASSIST_KEY = 'li-assist'
const assistPref = () => {
  try {
    return localStorage.getItem(ASSIST_KEY) === '1'
  } catch {
    return false
  }
}
const FLAT_KEY = 'li-flat'
const flatPref = () => {
  try {
    return localStorage.getItem(FLAT_KEY) === '1'
  } catch {
    return false
  }
}

export function Home(props: { ctx: Ctx }) {
  const { ctx } = props
  const lang = useLang()
  const [panel, setPanel] = useState<Panel>(null)
  const [previewing, setPreviewing] = useState<false | 'published' | 'draft'>(false)
  const [atelier, setAtelier] = useState(() => typeof location !== 'undefined' && location.hash === '#atelier')
  // #atelier is a real address (a link from the site preview lands here), so keep the studio in
  // step with the address bar instead of only reading it once at startup.
  useEffect(() => {
    const onHash = () => setAtelier(location.hash === '#atelier')
    if (location.hash === '#atelier') setAtelier(true)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const [decorating, setDecorating] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [view, setView] = useState<RoomView | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  /** Dollhouse view: walls cut away so the whole room can be arranged or photographed. */
  const [cutWalls, setCutWalls] = useState(false)
  const [cameraMode, setCameraMode] = useState<'life' | 'layout'>('life')
  const toggleCameraMode = () => {
    const next = cameraMode === 'life' ? 'layout' : 'life'
    setCameraMode(next)
    view?.setCameraMode(next)
  }
  const [flat, setFlat] = useState(() => flatPref() || sceneFailed())
  // Quiet by default: names and markers show on hover/focus, or when the owner asks (Hints button or Settings).
  const [assistAlways, setAssistAlways] = useState(assistPref())
  const [peek, setPeek] = useState(false)
  // The walking hint greets you once per device, then steps aside like a good host.
  const [showHint, setShowHint] = useState(() => {
    try { return localStorage.getItem('li-walk-hint') !== 'done' } catch { return true }
  })

  // ---- First-day journey (device-local, keyed by slug; never stored in the home) ----
  const slug = ctx.project.site.slug
  const [onboarding, setOnboarding] = useState<Onboarding>(() => loadOnboarding(slug))
  const onboardingRef = useRef(onboarding)
  const [arrival, setArrival] = useState(() => !onboarding.introSeen)
  const [booLine, setBooLine] = useState('')
  const [booTone, setBooTone] = useState<BubbleTone>('hint')
  const updateOnboarding = (fn: (o: Onboarding) => Onboarding) => {
    const next = fn(onboardingRef.current)
    onboardingRef.current = next
    setOnboarding(next)
    saveOnboarding(slug, next)
  }
  const sayBoo = (line: string, tone: BubbleTone = 'hint') => {
    setBooTone(tone)
    setBooLine(line)
  }
  const markStep = (step: JourneyStep) => {
    const wasDone = onboardingRef.current.done.includes(step)
    updateOnboarding((o) => completeStep(o, step))
    if (!wasDone) {
      const praise: Record<JourneyStep, string> = {
        arrive: getLang() === 'zh' ? '门开了。欢迎回来。' : 'The door is open. Welcome back.',
        key: getLang() === 'zh' ? '钥匙收好了。这里是你的。' : 'The key is yours. This place is yours.',
        name: getLang() === 'zh' ? '名字挺好听的。' : 'That name suits you.',
        house: getLang() === 'zh' ? '这个家很合你。' : 'This home suits you.',
        enter: getLang() === 'zh' ? '你走得很稳！家里每个角落都看看。' : 'Nice walking! Every corner is yours to see.',
        boo: getLang() === 'zh' ? '有你陪着，真好。' : 'It’s nice having you here.',
        place: getLang() === 'zh' ? '家里变样了，我很喜欢。' : 'The place looks different. I like it.',
        write: getLang() === 'zh' ? '写下来了。这是只属于你的记录。' : 'You wrote it down. That record is just yours.',
        computer: getLang() === 'zh' ? '你的网站就在这台电脑里。' : 'Your website lives in this computer.',
        web: getLang() === 'zh' ? '你的网站工坊打开了，随心布置吧。' : 'Your website studio is open. Make it yours.',
        mail: getLang() === 'zh' ? '信箱在这边。朋友的来信都放这儿。' : 'The mailbox is here. Letters from friends land here.',
        camera: getLang() === 'zh' ? '我在看着你的手呢。' : 'I can see your hands now.',
      }
      sayBoo(praise[step], 'happy')
    }
  }
  // Arriving, the key, the name and the house choice happen before this screen exists.
  // Mark them honestly once, so the journey starts where the person really is.
  useEffect(() => {
    const o = onboardingRef.current
    const known: JourneyStep[] = o.introSeen ? ['arrive', 'key', 'name', 'house'] : ['key', 'name', 'house']
    if (known.every((s) => o.done.includes(s))) return
    updateOnboarding((cur) => known.reduce((acc, s) => completeStep(acc, s), cur))
    // Runs once per home: these steps are facts about the home, not user actions.
  }, [])
  const markGoal = (goal: DailyGoal) => updateOnboarding((o) => completeGoal(o, goal))
  // How the owner looks: chosen when they moved in, kept on this device.
  const ownerLook = (() => {
    try {
      return localStorage.getItem(`li-look:${slug}`) === 'cool' ? ('cool' as const) : ('warm' as const)
    } catch {
      return 'warm' as const
    }
  })()
  useEffect(() => {
    view?.setAvatarVariant(ownerLook)
  }, [view, ownerLook])
  /** What the guide is pointing at right now: a thing in the room, or a button in the interface. */
  const goalStep = currentGoal(onboarding)
  const goal = goalStep ? STEP_GOALS[goalStep] : null
  // A button in the interface gets the same pulsing ring as a thing in the room.
  useEffect(() => {
    if (!goal || goal.kind !== 'dom') return
    let tries = 0
    const paint = () => {
      const el = document.querySelector(goal.selector) as HTMLElement | null
      if (el) {
        el.classList.add('is-goal')
        return true
      }
      return false
    }
    const id = window.setInterval(() => {
      if (paint() || ++tries > 24) window.clearInterval(id)
    }, 400)
    return () => {
      window.clearInterval(id)
      document.querySelectorAll('.is-goal').forEach((el) => el.classList.remove('is-goal'))
    }
  }, [goal?.kind, goal?.kind === 'dom' ? goal.selector : ''])
  const openAtelier = () => { markStep('web'); setAtelier(true) }
  const handleGoal = (g: DailyGoal) => {
    if (g === 'write') onPick('diary')
    else if (g === 'company') onPick('pet')
    else if (g === 'neighbour') open({ kind: 'walk' })
    else if (g === 'mail') open({ kind: 'people' })
  }
  /** Tapping a step in the guide takes you to the real place it happens — no tutorial popups. */
  const handleGo = (s: JourneyStep) => {
    switch (s) {
      case 'arrive':
        return setArrival(true)
      case 'key':
      case 'name':
        return open({ kind: 'settings' })
      case 'house':
        return startDecorate()
      case 'enter':
        return sayBoo(lang === 'zh' ? '点一下地板，我就跟着你走过去。' : 'Tap the floor and I’ll walk over with you.', 'hint')
      case 'boo':
        return onPick('pet')
      case 'place':
        return startDecorate()
      case 'write':
        return onPick('diary')
      case 'computer':
        return onPick('computer')
      case 'web':
        return openAtelier()
      case 'mail':
        return open({ kind: 'people' })
      case 'camera':
        if (!perceive) togglePerceive()
        return
    }
  }
  const handleWalk = () => {
    const before = onboardingRef.current
    const after = notedWalk(before)
    onboardingRef.current = after
    setOnboarding(after)
    saveOnboarding(slug, after)
    if (!before.done.includes('enter') && after.done.includes('enter')) markStep('enter')
  }
  // Letters: the server is contacted only after the owner has opened People once on this device.
  const [perceive,setPerceive]=useState(false)
  /** Turning the camera on is a real action; what it can see is reported by the camera card itself. */
  const togglePerceive = () => {
    const next = !perceive
    setPerceive(next)
    if (next) markStep('camera')
  }
  const [caught,setCaught]=useState(false)
  const [heartLetter,setHeartLetter]=useState(false)
  const [unread, setUnread] = useState(0)
  const lastUnread = useRef<number | null>(null)
  useEffect(() => {
    const slug = ctx.project.site.slug
    let stop = false
    let busy = false
    const tick = async () => {
      if (document.visibilityState !== 'visible' || busy) return
      try { if (localStorage.getItem(PEOPLE_ON) !== '1') return } catch { return }
      busy = true
      try {
        await flushOutbox(slug, savedServer())
        const n = (await fetchInbox(slug, savedServer())).mail.filter((m) => m.unread).length
        if (stop) return
        // Boo reacts only to a letter that really arrived on the server.
        if (n > (lastUnread.current ?? 0)) {
          view?.pet.deliver()
          ctx.toast(ta('mail.arrived'))
        }
        lastUnread.current = n
        setUnread(n)
      } catch {
        /* offline: keep the last known count, no false news */
      } finally { busy = false }
    }
    void tick()
    window.addEventListener('online', tick)
    document.addEventListener('visibilitychange', tick)
    const id = window.setInterval(tick, 25_000)
    return () => {
      stop = true
      window.removeEventListener('online', tick)
      document.removeEventListener('visibilitychange', tick)
      window.clearInterval(id)
    }
  }, [ctx.project.site.slug, view])
  useEffect(() => {
    if (!showHint) return
    const id = window.setTimeout(() => {
      setShowHint(false)
      try { localStorage.setItem('li-walk-hint', 'done') } catch { /* ignore */ }
    }, 9000)
    return () => window.clearTimeout(id)
  }, [showHint])

  /**
   * Arriving. The owner stands outside their own house in 3D; pushing the door swings it open, and the
   * screen fades into the room, where Boo is already waiting.
   */
  const [fading, setFading] = useState(false)
  const pushDoor = () => {
    view?.openFrontDoor()
    // Pushing the door *is* arriving: write it down now, or a reload replays the whole arrival.
    updateOnboarding((o) => ({ ...o, introSeen: true }))
    markStep('arrive')
    window.setTimeout(() => setFading(true), 1100)
    window.setTimeout(() => {
      setArrival(false)
      sayBoo(getLang() === 'zh' ? '欢迎回家！我是 Boo。四处走走吧，点地板我就能跟上。' : 'Welcome home! I’m Boo. Walk around — tap the floor and I’ll follow.', 'greet')
      window.setTimeout(() => setFading(false), 140)
    }, 1500)
  }

  const finishArrival = () => {
    setArrival(false)
    updateOnboarding((o) => ({ ...o, introSeen: true }))
    markStep('arrive')
    sayBoo(getLang() === 'zh' ? '欢迎回家！我是 Boo。四处走走吧，点地板我就能跟上。' : 'Welcome home! I’m Boo. Walk around — tap the floor and I’ll follow.', 'greet')
  }
  // Detect first-day steps from real product state — never fake completion.
  const prevPostCount = useRef(ctx.project.posts.length)
  const prevDecorCount = useRef(ctx.project.room.decor.length)
  const prevPublished = useRef(!!ctx.project.web.published)
  useEffect(() => {
    const p = ctx.project
    if (p.posts.length > prevPostCount.current) {
      markStep('write')
      markGoal('write')
    }
    prevPostCount.current = p.posts.length
    if (p.room.decor.length > prevDecorCount.current) markStep('place')
    prevDecorCount.current = p.room.decor.length
    if (p.web.published && !prevPublished.current) {
      markStep('computer')
      markGoal('neighbour')
    }
    prevPublished.current = !!p.web.published
  }, [ctx.project])

  const data = useMemo(() => toHomeData(ctx.project), [ctx.project])
  const history = useRef<Project[]>([])
  const [undoable, setUndoable] = useState(0)

  /** Runs a decorate command and remembers the previous project so it can be undone. */
  const applyDeco = (cmd: Command): boolean => {
    const before = ctx.project
    const r = ctx.apply(cmd)
    if (!r.ok) {
      ctx.toast(houseReason(r.reason), 'error')
      return false
    }
    history.current.push(before)
    if (history.current.length > 30) history.current.shift()
    setUndoable(history.current.length)
    return true
  }
  const undo = () => {
    const prev = history.current.pop()
    setUndoable(history.current.length)
    if (prev) ctx.replace(prev)
  }
  const onCell = (x: number, z: number) => {
    if (!selected?.startsWith('decor:')) return
    applyDeco(moveDecor(selected.slice(6), x, z))
  }

  useEffect(() => {
    if (!peek) return
    const id = window.setTimeout(() => setPeek(false), 6000)
    return () => window.clearTimeout(id)
  }, [peek])

  // Close the "more" menu when tapping elsewhere in the room.
  useEffect(() => {
    if (!moreOpen) return
    const close = (e: Event) => {
      if ((e.target as HTMLElement).closest('.dock-more, .dock-more-btn')) return
      setMoreOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [moreOpen])

  const close = () => {
    setPanel(null)
    view?.resetView()
  }

  const open = (p: Panel, focus?: string) => {
    setBooLine('')
    if (p && p.kind === 'people') {
      markGoal('mail')
      markStep('mail')
    }
    if (focus) view?.focus(focus)
    // Boo walks over to keep you company where you are working.
    const spot = focus && ({ diary: 'desk', computer: 'desk', voice: 'desk', shelf: 'shelf', window: 'window', door: 'door' } as Record<string, 'desk' | 'shelf' | 'window' | 'door'>)[focus]
    if (spot) view?.pet.attend(spot, 12)
    setPanel(p)
  }

  const onPick = (id: string) => {
    view?.pet.nudge()
    if (decorating) {
      if (id.startsWith('decor:') || id.startsWith('memory:')) setSelected(id === selected ? null : id)
      return
    }
    // Tapping a piece of furniture in the life view looks closer at it instead of doing nothing.
    if (id.startsWith('decor:')) {
      view?.focusObject(id)
      return
    }
    if (id.startsWith('memory:')) {
      const m = ctx.project.room.memory.find((x) => x.id === id.slice(7))
      const post = m && ctx.project.posts.find((x) => x.id === m.postId)
      if (post) open({ kind: 'entry', post }, id)
      return
    }
    switch (id) {
      case 'diary':
        return open({ kind: 'entry' }, 'diary')
      case 'computer': {
        // Clicking the computer goes to the website itself — not to a menu about the website.
        // window.open has to run inside the click, before any await, or the browser blocks the tab.
        if (ctx.project.web.published) {
          window.open(siteUrl(ctx.project.site.slug, savedServer()), '_blank', 'noopener')
          sayBoo(lang === 'zh' ? '你的网站我替你打开了。想改的话，就在这儿。' : 'I opened your website for you. Change it from here if you like.', 'happy')
        } else {
          sayBoo(lang === 'zh' ? '网站还没发布。先装修，再发布。' : 'Your website is not published yet. Decorate it, then publish.', 'hint')
        }
        return open({ kind: 'computer' }, 'computer')
      }
      case 'export':
        return open({ kind: 'move' }, 'export')
      case 'voice':
        return open({ kind: 'voice' }, 'voice')
      case 'pet':
        markStep('boo')
        markGoal('company')
        view?.pet.respond('happy')
        if (unread) return open({kind:'people'}, 'pet')
        return open({ kind: 'pet' }, 'pet')
      case 'wardrobe':
        // Clothes live where clothes live: the outfit shelf of the archive.
        return open({ kind: 'journal', archive: 'outfit' }, 'wardrobe')
      case 'album':
        return open({ kind: 'journal', archive: 'photo' }, 'album')
      case 'cabinet':
        return open({ kind: 'journal', archive: 'collection' }, 'cabinet')
      case 'mailbox':
        // The letter box opens on the inbox, not on the friends list.
        return open({ kind: 'people', startTab: 'inbox' }, 'mailbox')
      case 'shelf':
        // The shelf is where reading notes live; the Journal button opens the whole archive.
        return open({ kind: 'journal', archive: 'reading' }, 'shelf')
      case 'window':
        return open({ kind: 'light' })
      case 'door':
        view?.setDoorOpen(true)
        window.setTimeout(() => view?.setDoorOpen(false), 900)
        return open({ kind: 'door' }, 'door')
    }
  }

  const onComputer = async (c: ComputerChoice) => {
    switch (c) {
      case 'sit':
        return setPanel({ kind: 'living', scene: 'desk' })
      case 'decorate':
        setPanel(null)
        return openAtelier()
      case 'walk':
        return setPanel({ kind: 'walk' })
      case 'move':
        return setPanel({ kind: 'move' })
      case 'publish':
        return setPanel({ kind: 'publishing' })
      case 'visit': {
        const slug = ctx.project.site.slug
        const live = ctx.project.web.published ? await siteStatus(slug, savedServer()).catch(() => null) : null
        if (live?.open) window.open(siteUrl(slug, savedServer()), '_blank', 'noopener')
        else setPreviewing(ctx.project.web.published ? 'published' : 'draft')
      }
    }
  }

  // Privacy sync (Task A): when what visitors may see changes (an entry made private, a keepsake
  // removed, a recording hidden…) and this browser published the site, publish the same design
  // again so the live website, RSS, room and search data follow at once.
  const publicSig = useMemo(() => {
    const pub = publicProjection(ctx.project)
    return JSON.stringify({ ...pub, web: null, assets: pub.assets.map((a) => [a.id, a.data.byteLength]), recordings: pub.recordings.map((r) => [r.id, r.title, r.openOn]) })
  }, [ctx.project])
  const lastSig = useRef(publicSig)
  useEffect(() => {
    if (publicSig === lastSig.current) return
    if (!ctx.project.web.published) {
      lastSig.current = publicSig
      return
    }
    const id = window.setTimeout(async () => {
      lastSig.current = publicSig
      const slug = ctx.project.site.slug
      if (!(await hasKey(slug))) return
      const st = await siteStatus(slug, savedServer()).catch(() => null)
      if (!st?.open) return
      try {
        await republish(ctx, ctx.project, savedServer())
        ctx.toast(ta('sync.done'))
      } catch (e) {
        ctx.toast(ta('sync.fail', { why: (e as Error).message }), 'error')
      }
    }, 1200)
    return () => window.clearTimeout(id)
  }, [publicSig])

  const toggleLang = () => {
    const next = lang === 'en' ? 'zh' : 'en'
    setLang(next)
    run(ctx, updateSite({ lang: next }))
  }

  const startDecorate = () => {
    setBooLine('')
    setPanel(null)
    view?.resetView()
    setDecorating(true)
  }

  const endDecorate = () => {
    view?.pet.set('react') // Boo is pleased with the new look
    setDecorating(false)
    setSelected(null)
    history.current = []
    setUndoable(0)
  }

  const flatMode = flat || !!(view === null && sceneFailed())

  return (
    <div class={`home${assistAlways || peek ? ' assist' : ''}${decorating ? ' is-decorating' : ''}${perceive ? ' has-camera' : ''}`}>
      {arrival && <Arrival onPush={pushDoor} onDone={finishArrival} />}
      {fading && <div class="arrival-fade" aria-hidden="true" />}
      {flatMode ? (
        <FlatHome ctx={ctx} onPick={onPick} />
      ) : (
        <Scene
          data={data}
          hotspots={PRIMARY_HOTSPOTS}
          decorate={decorating}
          selected={selected}
          onPick={onPick}
          onCell={onCell}
          onView={setView}
          onWalk={handleWalk}
          goal={goal?.kind === 'hotspot' ? goal.id : null}
          exterior={arrival}
        />
      )}

      {perceive&&!panel&&!decorating&&<div class="home-perception">
        <CameraControl mode="boo" immersive softwareRenderer={!!view?.softwareRenderer} hint="Boo" onFace={cue=>view?.pet.faceCue(cue)} onAction={action=>{
          if(action.kind==='cursor')view?.pet.follow(action.x,action.y)
          if(action.kind==='boo'){view?.pet.respond(action.reaction);if(action.reaction==='catch-heart')setCaught(true)}
        }}/>
        {!caught && view && <button class="btn btn-small" onClick={()=>{
          view.pet.respond('catch-heart')
          setCaught(true)
        }}>♡ {lang==='zh'?'递给 Boo 一颗心':'Give Boo a heart'}</button>}
        {caught&&<button class="btn" onClick={()=>{setCaught(false);setHeartLetter(true);open({kind:'people'})}}>♥ {lang==='zh'?'写一封爱心信':'Make a heart letter'}</button>}
      </div>}
      <header class="hud-top">
        <div class="home-title">
          <h1>{ctx.project.site.title}</h1>
          {ctx.project.site.tagline && <p>{ctx.project.site.tagline}</p>}
          <LivingClock />
        </div>
        <div class="hud-actions">
          <button type="button" class="round wide" onClick={toggleCameraMode}
            aria-label={cameraMode === 'life' ? (lang === 'zh' ? '切换到布置视角' : 'Switch to layout view') : (lang === 'zh' ? '切换到生活视角' : 'Switch to life view')}
            title={cameraMode === 'life' ? (lang === 'zh' ? '布置视角' : 'Layout view') : (lang === 'zh' ? '生活视角' : 'Life view')}>
            <Icon name={cameraMode === 'life' ? 'home' : 'sofa'} size={17} />
            <span class="cam-mode-text">{cameraMode === 'life' ? (lang === 'zh' ? '生活' : 'Life') : (lang === 'zh' ? '布置' : 'Layout')}</span>
          </button>
          <button class="round" aria-label="Boo perception" aria-pressed={perceive} onClick={togglePerceive}><Icon name="eye" size={18}/></button>
          <button type="button" class="round" onClick={toggleLang} aria-label={t('hud.lang')} title={t('hud.lang')}>
            <Icon name="globe" size={18} /><span class="lang-text">{lang === 'en' ? '中文' : 'EN'}</span>
          </button>
          <button type="button" class="round" onClick={() => open({ kind: 'settings' })} aria-label={t('hud.settings')} title={t('hud.settings')}>
            <Icon name="gear" size={20} />
          </button>
        </div>
      </header>

      {!arrival && !decorating && !atelier && !panel && !onboarding.dismissed && (
        <FirstDay
          onboarding={onboarding}
          objective={goalStep}
          onHide={() => updateOnboarding((o) => ({ ...o, dismissed: true }))}
          onPause={(p) => updateOnboarding((o) => setPaused(o, p))}
          onReplay={() => updateOnboarding(replayJourney)}
          onSkip={(s) => updateOnboarding((o) => skipStep(o, s))}
          onGo={handleGo}
        />
      )}
      {!arrival && !decorating && !atelier && !panel && (
        <DailyGoals onboarding={onboarding} onGoal={handleGoal} />
      )}
      {!arrival && booLine && !panel && (
        <BooBubble line={booLine} tone={booTone} onDone={() => setBooLine('')} />
      )}

      {!decorating && !flatMode && showHint && !arrival && <p class="hud-hint">{t('hud.hint')}</p>}

      {!decorating && !arrival && (
        <nav class="dock" aria-label="Home">
          <DockBtn icon="book" label={t('hud.journal')} onClick={() => open({ kind: 'journal' })} />
          <button type="button" class="dock-main" onClick={() => onPick('diary')} aria-label={t('hud.write')} title={t('hud.write')}>
            <Icon name="pen" size={22} /> <span>{t('hud.write')}</span>
          </button>
          <DockBtn icon="sofa" label={t('hud.decorate')} onClick={startDecorate} />
          <DockBtn icon="mail" label={ta('mail.dock')} onClick={() => open({ kind: 'people' })} badge={unread} />
          <button type="button" class={`dock-more-btn${moreOpen ? ' is-open' : ''}`} onClick={() => { setMoreOpen((v) => !v); setBooLine('') }}
            aria-expanded={moreOpen} aria-label={lang === 'zh' ? '更多' : 'More'} title={lang === 'zh' ? '更多' : 'More'}>
            <Icon name="more" size={20} />
          </button>
          {moreOpen && (
            <div class="dock-more" role="menu">
              <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); open({ kind: 'living', scene: 'desk' }) }}>
                <Icon name="sofa" size={18} /><span>{lang === 'zh' ? '在房间里坐坐' : 'Sit in the room'}</span>
              </button>
              <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); openAtelier() }}>
                <Icon name="palette" size={18} /><span>{lang === 'zh' ? '网站工坊' : 'Website studio'}</span>
              </button>
              {!flatMode && (
                <>
                  <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); setPeek((v) => !v) }}>
                    <Icon name="eye" size={18} /><span>{ta('hud.hints')}</span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); view?.rotateBy(-Math.PI / 4) }}>
                    <Icon name="rotl" size={18} /><span>{t('hud.rotateL')}</span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); view?.rotateBy(Math.PI / 4) }}>
                    <Icon name="rotr" size={18} /><span>{t('hud.rotateR')}</span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); view?.lookCloser() }}>
                    <Icon name="search" size={18} /><span>{lang === 'zh' ? '看近一点' : 'Look closer'}</span>
                  </button>
                  <button type="button" role="menuitem" aria-pressed={cutWalls} onClick={() => {
                    const next = !cutWalls
                    setCutWalls(next)
                    view?.setWallsCut(next)
                  }}>
                    <Icon name="layers" size={18} /><span>{lang === 'zh' ? (cutWalls ? '恢复墙' : '剖开墙看') : cutWalls ? 'Bring the walls back' : 'Cut the walls away'}</span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); view?.resetView() }}>
                    <Icon name="reset" size={18} /><span>{lang === 'zh' ? '复位视角' : 'Reset the view'}</span>
                  </button>
                </>
              )}
              <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); open({ kind: 'moments' }) }}>
                <Icon name="cassette" size={18} /><span>{lang === 'zh' ? '纪念日与仪式' : 'Dates and little rites'}</span>
              </button>
              <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); open({ kind: 'settings' }) }}>
                <Icon name="gear" size={18} /><span>{t('hud.settings')}</span>
              </button>
            </div>
          )}
        </nav>
      )}

      {decorating && <Decorate ctx={ctx} apply={applyDeco} undo={undo} undoable={undoable} selected={selected} setSelected={setSelected} onDone={endDecorate} />}

      {panel?.kind === 'entry' && <EntrySheet ctx={ctx} post={panel.post} onClose={close} />}
      {panel?.kind === 'journal' && (
        <Journal ctx={ctx} onClose={close} {...(panel.archive ? { initialKind: panel.archive } : {})} />
      )}
      {panel?.kind === 'voice' && <VoiceSheet ctx={ctx} onClose={close} />}
      {panel?.kind === 'pet' && (
        <OwnerGhost
          ctx={ctx}
          onClose={close}
          onWrite={() => view?.pet.attend('desk', 15)}
          onReact={(r) => {
            // Gestures only make Boo react. They never change or send anything.
            view?.pet.set(r === 'greet' ? 'greet' : 'react')
            if (r === 'come') view?.pet.nudge()
          }}
          onDecorate={() => {
            setPanel(null)
            startDecorate()
          }}
        />
      )}
      {panel?.kind === 'computer' && <ComputerSheet onClose={close} onChoose={onComputer} />}
      {panel?.kind === 'living' && (
        <LivingSpace
          ctx={ctx}
          scene={panel.scene}
          onScene={(scene) => setPanel({ kind: 'living', scene })}
          onClose={close}
          onAtelier={() => { setPanel(null); openAtelier() }}
          onWebsite={() => {
            const slug = ctx.project.site.slug
            if (ctx.project.web.published) window.open(siteUrl(slug, savedServer()), '_blank', 'noopener')
            else setPreviewing('draft')
          }}
        />
      )}
      {panel?.kind === 'publishing' && <Website ctx={ctx} onClose={close} onPreview={() => setPreviewing('published')} />}
      {panel?.kind === 'door' && <DoorSheet ctx={ctx} onClose={close} onPreview={() => setPreviewing('published')} onAtelier={() => { setPanel(null); openAtelier() }} />}
      {panel?.kind === 'walk' && <WalkSheet ctx={ctx} onClose={close} />}
      {panel?.kind === 'move' && <MoveSheet ctx={ctx} onClose={close} />}
      {panel?.kind === 'settings' && (
        <Settings
          ctx={ctx}
          onClose={close}
          assist={assistAlways}
          setAssist={(v) => {
            setAssistAlways(v)
            try {
              localStorage.setItem(ASSIST_KEY, v ? '1' : '0')
            } catch {
              /* ignore */
            }
          }}
          flat={flat}
          setFlat={(v) => {
            setFlat(v)
            try {
              localStorage.setItem(FLAT_KEY, v ? '1' : '0')
            } catch {
              /* ignore */
            }
          }}
          journey={{ done: progressInfo(onboarding).done, total: progressInfo(onboarding).total }}
          onReplayGuide={() => updateOnboarding(replayJourney)}
          onRestartGuide={() => {
            // Start the arrival over. The home itself is untouched — only the guide's own memory resets.
            updateOnboarding(restartJourney)
            setArrival(true)
          }}
        />
      )}
      {panel?.kind === 'people' && <PeopleSheet ctx={ctx} heartDraft={heartLetter} startTab={panel.startTab} onClose={()=>{setHeartLetter(false);close()}} onUnread={setUnread} />}
      {panel?.kind === 'light' && <LightSheet ctx={ctx} onClose={close} />}
      {panel?.kind === 'moments' && <MomentStudio ctx={ctx} onClose={close} />}
      {previewing && <Preview project={ctx.project} design={previewing} onClose={() => setPreviewing(false)} />}
      {atelier && (
        <WebAtelier
          ctx={ctx}
          onClose={() => {
            setAtelier(false)
            if (location.hash === '#atelier') window.history.replaceState(null, '', location.pathname + location.search)
          }}
        />
      )}
    </div>
  )
}

/**
 * A refused house move becomes a sentence that says exactly what to put away.
 * The command never deletes the owner's things, so the message is the whole story.
 */
function houseReason(reason: string): string {
  if (!reason.startsWith('house-busy:')) return reason
  const [, target = 'cabin', rest = ''] = reason.split(':')
  const count = (k: string) => Number(rest.split(',').find((x) => x.startsWith(k))?.slice(k.length + 1) ?? 0)
  const house = target === 'villa' ? 'villa' : 'cabin'
  return t('house.busy', {
    house: t(`house.${house}` as Key),
    decor: maxDecorFor(house),
    extra: count('furniture'),
    keepsakes: count('keepsakes'),
  })
}

function DockBtn(props: { icon: IconName; label: string; onClick: () => void; text?: boolean; badge?: number }) {
  return (
    <button type="button" class={`dock-btn${props.text ? ' dock-text' : ''}`} onClick={props.onClick} aria-label={props.label} title={props.label}>
      <Icon name={props.icon} size={20} />
      {props.text && <span>{props.label}</span>}
      {!!props.badge && <span class="badge-count" aria-label={ta('mail.unread', { n: props.badge })}>{props.badge}</span>}
    </button>
  )
}

function LightSheet(props: { ctx: Ctx; onClose: () => void }) {
  const { ctx } = props
  const cur = ctx.project.room.light
  const icon: Record<(typeof LIGHTS)[number], IconName> = { auto: 'reset', day: 'sun', night: 'moon' }
  return (
    <Sheet title={t('light.title')} onClose={props.onClose}>
      <p class="muted small">{t('light.hint')}</p>
      <div class="choice-row">
        {LIGHTS.map((l) => (
          <button
            type="button"
            key={l}
            class={`chip ${cur === l ? 'selected' : ''}`}
            aria-pressed={cur === l}
            onClick={() => run(ctx, updateRoomSkin({ light: l }))}
          >
            <Icon name={icon[l]} size={18} /> {t(`light.${l}`)}
          </button>
        ))}
      </div>
    </Sheet>
  )
}

/** The same objects as plain cards, for devices without WebGL or when the owner turns 3D off. */
function FlatHome(props: { ctx: Ctx; onPick: (id: string) => void }) {
  const items: [string, IconName][] = [
    ['diary', 'pen'],
    ['computer', 'computer'],
    ['voice', 'phone'],
    ['shelf', 'book'],
    ['pet', 'ghost'],
    ['window', 'sun'],
    ['door', 'door'],
  ]
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div class="flat" ref={ref}>
      <p class="muted">{t('hud.flatHint')}</p>
      <div class="flat-grid">
        {items.map(([id, icon]) => (
          <button type="button" key={id} class="flat-card" onClick={() => props.onPick(id)}>
            <Icon name={icon} size={28} />
            <span>{t(`hot.${id}` as 'hot.diary')}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
