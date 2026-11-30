import { useEffect, useRef, useState } from 'preact/hooks'
import { idbGet, idbSet } from '../idb.ts'
import { addPost, updatePost } from '../commands.ts'
import { randomId } from '../ids.ts'
import { Sheet, run, assetUrl, type Ctx } from './common.tsx'
import { Icon } from './icons.tsx'

/** The frames the big screen can be built in. The clip is never cropped: it sits inside the frame. */
const FRAMES = [
  { id: 'reel', zh: '原片', en: 'As shot', ratio: 0 },
  { id: 'wide', zh: '宽银幕', en: 'Wide', ratio: 16 / 9 },
  { id: 'square', zh: '方屏', en: 'Square', ratio: 1 },
  { id: 'tall', zh: '竖屏', en: 'Tall', ratio: 3 / 4 },
] as const

export function TapeShelf({ ctx, close }: { ctx: Ctx; close: () => void }) {
  const p = ctx.project, zh = p.site.lang === 'zh'
  const rows = p.posts.filter((x) => x.kind === 'collection' && x.tags.includes('cinema'))
  const [selected, select] = useState(''), [title, setTitle] = useState(''), [body, setBody] = useState(''), [cover, setCover] = useState(''), [date, setDate] = useState(''), [source, setSource] = useState('')
  // What the clip actually is, and what frame the screen is built in. A phone clip is tall; a film is wide.
  const [shot, setShot] = useState(0)
  const [frame, setFrame] = useState<(typeof FRAMES)[number]['id']>('reel')
  const [big, setBig] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const row = rows.find((x) => x.id === selected), key = 'tape:' + (p.privateHome?.libraryId ?? p.site.slug) + ':' + selected
  useEffect(() => { let valid = true, url = ''; setSource(''); setShot(0); if (selected) void idbGet<File>(key).then((f) => { if (valid && f) { url = URL.createObjectURL(f); setSource(url) } }); return () => { valid = false; if (url) URL.revokeObjectURL(url) } }, [key])
  useEffect(() => () => { if (source) URL.revokeObjectURL(source) }, [source])
  function choose(id: string) { const v = rows.find((x) => x.id === id); select(id); setTitle(v?.title ?? ''); setBody(v?.body ?? ''); setCover(v?.imageIds[0] ?? ''); setDate(v?.fields.where ?? '') }
  function save() {
    const id = row?.id ?? randomId(), values = { title, body, fields: { where: date }, imageIds: cover ? [cover] : [] }
    if (run(ctx, row ? updatePost(id, values) : addPost({ id, ...values, createdAt: new Date().toISOString(), kind: 'collection', tags: ['cinema'] }))) select(id)
  }
  const chosen = FRAMES.find((f) => f.id === frame)!
  const ratio = frame === 'reel' ? (shot || 16 / 9) : chosen.ratio
  const toggleBig = async () => {
    const el = stage.current
    if (!el) return
    try {
      if (!document.fullscreenElement) { await el.requestFullscreen(); setBig(true) }
      else { await document.exitFullscreen(); setBig(false) }
    } catch { setBig((v) => !v) }
  }
  return (
    <Sheet wide title={zh ? '录像带柜' : 'Video library'} onClose={close}>
      <div class="tape-shelf">{rows.map((r) => <button class="tape" onClick={() => choose(r.id)}>{r.title}</button>)}<button onClick={() => choose('')}>＋</button></div>

      {source && (
        <div class="tape-screen">
          <div class="tape-stage" ref={stage} data-ratio={frame} style={{ ['--frame' as string]: String(ratio || 16 / 9) }}>
            <video
              class="tape-video"
              key={source}
              controls
              playsInline
              src={source}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget
                if (v.videoWidth && v.videoHeight) setShot(v.videoWidth / v.videoHeight)
              }}
              onError={() => ctx.toast(zh ? '这个文件无法播放' : 'Unsupported video', 'error')}
            />
            <span class="tape-glow" aria-hidden="true" />
          </div>
          <div class="tape-frame-row" role="group" aria-label={zh ? '屏幕画幅' : 'Screen shape'}>
            {FRAMES.map((f) => (
              <button key={f.id} type="button" class={'chip' + (frame === f.id ? ' selected' : '')} aria-pressed={frame === f.id} onClick={() => setFrame(f.id)}>
                {zh ? f.zh : f.en}
              </button>
            ))}
            <button type="button" class="chip tape-big" onClick={() => void toggleBig()} aria-pressed={big}>
              <Icon name="play" size={13} /> {zh ? '大屏' : 'Big screen'}
            </button>
          </div>
          <p class="muted small tape-note">
            {zh
              ? shot
                ? `这一段是 ${shot >= 1 ? '横' : '竖'}的（${shot.toFixed(2)}∶1）。换画幅只换屏幕，不裁画面。`
                : '换画幅只换屏幕，不裁画面。'
              : shot
                ? `This clip is ${shot >= 1 ? 'landscape' : 'portrait'} (${shot.toFixed(2)}:1). Changing the frame never crops it.`
                : 'Changing the frame never crops the clip.'}
          </p>
        </div>
      )}

      <label class="field">{zh ? '片名' : 'Title'}<input maxLength={120} value={title} onInput={(e) => setTitle(e.currentTarget.value)} /></label>
      <input type="date" aria-label="Screening date" value={date} onInput={(e) => setDate(e.currentTarget.value)} /><textarea maxLength={12000} placeholder={zh ? '那天一起看电影的人、散场后的感想…' : 'Who was there? What stayed with you?'} value={body} onInput={(e) => setBody(e.currentTarget.value)} />
      <select aria-label="Cover photo" value={cover} onChange={(e) => setCover(e.currentTarget.value)}><option value="">{zh ? '相册封面' : 'Album cover'}</option>{p.posts.flatMap((x) => x.imageIds.map((id, i) => <option value={id}>{x.title} · {i + 1}</option>))}</select>
      {cover && p.assets.some((a) => a.id === cover) && <img style={{ maxHeight: '90px' }} src={assetUrl(p.assets.find((a) => a.id === cover)!)} />}
      <button disabled={!title.trim()} onClick={save}>{zh ? '收进档案' : 'Save to archive'}</button>
      {selected && <label class="field">{zh ? '放入自己的视频（仅本机）' : 'Insert your video (this device)'}<input type="file" accept="video/*" onChange={async (e) => { const file = e.currentTarget.files?.[0]; if (!file) return; try { await idbSet(key, file); setSource((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(file) }) } catch { ctx.toast('Storage unavailable', 'error') } }} /></label>}
    </Sheet>
  )
}
