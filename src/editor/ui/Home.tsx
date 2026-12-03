import { prefetchVisionWhenIdle } from '../../perception/assets.ts'
import { FeatureDirectory, Tray, type NavGroup, type NavItem } from './Nav.tsx'
import { dayPart, formatClock, worldTimeOf } from '../../core/worldclock.ts'
import {stopAmbient, sfx} from './sfx.ts'
import {TOUR, WELCOME} from '../tourStops.ts'
import {petNameOf} from '../../core/pet.ts'
import {TapeShelf} from './TapeShelf.tsx'
import {assetUrl} from './common.tsx'
import {MemoryWall} from './MemoryWall.tsx'
import {ListeningRoom} from './ListeningRoom.tsx'
import {NightWindow} from './NightWindow.tsx'
import { FogGlass } from '../../gesture/FogGlass.tsx' // gesture: fog glass
import { GestureStrip, type HandCard } from './GestureStrip.tsx' // gesture: the hand, in the room
import { HeartKeepsake } from '../../gesture/HeartKeepsake.tsx' // gesture: heart keepsake
import {MomentPlayer, MomentStudio} from './MomentStudio.tsx'
import type { Moment } from '../../core/schema.ts'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { WelcomeBack } from './WelcomeBack.tsx'
import { LazyMirror } from './LazyMirror.tsx'
import { publicProjection } from '../../core/privacy.ts'
import type { Post, Project } from '../../core/schema.ts'
import type { RoomView } from '../../room3d/view.ts'
import {processPhoto} from '../images.ts'
import {randomId} from '../ids.ts'
import { addAsset,addPost,compose,moveDecor, setVisibility, updateSite, type Command } from '../commands.ts'
import { setLang, t, useLang } from '../i18n.ts'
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
import { guide } from '../guide.ts'
import { tg as tgg } from '../i18nGesture.ts' // gesture
import { hasKey, savedServer, siteStatus, siteUrl } from '../publish.ts'

import { Sheet } from './common.tsx'
import { RememberGame } from './RememberGame.tsx'
import { PEOPLE_ON, PeopleSheet } from './PeopleSheet.tsx'
import {CameraControl} from './CameraControl.tsx'
import { flushOutbox, inbox as fetchInbox } from '../people.ts'
import { GrowthHome, GrowthSheet, usePlantStage } from '../../growth/GrowthSheet.tsx' // growth

type Panel =
  | null
  | { kind:'sky'; letter?:{name:string;message:string} }
  | { kind: 'wall'|'records'|'calendar'|'desktop'|'cinema' }
  | { kind: 'entry'; post?: Post }
  | { kind: 'journal'; archive?: import('../../core/archive.ts').PostKind }
  | { kind: 'voice' }
  | { kind: 'pet' }
  | { kind: 'computer' }
  | { kind: 'publishing' }
  | { kind: 'door' }
  | { kind: 'gift' }
  | { kind:'moment'; edit?: Moment }
  | { kind:'moment-play'; moment: Moment }
  | { kind: 'walk' }
  | { kind: 'game' }
  | { kind: 'move' }
  | { kind: 'mirror' }
  | { kind: 'settings' }
  | { kind: 'light' }
  | { kind: 'fog' } // gesture: fog glass
  | { kind: 'heart' } // gesture: heart keepsake
  | { kind: 'people' }
  | { kind: 'garden' } // growth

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

