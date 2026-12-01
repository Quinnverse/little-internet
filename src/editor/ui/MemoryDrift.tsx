import { useEffect, useRef, useState } from 'preact/hooks'
import { createPortal } from 'preact/compat'
import { assetUrl, type Ctx } from './common.tsx'
import type { Asset } from '../../core/schema.ts'

export type DriftItem = { id: string; text: string; asset?: Asset | undefined; letter?: { name: string; message: string } | undefined }

/**
 * Step inside the album.
 *
 * A board is a place you look at; this is a place you stand in. The things you kept hang in the dark around you, they
 * drift, and you turn your head to find them — the way the memory tree does it, instead of a row of thumbnails.
 */
export function MemoryDrift(props: { ctx: Ctx; items: DriftItem[]; onClose: () => void }) {
  const zh = props.ctx.project.site.lang === 'zh'
  const stage = useRef<HTMLDivElement>(null)
  const spin = useRef({ y: 0, x: -6, vy: 0.045, down: false, lastX: 0, lastY: 0 })
  const [picked, setPicked] = useState<DriftItem | null>(null)

  useEffect(() => {
    let raf = 0
    const tick = () => {
      const s = spin.current
      if (!s.down) s.y += s.vy
      const el = stage.current
      if (el) el.style.transform = `rotateX(${s.x}deg) rotateY(${s.y}deg)`
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // A sphere, so no two things sit in a line and there is always something behind what you are looking at.
  const n = Math.max(1, props.items.length)
  // A handful of things read better as a shallow arc in front of you than as points on a big sphere — one item at a
  // pole is a dot in the distance. The sphere only takes over once there is enough to fill it.
  const placed = props.items.map((item, i) => {
    if (n <= 5) {
      const spread = Math.min(1.5, 0.34 * (n - 1))
      const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2
      const a = t * (spread / 2)
      const r = 300
      return { item, x: Math.sin(a) * r, y: (i % 2 === 0 ? -1 : 1) * (n === 1 ? 0 : 26), z: -200 + Math.cos(a) * 60, ry: (-a * 180) / Math.PI * 0.6 }
    }
    const k = i + 0.5
    const phi = Math.acos(1 - (2 * k) / n)
    const theta = Math.PI * (1 + Math.sqrt(5)) * k
    const r = 380
    const x = Math.sin(phi) * Math.cos(theta) * r
    const y = Math.cos(phi) * r * 0.62
    const z = Math.sin(phi) * Math.sin(theta) * r
    return { item, x, y, z, ry: (theta * 180) / Math.PI }
  })

  // Out of the sheet and onto the page: a transformed ancestor would trap `position: fixed` inside the paper card, and
  // standing inside the album should not be a picture frame within a picture frame.
  return createPortal(
    <div class="drift" role="dialog" aria-modal="true" aria-label={zh ? '走进相册' : 'Inside the album'}>
      <div class="drift-sky" aria-hidden="true" />
      <header class="drift-bar">
        <p class="drift-count">
          {zh ? `${props.items.length} 件留着的东西` : `${props.items.length} things kept`}
        </p>
        <button type="button" class="chip" onClick={props.onClose} aria-label={zh ? '关闭' : 'Close'}>×</button>
      </header>
      <div
        class="drift-stage"
        ref={stage}
        onPointerDown={(e) => {
          const s = spin.current
          s.down = true; s.lastX = e.clientX; s.lastY = e.clientY
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const s = spin.current
          if (!s.down) return
          s.y += (e.clientX - s.lastX) * 0.28
          s.x = Math.max(-28, Math.min(28, s.x + (e.clientY - s.lastY) * 0.12))
          s.lastX = e.clientX; s.lastY = e.clientY
        }}
        onPointerUp={() => { spin.current.down = false }}
        onPointerCancel={() => { spin.current.down = false }}
      >
        {placed.map(({ item, x, y, z, ry }) => (
          <button
            key={item.id}
            type="button"
            class="drift-card"
            data-testid="drift-card"
            style={{ transform: `translate3d(${x}px, ${y}px, ${z}px) rotateY(${ry}deg)` }}
            // The stage starts a drag on pointerdown; a card has to keep its own press or every tap becomes a turn.
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setPicked(item)}
          >
            {item.asset
              ? <img draggable={false} src={assetUrl(item.asset)} alt={item.text} />
              : <span class="drift-word">{item.letter ? '✉ ' : ''}{item.text}</span>}
          </button>
        ))}
      </div>
      <p class="drift-hint">{zh ? '拖动看看四周 · 点一件拿起来看' : 'Drag to look around · tap one to bring it closer'}</p>
      {picked && (
        <div class="drift-look" onClick={() => setPicked(null)}>
          <div class="drift-look-in">
            {picked.asset ? <img src={assetUrl(picked.asset)} alt={picked.text} /> : <p class="drift-word big">{picked.text}</p>}
            <p class="drift-look-cap">{picked.text}</p>
            {picked.letter && (
              <div class="drift-letter">
                <p class="drift-letter-who">{picked.letter.name}</p>
                <p class="drift-letter-body">{picked.letter.message}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
