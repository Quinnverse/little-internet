import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Asset } from '../../../core/schema.ts'
import { blobUrl, type Ctx } from '../common.tsx'

type Card = {
  id: string
  postId?: string
  text: string
  assetId?: string
  x: number
  y: number
  w: number
  h: number
  rot: number
  z: number
  fasten: 'tape' | 'pin'
  note?: string
}

const keyOf = (slug: string) => `li-memory-wall:${slug}`
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(n)))

function starterCards(assets: readonly Asset[], titles: readonly string[]): Card[] {
  return Array.from({ length: 7 }, (_, i) => {
    const asset = assets[i % Math.max(1, assets.length)]
    return {
      id: `seed-${i}`,
      postId: undefined,
      text: titles[i] ?? ['那天', '窗边', '一起走', '晚风', '花', '下雨', '回家'][i] ?? '记得',
      assetId: asset?.id,
      x: 40 + (i % 3) * 235,
      y: 40 + Math.floor(i / 3) * 200,
      w: 210,
      h: 170,
      rot: ((i * 5) % 9) - 4,
      z: i,
      fasten: i % 2 === 0 ? 'tape' : 'pin',
    }
  })
}

/** A wall of small printed moments: tape, pins, handwriting and overlaps that can be rearranged. */
export function MemoryScene(props: { ctx: Ctx }) {
  const zh = typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')
  const slug = props.ctx.project.site.slug
  const publicPosts = useMemo(
    () => props.ctx.project.posts.filter((p) => p.visibility === 'public').slice(0, 8),
    [props.ctx.project.posts],
  )
  const assets = useMemo(() => props.ctx.project.assets.filter((a) => a.mime.startsWith('image/')), [props.ctx.project.assets])
  const assetById = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets])
  const seed = useMemo(
    () => starterCards(assets, publicPosts.map((p) => p.title)).map((c, i) => {
      const assetId = publicPosts[i]?.imageIds[0] && assetById.has(publicPosts[i]!.imageIds[0]!) ? publicPosts[i]!.imageIds[0] : c.assetId
      return { ...c, postId: publicPosts[i]?.id, text: publicPosts[i]?.title ?? c.text, assetId }
    }),
    [assets, assetById, publicPosts],
  )

  const [cards, setCards] = useState<Card[]>(() => {
    try {
      const raw = localStorage.getItem(keyOf(slug))
      if (raw) return JSON.parse(raw) as Card[]
    } catch { /* a fresh wall is fine */ }
    return seed
  })
  const [selected, setSelected] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const board = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try { localStorage.setItem(keyOf(slug), JSON.stringify(cards)) } catch { /* private mode */ }
  }, [cards, slug])

  const patch = (id: string, p: Partial<Card>) => {
    setCards((cs) => cs.map((c) => (c.id === id ? { ...c, ...p } : c)))
  }

  const drag = (e: PointerEvent, id: string, mode: 'move' | 'size' | 'turn') => {
    e.preventDefault()
    const card = cards.find((c) => c.id === id)
    if (!card) return
    setSelected(id)
    const x0 = e.clientX
    const y0 = e.clientY
    const start = { ...card }
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x0
      const dy = ev.clientY - y0
      if (mode === 'move') patch(id, { x: clamp(start.x + dx, 0, 760), y: clamp(start.y + dy, 0, 520) })
      if (mode === 'size') patch(id, { w: clamp(start.w + dx, 120, 480), h: clamp(start.h + dy, 110, 420) })
      if (mode === 'turn') {
        const box = board.current?.getBoundingClientRect()
        if (!box) return
        const cx = box.left + card.x + card.w / 2
        const cy = box.top + card.y + card.h / 2
        const a0 = Math.atan2(y0 - cy, x0 - cx)
        const a1 = Math.atan2(ev.clientY - cy, ev.clientX - cx)
        patch(id, { rot: clamp(start.rot + ((a1 - a0) * 180) / Math.PI, -30, 30) })
      }
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const addNote = () => {
    const text = note.trim()
    if (!text) return
    const z = Math.max(0, ...cards.map((c) => c.z)) + 1
    setCards((cs) => [...cs, {
      id: `note-${Date.now()}`, text, x: 260, y: 180, w: 190, h: 130, rot: -2, z, fasten: 'tape', note: text,
    }])
    setNote('')
  }

  const layer = (delta: number) => {
    if (!selected) return
    const card = cards.find((c) => c.id === selected)
    if (card) patch(selected, { z: Math.max(0, card.z + delta) })
  }

  return (
    <div class="memory-scene">
      <div class="memory-cork" aria-hidden="true" />
      <div class="memory-board" ref={board}>
        {cards.map((c, ci) => {
          const a = c.assetId ? assetById.get(c.assetId) : undefined
          const src = a ? blobUrl(a.data, a.mime) : ''
          return (
            <div
              key={c.id}
              class={`memory-card${selected === c.id ? ' is-selected' : ''}${c.note ? ' is-note' : ''}${!src && !c.note ? ` is-art art-${ci % 5}` : ''}`}
              style={{ left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px`, zIndex: c.z, transform: `rotate(${c.rot}deg)` }}
              onPointerDown={(e) => drag(e as unknown as PointerEvent, c.id, 'move')}
            >
              {c.fasten === 'tape' ? <span class="memory-tape" aria-hidden="true" /> : <span class="memory-pin" aria-hidden="true" />}
              {src && !c.note ? <img src={src} alt="" draggable={false} /> : null}
              <div class="memory-caption">
                <strong>{c.text}</strong>
                {c.note ? <span>{c.note}</span> : null}
              </div>
              {selected === c.id && (
                <>
                  <button type="button" class="memory-grip memory-turn" onPointerDown={(e) => { e.stopPropagation(); drag(e as unknown as PointerEvent, c.id, 'turn') }} aria-label={zh ? '旋转' : 'Rotate'} />
                  <button type="button" class="memory-grip memory-size" onPointerDown={(e) => { e.stopPropagation(); drag(e as unknown as PointerEvent, c.id, 'size') }} aria-label={zh ? '缩放' : 'Resize'} />
                </>
              )}
            </div>
          )
        })}
      </div>

      <div class="memory-tools">
        <label>
          <span>{zh ? '写一张便签' : 'A small note'}</span>
          <input value={note} maxLength={40} onInput={(e) => setNote(e.currentTarget.value)} placeholder={zh ? '今天也辛苦了' : 'today was okay'} />
        </label>
        <button type="button" onClick={addNote}>{zh ? '贴上去' : 'Pin it'}</button>
        <span class="memory-tools-sep" />
        <button type="button" onClick={() => layer(-1)} disabled={!selected}>{zh ? '下层' : 'Back'}</button>
        <button type="button" onClick={() => layer(1)} disabled={!selected}>{zh ? '上层' : 'Front'}</button>
      </div>
      <p class="memory-foot">{zh ? '点一下照片能拖动；选中后可以旋转、缩放、换层。' : 'Click to drag; selected photos can rotate, resize and change layers.'}</p>
    </div>
  )
}