export function Home(props: { ctx: Ctx; onGo?: (to: import('../../world/places.ts').PlaceId) => void; onMap?: () => void }) {
  useEffect(()=>{const quiet=()=>{if(document.hidden)stopAmbient()};document.addEventListener('visibilitychange',quiet);return ()=>{document.removeEventListener('visibilitychange',quiet);stopAmbient()}},[])
  const { ctx } = props
  const lang = useLang()
  // The room keeps its own clock. It is the cheapest thing that makes a still room feel inhabited,
  // and it means "dusk" is something that happens to you rather than a setting you operate.
  const [clock, setClock] = useState(() => new Date())
  // One answer to "what time is it in here", shared with the light and the window.
  const wt = worldTimeOf(ctx.project.privateHome?.period, ctx.project.room.light, clock)
  const [quietTitle, setQuietTitle] = useState(false)
  const [showHint, setShowHint] = useState(true)
  const [momentInvite, setMomentInvite] = useState<string | null>(null)
  // If today is a day someone prepared, the room says so once, quietly, and never again until tomorrow.
  const todayMoment = useMemo(() => (ctx.project.privateHome?.moments ?? []).find((m) => m.day === new Date().toISOString().slice(0, 10)), [ctx.project.privateHome?.moments])
  useEffect(() => {
    if (!todayMoment || localStorage.getItem('li-moment-seen:' + todayMoment.id)) return
    const t = window.setTimeout(() => setMomentInvite(todayMoment.id), 2200)
    return () => clearTimeout(t)
  }, [todayMoment])
  const zhUI = lang === 'zh'
  // One name for the ghost everywhere it speaks: the tour card, its bubble, the menu.
  const petName = petNameOf(ctx.project)
  useEffect(() => {
    const id = window.setInterval(() => setClock(new Date()), 20000)
    const a = window.setTimeout(() => setQuietTitle(true), 9000)
    const b = window.setTimeout(() => setShowHint(false), 14000)
    return () => {
      window.clearInterval(id)
      window.clearTimeout(a)
      window.clearTimeout(b)
    }
  }, [])
  const [panel, setPanel] = useState<Panel>(null)
  const [previewing, setPreviewing] = useState<false | 'published' | 'draft'>(false)
  const [atelier, setAtelier] = useState(() => typeof location !== 'undefined' && location.hash === '#atelier')
  const [decorating, setDecorating] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [view, setView] = useState<RoomView | null>(null)
  /** A short, quiet line when a tap cannot be answered (the way to a chair is blocked). */
  const [nudge, setNudge] = useState<string | null>(null)
  useEffect(() => {
    if (!nudge) return
    const h = setTimeout(() => setNudge(null), 2800)
    return () => clearTimeout(h)
  }, [nudge])
  // Once the room is up and the browser is idle, fetch the hand-tracking files so "Use camera" does not start
  // from zero. Skipped on data saver, slow or cellular connections. It only downloads; no camera is touched.
  const roomUp = view !== null
  useEffect(() => (roomUp ? prefetchVisionWhenIdle() : undefined), [roomUp])
  const [flat, setFlat] = useState(() => flatPref() || sceneFailed())
  // Quiet by default: names and markers show on hover/focus, or when the owner asks (Hints button or Settings).
  const [assistAlways, setAssistAlways] = useState(assistPref())
  const [inspect,setInspect]=useState(false)
  useEffect(()=>{if(view)view.inspect=inspect && !decorating},[inspect,view,decorating])
  const [immersed,setImmersed]=useState(false)
  const [tour,setTour]=useState(-1)
  const [tourList,setTourList]=useState(TOUR)
  // Only walk to what this room actually has: the screen comes and goes with the furniture.
  const startTour=(from=0,full=true)=>{
    // First time in the house the walk is just the welcome: one line, one tap on the window, then the hill.
    // The full walk (door, computer, Boo, diary) is still there under "Tour with Boo".
    if(!full){setTourList([WELCOME]);setTour(0);return}
    let list=TOUR
    try{const here=TOUR.filter((s)=>document.querySelector(`.hotspot[data-id="${s.id}"]`));if(here.length>=3)list=here}catch{}
    // A welcome first, then the walk. The door is the last thing taught here: leaving is the last thing you need.
    setTourList([WELCOME, ...list.filter((s)=>s.id!=='door'), ...list.filter((s)=>s.id==='door')]);setTour(Math.max(0,from))
  }
  const finishTour=()=>{setTour(-1);try{localStorage.setItem('boo-tour:'+ctx.project.site.slug,'1');localStorage.removeItem('boo-at:'+ctx.project.site.slug)}catch{};queueHillInvite()}
  // Boo's two invitations on a first day. Each is one card, can be waved away, and is never shown twice per home.
  const [invite,setInvite]=useState<null|'hill'|'site'>(null)
  const flag=(k:string)=>{try{return !!localStorage.getItem(k+':'+ctx.project.site.slug)}catch{return true}}
  const setFlag=(k:string)=>{try{localStorage.setItem(k+':'+ctx.project.site.slug,'1')}catch{}}
  const queueHillInvite=()=>{if(flag('boo-hill'))return;window.setTimeout(()=>setInvite((cur)=>cur??'hill'),1100)}
  // A star the owner kept and hung is the one thing worth asking about: "should it be on your page?"
  const starPost=useMemo(()=>ctx.project.posts.find((p)=>p.tags?.includes('star')&&p.visibility!=='public'&&ctx.project.room.memory.some((m)=>m.postId===p.id)),[ctx.project.posts,ctx.project.room.memory])
  useEffect(()=>{
    if(!view||tour>=0||invite||panel||!starPost||flag('boo-site'))return
    const t=window.setTimeout(()=>setInvite((cur)=>cur??'site'),2600)
    return()=>window.clearTimeout(t)
  },[view,tour,invite,!!panel,starPost?.id])
  useEffect(()=>{
    if(!invite||!view)return
    view.say(invite==='hill'?(lang==='zh'?'今晚的天很清。去山丘上画一颗星吧？':'The sky is clear tonight. Want to draw something on the hill?'):(lang==='zh'?'它已经挂在墙上了。也想放到你的网页上吗？':'It is on your wall now. Want it on your page too?'),8000)
    if(invite==='site')document.querySelector('.hotspot[data-id="computer"]')?.setAttribute('data-guide-on','1')
    return()=>{document.querySelector('.hotspot[data-id="computer"]')?.removeAttribute('data-guide-on')}
  },[invite,view,lang])
  const answerInvite=(yes:boolean)=>{
    const which=invite;setInvite(null)
    if(which==='hill'){setFlag('boo-hill');if(yes)props.onGo?.('hill')}
    if(which==='site'){
      setFlag('boo-site')
      if(yes&&starPost){const r=ctx.apply(setVisibility(starPost.id,'public'));if(r.ok)setPreviewing('draft')}
    }
  }
  // The visit is not a card with a Next button: Boo walks the room and waits for your hand at each thing.
  useEffect(()=>{
    if(!view||tour<0)return
    const s=tourList[tour]; if(!s)return
    // The welcome has nothing to zoom at: the first frame is the room itself. And the room only says the hand line —
    // the card above holds the full sentence, so the same paragraph never appears twice on screen.
    // Where the walk got to, so leaving the room and coming back does not start the welcome again.
    try{localStorage.setItem('boo-at:'+ctx.project.site.slug,String(tour))}catch{}
    const t=window.setTimeout(()=>{
      // Boo is in the first frame, not behind the sofa: on the welcome it comes to the rug, in front of you.
      if(s.id==='welcome'){view.resetView();view.pet.goTo('window')}else view.focus(s.id)
      view.say(lang==='zh'?(s.bubbleZh??s.doZh):(s.bubbleEn??s.doEn),9000)
    },420)
    return()=>window.clearTimeout(t)
  },[tour,view,lang])
  // First time in the house, Boo simply starts walking.
  useEffect(()=>{
    let seen=false, at=0
    try{seen=!!localStorage.getItem('boo-tour:'+ctx.project.site.slug);at=Number(localStorage.getItem('boo-at:'+ctx.project.site.slug))||0}catch{}
    if(seen||flatMode)return
    const t=window.setTimeout(()=>startTour(at,false),1500)
    return()=>window.clearTimeout(t)
  },[])
  // Nobody is made to do the welcome: left alone for a while, it steps aside and the invitation follows.
  useEffect(()=>{
    if(tour!==0||tourList.length!==1)return
    const t=window.setTimeout(finishTour,24000)
    return()=>window.clearTimeout(t)
  },[tour,tourList.length])
  const [toolsOpen,setToolsOpen]=useState(false)
  const [tray, setTray] = useState<NavGroup['id'] | null>(null)
  const [directory, setDirectory] = useState(false)
  const [date,setDate]=useState(''),[occasion,setOccasion]=useState('')
  async function keepRoomPhoto(){
    if(!view)return
    try{
      const blob=await (await fetch(view.capturePhoto(aspect))).blob()
      const asset={id:randomId(),...await processPhoto(new File([blob],'Room.jpg',{type:'image/jpeg'}))}
      run(ctx,compose(addAsset(asset),addPost({id:randomId(),title:lang==='zh'?'我眼里的家':'Home, from here',body:'',kind:'photo',imageIds:[asset.id],createdAt:new Date().toISOString()})),lang==='zh'?'已收入私人相册':'Saved to your private album')
    }catch{ctx.toast(lang==='zh'?'未能保存照片':'Could not save the photo','error')}
  }
  const [aspect,setAspect]=useState(1.5)
  const [peek, setPeek] = useState(false)
  // Letters: the server is contacted only after the owner has opened People once on this device.
  const [perceive,setPerceive]=useState(false)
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
  const plantNow = usePlantStage(ctx.project) // growth
  const data = useMemo(() => ({ ...toHomeData(ctx.project), plantStage: plantNow?.stage, plantSpecies: plantNow?.species }), [ctx.project, plantNow?.stage, plantNow?.species]) // growth
  const history = useRef<Project[]>([])
  const [undoable, setUndoable] = useState(0)

  /** Runs a decorate command and remembers the previous project so it can be undone. */
  const applyDeco = (cmd: Command): boolean => {
    const before = ctx.project
    const r = ctx.apply(cmd)
    if (!r.ok) {
      ctx.toast(r.reason, 'error')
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

  /** The panel comes out of the thing you touched, and goes back into it when you close it. */
  const panelFrom = (focus?: string) => {
    const root = document.documentElement
    root.classList.remove('sheet-to-object')
    if (!focus) {
      root.style.removeProperty('--panel-dx')
      root.style.removeProperty('--panel-dy')
      document.body.classList.remove('sheet-from-object')
      return
    }
    const el = document.querySelector(`.hotspot[data-id="${focus}"]`) as HTMLElement | null
    const r = el?.getBoundingClientRect()
    if (!r || !r.width) {
      document.body.classList.remove('sheet-from-object')
      return
    }
    // The sheet rests at the middle of the screen on a desktop and along the bottom on a phone.
    const narrow = window.innerWidth < 720
    const cx = window.innerWidth / 2
    const cy = narrow ? window.innerHeight - 120 : window.innerHeight / 2
    const dx = Math.round(Math.max(-520, Math.min(520, r.left + r.width / 2 - cx)))
    const dy = Math.round(Math.max(-520, Math.min(520, r.top + r.height / 2 - cy)))
    root.style.setProperty('--panel-dx', dx + 'px')
    root.style.setProperty('--panel-dy', dy + 'px')
    document.body.classList.add('sheet-from-object')
    window.setTimeout(() => document.body.classList.remove('sheet-from-object'), 460)
  }

  const close = () => {
    document.documentElement.classList.add('sheet-to-object')
    window.setTimeout(() => {
      document.documentElement.classList.remove('sheet-to-object')
      setPanel(null)
      view?.returnToRoom()
    }, 180)
  }

  const open = (p: Panel, focus?: string) => {
    if (focus){view?.rememberView();view?.focus(focus)}
    // Boo walks over to keep you company where you are working.
    const spot = focus && ({ diary: 'desk', computer: 'desk', voice: 'desk', shelf: 'shelf', window: 'window', door: 'door' } as Record<string, 'desk' | 'shelf' | 'window' | 'door'>)[focus]
    if (spot) view?.pet.attend(spot, 12)
    panelFrom(focus)
    setPanel(p)
  }

  // The quest card follows what you actually open, not what you click.
  useEffect(() => {
    switch (panel?.kind) {
      case 'light': return guide.complete('window')
      case 'entry': return guide.complete('diary')
      case 'pet': case 'people': return guide.complete('pet')
      case 'wall': return guide.complete('wall')
      case 'records': return guide.complete('records')
      case 'calendar': return guide.complete('calendar')
    }
  }, [panel?.kind])

  // Boo speaks the guide in the room itself. The card says what, the ghost says it in its own voice, over its own head.
  // A line that arrives before the room exists is held, not dropped: the first frame of the room should already speak.
  const pendingSay = useRef<string | null>(null)
  useEffect(() => {
    const onSay = (e: Event) => {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text
      if (!text) return
      if (view) view.say(text)
      else pendingSay.current = text
    }
    window.addEventListener('li-guide-say', onSay)
    return () => window.removeEventListener('li-guide-say', onSay)
  }, [view])
  useEffect(() => {
    if (!view || !pendingSay.current) return
    view.say(pendingSay.current)
    pendingSay.current = null
  }, [view])

  const onPick = (id: string) => {
    // On the first walk, the thing you tapped answers before anything opens.
    const stop = tour >= 0 ? tourList[tour] : null
    if (stop) {
      if (id !== (stop.answersTo ?? stop.id)) {
        view?.say(lang === 'zh' ? '先看这个——' + stop.doZh : stop.doEn)
        return
      }
      if (stop.act === 'door') { view?.setDoorOpen(true); window.setTimeout(() => view?.setDoorOpen(false), 1100) }
      if (stop.act === 'lights') view?.replayLights()
      if (stop.act === 'boo') view?.pet.nudge()
      if (stop.sfx) sfx(stop.sfx)
      view?.say(lang === 'zh' ? stop.praiseZh : stop.praiseEn, 4200)
      const last = tour + 1 >= tourList.length
      window.setTimeout(() => (last ? finishTour() : setTour(tour + 1)), last ? 3000 : 2400)
      if (stop.quiet) return
    }
    view?.pet.nudge()
    if (decorating) {
      if (id.startsWith('decor:') || id.startsWith('memory:')) setSelected(id === selected ? null : id)
      return
    }
    if (id.startsWith('memory:')) {
      const m = ctx.project.room.memory.find((x) => x.id === id.slice(7))
      const post = m && ctx.project.posts.find((x) => x.id === m.postId)
      if (post) open({ kind: 'entry', post }, id)
      return
    }
    // growth: tapping the plant in the room opens the garden when a plant has been planted
    if (id.startsWith('decor:') && ctx.project.privateHome?.growth?.plants.length && id === 'decor:' + ctx.project.room.decor.find((d) => d.kind === 'plant')?.id) return open({ kind: 'garden' })
    switch (id) {
      case 'light-sign':view?.replayLights();return
      case 'diary':
        return open({ kind: 'entry' }, 'diary')
      case 'computer':
        return open({kind:'desktop'},'computer')
      case 'export':
        return open({ kind: 'move' }, 'export')
      case 'voice':
        return open({ kind: 'voice' }, 'voice')
      case 'pet':
        if (unread) return open({kind:'people'}, 'pet')
        return open({ kind: 'pet' }, 'pet')
      case 'shelf':
        // The shelf is where reading notes live; the Journal button opens the whole archive.
        return open({ kind: 'journal', archive: 'reading' }, 'shelf')
      case 'records':case 'wall':case 'calendar':return open({kind:id},id)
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
      case 'decorate':
        setPanel(null)
        return setAtelier(true)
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

  /** Where everything lives. The dock shows four of these; the directory lists all of them. */
  const goto = (fn: () => void) => () => {
    setTray(null)
    setDirectory(false)
    fn()
  }
  const navGroups: NavGroup[] = [
    {
      id: 'home', icon: 'home', en: 'Home', zh: '家园',
      items: [
        { id: 'write', icon: 'pen', en: 'Write a page', zh: '写一页', hintEn: 'Diary, notes, anything you want to keep', hintZh: '日记、便签、想留住的事', run: goto(() => onPick('diary')) },
        { id: 'letters', icon: 'mail', en: 'Letters', zh: '信箱', hintEn: 'Friends, letters and hearts', hintZh: '好友、信件和爱心', badge: unread, run: goto(() => open({ kind: 'people' })) },
        { id: 'voice', icon: 'phone', en: 'Answering machine', zh: '答录机', hintEn: 'Leave or play a voice message', hintZh: '留一段话，或听一听', run: goto(() => onPick('voice')) },
        { id: 'boo', icon: 'ghost', en: 'Boo', zh: 'Boo', hintEn: 'Ask Boo about your days', hintZh: '和 Boo 聊聊你的日子', run: goto(() => onPick('pet')) },
        { id: 'sky', icon: 'moon', en: 'Night window', zh: '窗外夜空', hintEn: 'Draw starlight and let off fireworks', hintZh: '画星光、放烟花', run: goto(() => open({ kind: 'sky' })) },
        { id: 'room', icon: 'reset', en: 'Back to the room', zh: '回到房间', hintEn: 'Close everything and look at the whole room', hintZh: '合上一切，看看整间屋子', run: goto(() => { setPanel(null); view?.resetView() }) },
      ],
    },
    {
      id: 'decorate', icon: 'sofa', en: 'Decorate', zh: '布置',
      items: [
        { id: 'room-deco', icon: 'sofa', en: 'Rearrange the room', zh: '布置房间', hintEn: 'Furniture, walls, floors and light', hintZh: '家具、墙面、地板和灯光', run: goto(startDecorate) },
        { id: 'mirror', icon: 'ghost', en: 'Hall mirror', zh: '玄关镜', hintEn: 'Choose who you look like', hintZh: '选一个你想成为的样子', run: goto(() => open({ kind: 'mirror' })) },
        { id: 'atelier', icon: 'palette', en: 'Website atelier', zh: '网站工坊', hintEn: 'Design your personal website', hintZh: '装修你的个人网站', run: goto(() => setAtelier(true)) },
        { id: 'wall-deco', icon: 'photo', en: 'Photo wall', zh: '照片墙', hintEn: 'Pin photos, notes and keepsakes', hintZh: '钉上照片、便签和纪念物', run: goto(() => open({ kind: 'wall' })) },
      ],
    },
    {
      id: 'bag', icon: 'suitcase', en: 'Bag', zh: '背包',
      items: [
        { id: 'journal', icon: 'book', en: 'Journal', zh: '生活记录', hintEn: 'Everything you have written, searchable', hintZh: '你写过的一切，可以搜索', run: goto(() => open({ kind: 'journal' })) },
        { id: 'album', icon: 'photo', en: 'Photo album', zh: '相册', hintEn: 'Your photos', hintZh: '你的照片', run: goto(() => open({ kind: 'wall' })) },
        { id: 'records', icon: 'play', en: 'Records', zh: '唱片', hintEn: 'Put a record on the player', hintZh: '放一张唱片', run: goto(() => open({ kind: 'records' })) },
        { id: 'tapes', icon: 'cassette', en: 'Tapes', zh: '录像带', hintEn: 'Videos you keep', hintZh: '你收藏的视频', run: goto(() => open({ kind: 'cinema' })) },
        { id: 'calendar', icon: 'note', en: 'Calendar and moments', zh: '日历与时刻', hintEn: 'Days worth keeping, and ceremonies for them', hintZh: '值得记住的日子，和为它们准备的仪式', run: goto(() => open({ kind: 'calendar' })) },
        { id: 'garden', icon: 'plant', en: 'Little garden', zh: '小花园', hintEn: 'Plant a seed, find something small each day', hintZh: '种一颗种子，每天找到一点小东西', run: goto(() => open({ kind: 'garden' })) }, // growth
        { id: 'game', icon: 'star', en: 'Remember When', zh: '还记得吗', hintEn: 'A small game made from your own entries', hintZh: '用你自己的记录玩的小游戏', run: goto(() => open({ kind: 'game' })) },
      ],
    },
    {
      id: 'world', icon: 'globe', en: 'World', zh: '世界',
      items: [
        { id: 'outside', icon: 'door', en: 'Step outside', zh: '出门', hintEn: 'Your yard, then the plaza and the places beyond', hintZh: '先是小院，再是广场和更远的地方', run: goto(() => props.onGo?.('yard')) },
        { id: 'map', icon: 'globe', en: 'World map', zh: '世界地图', hintEn: 'Every place, and who is in it right now', hintZh: '所有地方，以及此刻谁在那里', run: goto(() => props.onMap?.()) },
        { id: 'website', icon: 'computer', en: 'My website', zh: '我的网站', hintEn: 'Visit, publish, or take it down', hintZh: '访问、发布或撤下', run: goto(() => open({ kind: 'computer' })) },
        { id: 'neighbours', icon: 'link', en: 'Neighbours', zh: '邻居', hintEn: 'Walk the webring to other homes', hintZh: '沿着 Webring 去别人的家', run: goto(() => open({ kind: 'walk' })) },
        { id: 'door', icon: 'door', en: 'The front door', zh: '前门', hintEn: 'Who can come in, and closing the door', hintZh: '谁可以进来，以及关上门', run: goto(() => onPick('door')) },
        { id: 'move', icon: 'download', en: 'Move my home', zh: '带走我的家', hintEn: 'Download your website or a private backup', hintZh: '下载网站或私人备份', run: goto(() => open({ kind: 'move' })) },
        { id: 'settings', icon: 'gear', en: 'Settings', zh: '设置', hintEn: 'Light, name, Boo, this device', hintZh: '灯光、门牌、Boo、本机', run: goto(() => open({ kind: 'settings' })) },
        { id: 'tour', icon: 'eye', en: 'Start the day again', zh: '重新来一遍小事', hintEn: 'Reset today\'s little list in the corner', hintZh: '把角落里的「今日的小事」重新开始', run: goto(() => guide.reset()) },
      ],
    },
  ]
  const handCards: HandCard[] = [
    { id: 'write', icon: 'pen', en: 'Write on the fog', zh: '在雾上写字', hintEn: 'One finger on the glass; it fogs over again slowly', hintZh: '一根手指在玻璃上写，雾气会慢慢回来', preview: 'write', run: () => open({ kind: 'fog' }, 'window') },
    { id: 'star', icon: 'star', en: 'Draw a sky', zh: '画一片星空', hintEn: 'Draw starlight from the window, keep the piece you like', hintZh: '在窗外画星光，喜欢的可以留住', preview: 'star', run: () => open({ kind: 'sky' }) },
    { id: 'heart', icon: 'moon', en: 'Fold a heart', zh: '折一颗心', hintEn: 'Sketch a heart in the air and send it to someone', hintZh: '在半空画一颗心，寄给某个人', preview: 'heart', run: () => setPanel({ kind: 'heart' }) },
  ]

  const trayGroup = navGroups.find((g) => g.id === tray) ?? null

  const flatMode = flat || !!(view === null && sceneFailed())

  return (
    <div class={`home${assistAlways || peek ? ' assist' : ''}${decorating ? ' is-decorating' : ''}`}>
      {flatMode ? (
        <FlatHome ctx={ctx} onPick={onPick} />
      ) : (
        <Scene
          data={data}
          hotspots={inspect?[]:PRIMARY_HOTSPOTS}
          decorate={decorating}
          selected={selected}
          onPick={onPick}
          onCell={onCell}
          onView={setView}
          onBlocked={(_id, why) => setNudge(t(why === 'blocked' ? 'room.blocked' : 'room.nowhere'))}
        />
      )}
      {nudge && !panel && <p class="room-nudge" role="status">{nudge}</p>}
      {/* The hand is part of the room, not a menu you have to find: three cards that open on press. */}
      {!panel && !decorating && !immersed && !perceive && (
        <GestureStrip zh={lang === 'zh'} cards={handCards} />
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
      {momentInvite && !panel && <button class="moment-invite" onClick={() => { const m = ctx.project.privateHome?.moments?.find((x) => x.id === momentInvite); try { localStorage.setItem('li-moment-seen:' + momentInvite, '1') } catch {} setMomentInvite(null); if (m) setPanel({ kind: 'moment-play', moment: m }) }}><span class="gi-k">today</span><b>{lang==='zh'?'有人为今天准备了一点东西':'Someone prepared something for today'}</b><span class="gi-a">{lang==='zh'?'去看看':'see it'} →</span></button>}
      {!!unread&&!panel&&!decorating&&!immersed&&<button class="letter-at-door" onClick={()=>onPick('pet')}>✉ {lang==='zh'?'接过 Boo 的信':'Take the letter from Boo'}</button>}
      {tour>=0 && !panel && !immersed && !perceive && tourList[tour] && <aside class="boo-tour" role="region" aria-label="Boo">
        <div class="bt-who">{tourList.length>1&&<span class="bt-dots">{tourList.map((_,i)=><i class={i<=tour?'on':''}/>)}</span>}<span class="bt-name">{petName}</span></div>
        <p class="bt-line">{(lang==='zh'?tourList[tour].zh:tourList[tour].en).replace(/\bBoo\b/g, petName)}</p>
        <p class="bt-do">{lang==='zh'?tourList[tour].doZh:tourList[tour].doEn}</p>
        <button class="bt-skip" onClick={finishTour}>{lang==='zh'?'我自己逛':'I’ll look around'}</button>
      </aside>}
      {invite && tour<0 && !panel && !immersed && !perceive && !decorating && <aside class="boo-tour boo-invite" role="region" aria-label="Boo" data-testid={`boo-invite-${invite}`}>
        <div class="bt-who"><span class="bt-name">{petName}</span></div>
        <p class="bt-line">{invite==='hill'
          ?(lang==='zh'?'今晚的天很清。去山丘上画一颗星吧？画好了，我帮你带回家。':'The sky is clear tonight. Want to draw something on the hill? Keep it, and I will carry it home.')
          :(lang==='zh'?'那颗星已经挂在墙上了。也想放到你的网页上吗？只有你点头它才会出现，发布前谁也看不到。':'That star is on your wall now. Want it on your page too? It only appears if you say so, and nobody sees it until you publish.')}</p>
        <div class="bi-actions">
          <button class="btn btn-primary btn-small" data-testid="boo-invite-yes" onClick={()=>answerInvite(true)}>{invite==='hill'?(lang==='zh'?'带我去星空山丘':'Take me to Star Hill'):(lang==='zh'?'放到我的网页上':'Show it on my page')}</button>
          <button class="btn btn-small" data-testid="boo-invite-no" onClick={()=>answerInvite(false)}>{invite==='hill'?(lang==='zh'?'以后再说':'Later'):(lang==='zh'?'先不了':'Not now')}</button>
        </div>
      </aside>}
      <header class="hud-top">
        <div class="hud-scrim" aria-hidden="true"/>
        <div class={`home-title${quietTitle ? ' is-quiet' : ''}`} hidden={immersed}>
          <h1>{ctx.project.site.title}</h1>
          {ctx.project.site.tagline && <p>{ctx.project.site.tagline}</p>}
        </div>
        <div class="hud-actions">
          <button class="round" aria-expanded={toolsOpen} aria-label={lang==='zh'?'家园菜单':'Home menu'} onClick={()=>setToolsOpen(!toolsOpen)}>☰</button>
          {toolsOpen&&<><button class="chip" onClick={()=>{startTour();setToolsOpen(false)}}>{lang==='zh'?`跟 ${petName} 逛逛`:`Tour with ${petName}`}</button>
          <button class="chip" onClick={()=>{setDirectory(true);setToolsOpen(false)}}>{lang==='zh'?'全部功能':'All features'}</button>
          <button class="chip" onClick={()=>view?.showResident()}>{lang==='zh'?'找到小人':'Find resident'}</button>
          {!flatMode && <button class="chip" aria-pressed={inspect} onClick={()=>setInspect(!inspect)}>{lang==='zh'?'观察家具':'Inspect furniture'}</button>}
          {!flatMode && <button class="chip" onClick={()=>view?.rotateBy(-Math.PI / 4)}>{lang==='zh'?'向左转':'Turn left'}</button>}
          {!flatMode && <button class="chip" onClick={()=>view?.rotateBy(Math.PI / 4)}>{lang==='zh'?'向右转':'Turn right'}</button>}
          <button class="round" aria-label={lang==='zh'?'切换沉浸模式':'Toggle immersive view'} aria-pressed={immersed} onClick={()=>setImmersed(!immersed)}>{immersed?'↩':'⛶'}</button>
          <button class="round" aria-label="Boo perception" aria-pressed={perceive} onClick={()=>setPerceive(!perceive)}><Icon name="eye" size={18}/></button>
          <button type="button" class="round" onClick={toggleLang} aria-label={t('hud.lang')} title={t('hud.lang')}>
            <Icon name="globe" size={18} /><span class="lang-text">{lang === 'en' ? '中文' : 'EN'}</span>
          </button>
        </>}</div>
      </header>

      {showHint && !decorating && !flatMode && <p class="hud-hint">{t('hud.hint')}</p>}

      {!decorating && !immersed && (
        <>
        <div class="hud-clock" aria-label={zhUI ? '屋里现在的时间' : 'Time in the room'}>
          <span class="dial" aria-hidden="true"><i style={{ transform: `rotate(${(wt.hour % 12) * 30 + wt.minute * 0.5}deg)` }} /></span>
          <b>{formatClock(wt)}</b>
          <span>{dayPart(wt.hour, zhUI)}</span>
        </div>
        <nav class="dock dock-four" aria-label={zhUI ? '主要入口' : 'Main places'}>
          {navGroups.map((g) => {
            const badge = g.items.reduce((n, it) => n + (it.badge ?? 0), 0)
            return (
              <button key={g.id} type="button" class={`dock-btn dock-place${tray === g.id ? ' is-on' : ''}`} aria-haspopup="menu" aria-expanded={tray === g.id} onClick={() => { setPanel(null); setTray(tray === g.id ? null : g.id) }}>
                <Icon name={g.icon} size={20} />
                <span>{zhUI ? g.zh : g.en}</span>
                {!!badge && <span class="badge-count" aria-label={ta('mail.unread', { n: badge })}>{badge}</span>}
              </button>
            )
          })}
        </nav>
        {trayGroup && <Tray group={trayGroup} zh={zhUI} onPick={(i: NavItem) => i.run()} onClose={() => setTray(null)} onDirectory={() => { setTray(null); setDirectory(true) }} />}
        {directory && <FeatureDirectory groups={navGroups} zh={zhUI} onPick={(i: NavItem) => i.run()} onClose={() => setDirectory(false)} />}
        </>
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
      {panel?.kind === 'publishing' && <Website ctx={ctx} onClose={close} onPreview={() => setPreviewing('published')} />}
      {panel?.kind === 'door' && <DoorSheet ctx={ctx} onClose={close} onPreview={() => setPreviewing('published')} onAtelier={() => { setPanel(null); setAtelier(true) }} />}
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
        />
      )}
      {panel?.kind === 'people' && <PeopleSheet ctx={ctx} heartDraft={heartLetter} onClose={()=>{setHeartLetter(false);close()}} onUnread={setUnread} />}
      {panel?.kind==='light'&&<Sheet title={lang==='zh'?'窗边':'By the window'} onClose={close}><div class="choice-row">{(['morning','afternoon','dusk','midnight','auto'] as const).map((v,i)=><button onClick={()=>{ctx.apply(p=>({...p,room:{...p.room,light:v==='auto'?'auto':v==='midnight'?'night':'day'},privateHome:{...p.privateHome,period:v}}))}}>{lang==='zh'?['清晨','午后','黄昏','深夜','当地时间'][i]:v}</button>)}<button aria-pressed={ctx.project.privateHome?.lampsOn??true} onClick={()=>ctx.apply(p=>({...p,privateHome:{...p.privateHome,lampsOn:!(p.privateHome?.lampsOn??true)}}))}>{lang==='zh'?'开关灯':'Switch lamps'}</button><button onClick={()=>setPanel({kind:'sky'})}>{lang==='zh'?'去看星星':'Step outside'}</button>{/* gesture: fog glass */}<button data-testid="fog-open" onClick={()=>open({kind:'fog'},'window')}>{tgg('fog.open')}</button><button data-testid="heart-open" onClick={()=>setPanel({kind:'heart'})}>{tgg('heart.open')}</button></div></Sheet>}
      {/* gesture: heart keepsake */}{panel?.kind==='heart'&&<HeartKeepsake ctx={ctx} onClose={close} onSend={()=>{setHeartLetter(true);setPanel({kind:'people'})}}/>}
      {/* gesture: fog glass */}{panel?.kind==='fog'&&<FogGlass ctx={ctx} onClose={close} backdrop={()=>view?view.capturePhoto(Math.max(.5,Math.min(2.4,window.innerWidth/Math.max(1,window.innerHeight)))):null}/>}
      <ListeningRoom ctx={ctx} open={panel?.kind==='records'} close={close} playing={v=>{if(view)view.recordPlaying=v}}/>
      {panel?.kind==='wall'&&<MemoryWall ctx={ctx} close={close} openLetter={letter=>{view?.focus('window');setPanel({kind:'sky',letter})}}/>}
      {panel?.kind==='sky'&&<NightWindow ctx={ctx} close={close} letter={panel.letter} onSendHeart={()=>{setHeartLetter(true);setPanel({kind:'people'})}}/>}
      {panel?.kind==='desktop'&&<Sheet title="Little Internet OS" skin="device" onClose={close}><div class="crt-bezel"><div class="crt-status"><span>Little Internet OS</span><time>{new Date().toLocaleDateString(lang)}</time></div><div class="crt-desktop" style={ctx.project.assets.some(a=>a.id===ctx.project.privateHome?.paper)?{backgroundImage:'url('+assetUrl(ctx.project.assets.find(a=>a.id===ctx.project.privateHome?.paper)!)+')',backgroundSize:'cover'}:{}}>
        <button onClick={()=>{setPanel(null);setPreviewing(ctx.project.web.published?'published':'draft')}}><Icon name="computer"/>{lang==='zh'?'我的网站':'My Website'}</button>
        <button onClick={()=>{setPanel(null);setAtelier(true)}}><Icon name="palette"/>{lang==='zh'?'网站工坊':'Website Atelier'}</button>
        {([['cinema','Movie Collection','录像带','cassette'],['calendar','Calendar','日历','note'],['journal','Memories','记忆','book'],['wall','Photo Album','相册','photo'],['records','Record Shelf','唱片架','shelf'],['sky','Night Window','夜空','moon'],['walk','Internet Neighbors','邻居','link'],['settings','Settings','设置','gear'],['game','Remember When','还记得吗','star']] as const).map(([kind,label,cn,icon])=><button onClick={()=>setPanel({kind})}><Icon name={icon}/>{lang==='zh'?cn:label}</button>)}</div><div class="crt-hardware" aria-hidden="true"><i/><b/></div></div><label>▧ {lang==='zh'?'桌面壁纸':'Wallpaper'} <select value={ctx.project.privateHome?.paper??''} onChange={e=>{const id=e.currentTarget.value;ctx.apply(p=>({...p,privateHome:{...p.privateHome,paper:id||undefined}}))}}><option value="">—</option>{ctx.project.posts.flatMap(post=>post.imageIds.map((id,i)=><option value={id}>{post.title} · {i+1}</option>))}</select></label></Sheet>}
      {panel?.kind==='cinema'&&<TapeShelf ctx={ctx} close={close}/>}
      {panel?.kind==='game'&&<RememberGame ctx={ctx} close={close} openPost={(id)=>{const post=ctx.project.posts.find(x=>x.id===id);if(post)open({kind:'entry',post},id)}}/>}
      {panel?.kind==='calendar'&&<Sheet title={lang==='zh'?'值得记住的日子':'Days worth keeping'} skin="paper" onClose={close}>
        <form class="cal-form" onSubmit={e=>{e.preventDefault();const r=ctx.apply(p=>({...p,privateHome:{...p.privateHome,dates:[...(p.privateHome?.dates??[]),{id:'d'+crypto.randomUUID().replaceAll('-','').slice(0,12),day:date,name:occasion.trim()}]}}));if(r.ok)setOccasion('');else ctx.toast(r.reason,'error')}}><input required type="date" value={date} onInput={e=>setDate(e.currentTarget.value)}/><input required maxLength={100} value={occasion} placeholder={lang==='zh'?'这一天有什么特别？':'What is special about this day?'} onInput={e=>setOccasion(e.currentTarget.value)}/><button>＋</button></form>
        <div class="cal-moments">
          <button class="cal-new" onClick={()=>setPanel({kind:'moment'})}><Icon name="mail"/>{lang==='zh'?'为某一天准备一个时刻':'Prepare a moment for a day'}</button>
          {[...(ctx.project.privateHome?.moments??[])].sort((a,b)=>a.day.localeCompare(b.day)).map(m=>(
            <button key={m.id} class="cal-moment" onClick={()=>setPanel({kind:'moment-play',moment:m})}>
              <span class="cal-m-k">{({birthday:'🎂',anniversary:'✿',graduation:'✦',reunion:'⌂',thanks:'✉',farewell:'☾',blessing:'✶'})[m.kind]}</span>
              <span class="cal-m-t">{m.day} · {m.to||momentLabel(m.kind)}<em>{m.message.slice(0,40)}{m.message.length>40?'…':''}</em></span>
              <span class="cal-m-play">▶</span>
            </button>))}
        </div>
        <ul class="cal-days">{[...(ctx.project.privateHome?.dates??[])].sort((a,b)=>a.day.localeCompare(b.day)).map(d=><li>{d.day} · {d.name} <button aria-label={lang==='zh'?'删除':'Remove'} onClick={()=>ctx.apply(p=>({...p,privateHome:{...p.privateHome,dates:p.privateHome?.dates?.filter(x=>x.id!==d.id)}}))}>×</button></li>)}</ul>
      </Sheet>}
      {panel?.kind==='moment'&&<MomentStudio ctx={ctx} edit={panel.edit} close={close} onPlay={m=>setPanel({kind:'moment-play',moment:m})}/>}
      {panel?.kind==='moment-play'&&<MomentPlayer moment={panel.moment} ctx={ctx} close={close} onKeep={()=>{ctx.toast(lang==='zh'?'已经留在日历上了':'Kept on your calendar')}}/>}
      {immersed&&view&&<div class="photo-tools"><select aria-label="Photo aspect ratio" value={aspect} onChange={e=>setAspect(+e.currentTarget.value)}><option value="1">1∶1</option><option value="1.5">3∶2</option><option value={16/9}>16∶9</option></select><button onClick={()=>{const a=document.createElement('a');a.download='little-internet-home.jpg';a.href=view.capturePhoto(aspect);a.click()}}>{lang==='zh'?'保存照片':'Download photo'}</button><button onClick={keepRoomPhoto}>{lang==='zh'?'收入相册':'Keep in album'}</button></div>}
      {!panel&&<WelcomeBack ctx={ctx}/>}
      <GrowthHome ctx={ctx} hidden={!!panel}/>{/* growth */}
      {panel?.kind==='garden'&&<GrowthSheet ctx={ctx} close={close}/>}{/* growth */}
      {panel?.kind==='mirror'&&<LazyMirror ctx={ctx} onClose={close}/>}
      {previewing && <Preview direct onDecorate={()=>{setPreviewing(false);setAtelier(true)}} project={ctx.project} design={previewing} onClose={() => setPreviewing(false)} />}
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

const momentLabel=(k:Moment['kind'])=>({birthday:'生日',anniversary:'纪念日',graduation:'毕业',reunion:'重逢',thanks:'感谢',farewell:'告别',blessing:'祝福'})[k]


/** The same objects as plain cards, for devices without WebGL or when the owner turns 3D off. */
function FlatHome(props: { ctx: Ctx; onPick: (id: string) => void }) {
  const items: [string, IconName][] = [
    ['diary', 'pen'],
    ['computer', 'computer'],
    ['voice', 'phone'],
    ['shelf', 'book'],['wall','book'],['records','phone'],['calendar','book'],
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
            <span>{({wall:'照片墙 · Album',records:'唱片机 · Records',calendar:'日历 · Calendar'})[id]??t(`hot.${id}` as 'hot.diary')}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
