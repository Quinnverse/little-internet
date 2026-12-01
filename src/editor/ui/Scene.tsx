import { lookOf } from '../../core/look.ts'
import * as THREE from 'three'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Project } from '../../core/schema.ts'
import { preloadModels } from '../../room3d/models.ts'
import { RoomView, webglAvailable, type HomeData } from '../../room3d/view.ts'
import { onLangChange, t, type Key } from '../i18n.ts'
import { ta } from '../i18nAtelier.ts'
import { effectivePeriod } from '../../core/worldclock.ts'
import { petNameOf } from '../../core/pet.ts'
import { assetUrl } from './common.tsx'
import { iconSvg, type IconName } from './icons.tsx'

export const PRIMARY_HOTSPOTS = ['diary', 'computer', 'voice', 'pet', 'window', 'door', 'shelf','records','wall','calendar']

const HOT_ICON: Record<string, IconName> = {
  diary: 'pen',
  computer: 'computer',
  voice: 'phone',
  pet: 'ghost',
  window: 'sun',
  door: 'door',
  shelf: 'book',
  export: 'download',
  bell: 'door',
}

/** Turns a project (owner's full view, or a public projection) into what the 3D room needs. */
/** The newest public entry, for the little screen on the desk. */
function latestPost(p: Project): { title: string; date: string } | undefined {
  const posts = [...p.posts].filter((x) => x.visibility !== 'private').sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const post = posts[0]
  return post ? { title: post.title, date: post.createdAt.slice(0, 10) } : undefined
}

export function toHomeData(p: Project): HomeData {
  const r = p.room
  const posts = new Map(p.posts.map((x) => [x.id, x]))
  const welcome = !!r.welcomeRecordingId && p.recordings.some((x) => x.id === r.welcomeRecordingId && x.visibility === 'public')
  return {
    period:p.privateHome?.period, lampsOn:p.privateHome?.lampsOn,
    outfit:p.privateHome?.outfit, person:lookOf(p).person,
    pins:p.privateHome?.pins?.map(pin=>{const a=p.assets.find(a=>a.id===pin.assetId);return {...pin,url:a&&assetUrl(a)}}),
    sign:p.privateHome?.sign, lightTrigger:p.privateHome?.lightTrigger,
    siteTitle:p.site.title, latestPost:latestPost(p), showcase:p.site.showcase === true,
    house: r.house,
    wall: r.wall,
    floor: r.floor,
    light: r.light,
    decor: r.decor,
    memory: r.memory.map((m) => {
      const post = posts.get(m.postId)
      const cover = post?.imageIds[0] ? p.assets.find((a) => a.id === post.imageIds[0]) : undefined
      return {
        id: m.id,
        kind: m.kind,
        slot: m.slot,
        title: post?.title || '·',
        ...(cover ? { thumbUrl: assetUrl(cover) } : {}),
      }
    }),
    welcome,
    pet: { enabled: p.ghost.enabled, name: petNameOf(p), color: p.ghost.color },
  }
}

export function hotspotLabel(id: string, titles: Map<string, string>): string {
  if (id.startsWith('memory:')) return titles.get(id.slice(7)) ?? t('kind.book')
  // What each one is for, not just what it is called: the right wall was a row of objects nobody could name a use for.
  if (['records', 'wall', 'calendar'].includes(id))
    return ({ records: '放一张唱片 · Records', wall: '把画挂上去 · Album', calendar: '看看今天 · Calendar' })[id] ?? id
  return t(`hot.${id}` as Key)
}

export type SceneProps = {
  data: HomeData
  hotspots: string[]
  decorate: boolean
  selected: string | null
  /** Auto-rotate slowly (used behind the setup card). */
  drift?: boolean
  onPick: (id: string) => void
  onCell?: (x: number, z: number) => void
  onView?: (v: RoomView | null) => void
  /** A tap on furniture the owner cannot get to: say so softly instead of doing nothing. */
  onBlocked?: (id: string, why: 'blocked' | 'nowhere') => void
  /** First-run arrival: show the front of the house at night instead of the room. */
  entrance?: boolean
}

/** The 3D room with its DOM hotspots. Falls back to nothing when WebGL is unavailable. */
export function Scene(props: SceneProps) {
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<RoomView | null>(null)
  const latest = useRef(props)
  latest.current = props
  const [failed, setFailed] = useState(false)
  /** Why the room is not showing: a model problem, or the GPU context could not be restored. */
  const [problem, setProblem] = useState<null | 'load' | 'gpu'>(null)
  const [attempt, setAttempt] = useState(0)
  /** The room is built and on screen: until then a lit lantern says it is coming, instead of an empty box. */
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!host.current) return
    if (!webglAvailable()) {
      setFailed(true)
      props.onView?.(null)
      return
    }
    const titles = () => new Map(latest.current.data.memory.map((m) => [m.id, m.title]))
    let cancelled = false
    let cleanup = () => {}
    setProblem(null)
    setReady(false)
    // The Blender models are embedded; parsing them takes a moment, then the room is built once.
    // A failure here used to leave a blank screen forever: now it is reported and can be retried.
    void preloadModels().then(
      () => {
        if (cancelled || !host.current) return
        cleanup = mount(titles)
      },
      () => !cancelled && setProblem('load'),
    )
    return () => {
      cancelled = true
      cleanup()
    }
  }, [attempt])

  function mount(titles: () => Map<string, string>): () => void {
    let view: RoomView
    try {
      view = new RoomView({
        ownerAvatar: !!props.onCell || !!props.drift,
        container: host.current!,
        label: (id) => (props.entrance ? (id === 'bell' ? ta('arrive.open') : id === 'pet' ? latest.current.data.pet.name : '') : hotspotLabel(id, titles())),
        icon: (id) => iconSvg(HOT_ICON[id] ?? 'book', id.startsWith('memory:') ? 12 : 18),
        onPick: (id) => latest.current.onPick(id),
        onCell: (x, z) => latest.current.onCell?.(x, z),
        onBlocked: (id, why) => latest.current.onBlocked?.(id, why),
        hotspots: latest.current.hotspots,
        reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        onContextLost: () => setProblem('gpu'),
        onContextRestored: () => setProblem(null),
      })
    } catch {
      setFailed(true)
      props.onView?.(null)
      return () => {}
    }
    viewRef.current = view
    if (import.meta.env.DEV) (window as unknown as { __liView?: RoomView }).__liView = view
    view.setData(latest.current.data)
    if (props.entrance) {
      // The doorstep reads the same world clock as the room behind the door, so it is never night outside and afternoon inside.
      view.roomHour(effectivePeriod(latest.current.data.period, latest.current.data.light), true)
      view.showExterior(latest.current.data.house, latest.current.data.wall)
      // Start low and wide, then settle toward the door: the easing in the render loop makes it a slow dolly.
      view.jump(0.62, 1.42, 19, new THREE.Vector3(0, 1.3, -0.5))
      window.setTimeout(() => view.flyTo(0.22, 1.36, 11.5, new THREE.Vector3(0, 1.45, -0.2)), 120)
    } else if(props.onCell&&!props.drift)view.enterDoorway()
    view.setDecorMode(latest.current.decorate)
    props.onView?.(view)
    setReady(true)
    const off = onLangChange(() => view.refreshHotspots())
    let drift = 0
    if (props.drift) drift = window.setInterval(() => view.rotateBy(0.012), 60)
    return () => {
      off()
      window.clearInterval(drift)
      view.dispose()
      viewRef.current = null
      props.onView?.(null)
    }
  }

  useEffect(() => {
    viewRef.current?.setData(props.data)
  }, [props.data])
  useEffect(() => {
    viewRef.current?.setDecorMode(props.decorate)
  }, [props.decorate])
  useEffect(() => {
    viewRef.current?.select(props.selected)
  }, [props.selected, props.data])

  return (
    <div class="scene" ref={host} data-webgl={failed ? 'off' : 'on'} aria-label="3D home" role="presentation">
      {!ready && !problem && !failed && (
        <div class="gm-loading" role="status">
          <i class="gm-lantern" aria-hidden="true" />
          <span>{ta('scene.loading')}</span>
        </div>
      )}
      {problem && (
        <div class="scene-problem" role="alert">
          <p>{ta(problem === 'gpu' ? 'scene.gpu' : 'scene.load')}</p>
          <button type="button" class="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>{ta('scene.retry')}</button>
          <button type="button" class="btn" onClick={() => window.location.reload()}>{ta('scene.reload')}</button>
          <p class="muted small">{ta('scene.simple')}</p>
        </div>
      )}
    </div>
  )
}

export function sceneFailed(): boolean {
  return !webglAvailable()
}
