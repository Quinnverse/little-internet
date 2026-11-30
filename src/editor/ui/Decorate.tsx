import { useEffect, useState } from 'preact/hooks'
import { countKeeps, lampsEarned } from '../../core/keeps.ts'
import { DECOR_KINDS, FLOORS, HOUSES, LIGHTS, MAX_DECOR, WALLS, freeSlotsFor } from '../../core/room.ts'
import { FLOOR_SWATCH, WALL_SWATCH } from '../../room3d/materials.ts'
import {
  addDecor,
  moveMemoryObject,
  removeDecor,
  rotateDecor,
  removePlacement,
  updateRoomSkin,
  type Command,
} from '../commands.ts'
import { randomId } from '../ids.ts'
import { t, useLang, type Key } from '../i18n.ts'
import type { Ctx } from './common.tsx'
import { Icon, type IconName } from './icons.tsx'

type Tab = 'style' | 'things'

const WINDOW_LIGHT: Record<string, [string, string]> = {
  morning: ['#ffe6b8', '#ffbf73'],
  day: ['#fff8e2', '#ffe4a8'],
  dusk: ['#ffc08a', '#ff8b52'],
  night: ['#2c3358', '#5b6a9c'],
  auto: ['#ffe9c2', '#ffc987'],
}

/**
 * The room you are decorating, drawn small and warm: the same wall, floor, light and roof you chose.
 * A swatch grid tells you what you picked; this tells you what the room will feel like. It is deliberately
 * a cottage and not a blueprint — the page is about making a home, not editing a floor plan.
 */
function CottagePreview(props: { wall: string; floor: string; light: string; house: string; decor: number; zh: boolean }) {
  const [glow, warm] = WINDOW_LIGHT[props.light] ?? WINDOW_LIGHT.auto!
  const villa = props.house === 'villa'
  const roof = villa ? 'M18 62 L130 18 L242 62 L130 40 Z' : 'M14 64 L130 8 L246 64 L130 44 Z'
  const wallTop = villa ? 62 : 64
  const items = Math.max(0, Math.min(6, props.decor))
  return (
    <svg class="cozy-plan" viewBox="0 0 260 150" role="img" aria-label={props.zh ? '你的小屋现在的样子' : 'Your cottage as it stands'}>
      <defs>
        <linearGradient id="cozy-window" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color={glow} />
          <stop offset="1" stop-color={warm} />
        </linearGradient>
        <linearGradient id="cozy-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color={FLOOR_SWATCH[props.floor as keyof typeof FLOOR_SWATCH] ?? '#c9a97c'} />
          <stop offset="1" stop-color="#8a6a48" stop-opacity=".55" />
        </linearGradient>
        <radialGradient id="cozy-warm" cx=".5" cy=".62" r=".6">
          <stop offset="0" stop-color="#ffd9a0" stop-opacity=".55" />
          <stop offset="1" stop-color="#ffd9a0" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="130" cy="128" rx="118" ry="20" fill="#3a2a1c" opacity=".10" />
      <path d={roof} fill="#5a4433" />
      <path d={roof} fill="#8a6a4f" opacity=".55" />
      <rect x="26" y={wallTop} width="208" height="56" rx="4" fill={WALL_SWATCH[props.wall as keyof typeof WALL_SWATCH] ?? '#f0e2c8'} />
      <rect x="26" y={wallTop} width="208" height="56" rx="4" fill="url(#cozy-warm)" />
      <rect x="118" y="70" width="52" height="1.6" fill="#00000012" />
      <g>
        <rect x="126" y="72" width="36" height="30" rx="2" fill="url(#cozy-window)" stroke="#8a6a4f" stroke-width="2" />
        <path d="M144 72v30M126 87h36" stroke="#8a6a4f" stroke-width="1.6" />
      </g>
      <path d="M26 118 L130 100 L234 118 L130 136 Z" fill="url(#cozy-floor)" />
      {items > 0 && <ellipse cx="78" cy="116" rx="16" ry="4" fill="#00000014" />}
      {Array.from({ length: items }).map((_, i) => {
        const x = 58 + (i % 3) * 26 + (i > 2 ? 8 : 0)
        const y = i > 2 ? 110 : 113
        return <rect key={i} x={x} y={y} width={12} height={i > 2 ? 8 : 10} rx={2} fill={i % 2 ? '#a37a52' : '#c08f60'} opacity=".92" />
      })}
      <rect x="26" y="118" width="208" height="2" fill="#00000010" />
      <circle cx="196" cy="104" r="5" fill={glow} opacity=".9" />
      <circle cx="196" cy="104" r="9" fill={glow} opacity=".25" />
    </svg>
  )
}

/** A docked panel (not a modal) so the room stays visible and tappable while decorating. */
export function Decorate(props: {
  ctx: Ctx
  apply: (cmd: Command) => boolean
  undo: () => void
  undoable: number
  selected: string | null
  setSelected: (id: string | null) => void
  onDone: () => void
}) {
  const lang = useLang()
  const zh = lang === 'zh'
  const { ctx, apply, selected } = props
  const room = ctx.project.room
  const [tab, setTab] = useState<Tab>('style')
  // Three steps, not a toolbar of tabs: pick the room's colour, put things in it, then let it be.
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [picked, setPicked] = useState(false)
  const sel = selected?.startsWith('decor:')
    ? { type: 'decor' as const, id: selected.slice(6) }
    : selected?.startsWith('memory:')
      ? { type: 'memory' as const, id: selected.slice(7) }
      : null
  const selDecor = sel?.type === 'decor' ? room.decor.find((d) => d.id === sel.id) : undefined
  const selMemory = sel?.type === 'memory' ? room.memory.find((m) => m.id === sel.id) : undefined

  // The rail follows what you actually do, and never locks a step: you can jump back by tapping the number.
  useEffect(() => {
    if (picked && step === 1) {
      setStep(2)
      setTab('things')
    }
  }, [picked])

  const skin = (cmd: Command) => {
    if (apply(cmd)) {
      setPicked(true)
    }
  }

  const add = (kind: (typeof DECOR_KINDS)[number]) => {
    if (room.decor.length >= MAX_DECOR) return ctx.toast(t('deco.full'), 'error')
    if (kind === 'jarlamp' && room.decor.filter((d) => d.kind === 'jarlamp').length >= lampsEarned(ctx.project)) return ctx.toast(t('deco.needFireflies', { n: String(countKeeps(ctx.project, 'firefly')) }), 'error')
    const id = randomId()
    if (apply(addDecor(id, kind))) {
      props.setSelected(`decor:${id}`)
      setStep(3)
    }
  }

  const nextSlot = () => {
    if (!selMemory) return
    const free = freeSlotsFor(room, selMemory.kind, selMemory.id)
    if (!free.length) return
    const i = free.indexOf(selMemory.slot)
    apply(moveMemoryObject(selMemory.id, free[(i + 1) % free.length]!))
  }

  const steps = [
    { n: 1 as const, zh: '定底色', en: 'Set the tone', hintZh: '房型、墙面、地板、光', hintEn: 'House, wall, floor, light' },
    { n: 2 as const, zh: '摆东西', en: 'Put things in', hintZh: '挑一件，放到地上', hintEn: 'Pick one, place it on the floor' },
    { n: 3 as const, zh: '收工', en: 'Done', hintZh: '看看整间屋子', hintEn: 'Look at the whole room' },
  ]

  return (
    <section class={`deco deco-cozy step-${step}`} aria-label={t('deco.title')}>
      <header class="deco-hero">
        <div class="deco-hero-text">
          <span class="deco-kicker">{zh ? '你的小屋' : 'Your cottage'}</span>
          <h2>{zh ? '把它弄得更像家' : 'Make it feel more like home'}</h2>
          <p>{zh ? '先定颜色，再摆东西。屋里会立刻变。' : 'Colour first, things second. The room changes as you go.'}</p>
        </div>
        <CottagePreview wall={room.wall} floor={room.floor} light={room.light} house={room.house} decor={room.decor.length} zh={zh} />
      </header>

      <ol class="deco-steps" aria-label={zh ? '三步布置' : 'Three steps'}>
        {steps.map((s) => (
          <li key={s.n} class={`deco-step${step === s.n ? ' is-now' : ''}${step > s.n ? ' is-done' : ''}`}>
            <button
              type="button"
              aria-current={step === s.n}
              onClick={() => {
                setStep(s.n)
                setTab(s.n === 1 ? 'style' : 'things')
              }}
            >
              <span class="ds-n">{step > s.n ? '✓' : s.n}</span>
              <span class="ds-t">
                <b>{zh ? s.zh : s.en}</b>
                <em>{zh ? s.hintZh : s.hintEn}</em>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div class="deco-head">
        <div class="seg" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'style'} class={tab === 'style' ? 'on' : ''} onClick={() => { setTab('style'); setStep(1) }}>
            {t('deco.style')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'things'} class={tab === 'things' ? 'on' : ''} onClick={() => { setTab('things'); if (step === 1) setStep(2) }}>
            {t('deco.things')}
          </button>
        </div>
        <button type="button" class="round small" onClick={props.undo} disabled={!props.undoable} aria-label={t('common.undo')} title={t('common.undo')}>
          <Icon name="undo" size={18} />
        </button>
        <button type="button" class={`btn btn-primary btn-small${step === 3 ? ' is-ready' : ''}`} onClick={props.onDone}>
          <Icon name="check" size={16} /> {step === 3 ? (zh ? '就这样' : 'Keep it') : t('common.done')}
        </button>
      </div>

      {tab === 'style' && (
        <div class="deco-body">
          <div class="deco-row">
            <span class="deco-label">{t('deco.house')}</span>
            <div class="choice-row">
              {HOUSES.map((h) => (
                <button type="button" key={h} class={`chip ${room.house === h ? 'selected' : ''}`} aria-pressed={room.house === h} onClick={() => skin(updateRoomSkin({ house: h }))}>
                  {t(`house.${h}` as Key)}
                </button>
              ))}
            </div>
          </div>
          <div class="deco-row">
            <span class="deco-label">{t('deco.wall')}</span>
            <div class="choice-row">
              {WALLS.map((w) => (
                <button
                  type="button"
                  key={w}
                  class={`swatch ${room.wall === w ? 'selected' : ''}`}
                  style={{ background: WALL_SWATCH[w] }}
                  aria-label={t(`wall.${w}` as Key)}
                  aria-pressed={room.wall === w}
                  title={t(`wall.${w}` as Key)}
                  onClick={() => skin(updateRoomSkin({ wall: w }))}
                />
              ))}
            </div>
          </div>
          <div class="deco-row">
            <span class="deco-label">{t('deco.floor')}</span>
            <div class="choice-row">
              {FLOORS.map((f) => (
                <button
                  type="button"
                  key={f}
                  class={`swatch ${room.floor === f ? 'selected' : ''}`}
                  style={{ background: FLOOR_SWATCH[f] }}
                  aria-label={t(`floor.${f}` as Key)}
                  aria-pressed={room.floor === f}
                  title={t(`floor.${f}` as Key)}
                  onClick={() => skin(updateRoomSkin({ floor: f }))}
                />
              ))}
            </div>
          </div>
          <div class="deco-row">
            <span class="deco-label">{t('deco.light')}</span>
            <div class="choice-row">
              {LIGHTS.map((l) => (
                <button type="button" key={l} class={`chip ${room.light === l ? 'selected' : ''}`} aria-pressed={room.light === l} onClick={() => skin((p) => ({ ...p, room: { ...p.room, light: l }, privateHome: { ...p.privateHome, period: undefined } }))}>
                  {t(`light.${l}` as Key)}
                </button>
              ))}
            </div>
          </div>
          <p class="deco-next-hint">
            {zh ? '选一个就开始变。' : 'Pick one and watch it change.'}{' '}
            <button type="button" class="deco-link" onClick={() => { setStep(2); setTab('things') }}>{zh ? '直接去摆东西 →' : 'Go place things →'}</button>
          </p>
        </div>
      )}

      {tab === 'things' && (
        <div class="deco-body">
          <div class="kind-row">
            {DECOR_KINDS.map((k) => (
              <button type="button" key={k} class="kind-btn" onClick={() => add(k)} aria-label={t('deco.add', { kind: t(`kind.${k}` as Key) })}>
                <Icon name={KIND_ICON[k]} size={22} />
                <span>{t(`kind.${k}` as Key)}</span>
              </button>
            ))}
          </div>
          {!sel && <p class="muted small">{t('deco.selectHint')}</p>}
          {selDecor && (
            <div class="deco-sel">
              <strong>{t(`kind.${selDecor.kind}` as Key)}</strong>
              <p class="muted small">{t('deco.tapFloor')}</p>
              <div class="choice-row">
                <button type="button" class="btn btn-small" onClick={() => apply(rotateDecor(selDecor.id))}>
                  <Icon name="rotate" size={16} /> {t('deco.rotate')}
                </button>
                <button
                  type="button"
                  class="btn btn-small btn-danger"
                  onClick={() => {
                    if (apply(removeDecor(selDecor.id))) props.setSelected(null)
                  }}
                >
                  <Icon name="trash" size={16} /> {t('deco.remove')}
                </button>
              </div>
            </div>
          )}
          {selMemory && (
            <div class="deco-sel">
              <strong>{t('deco.keepsake', { title: ctx.project.posts.find((p) => p.id === selMemory.postId)?.title || t(`kind.${selMemory.kind}` as Key) })}</strong>
              <div class="choice-row">
                <button type="button" class="btn btn-small" onClick={nextSlot}>
                  <Icon name="move" size={16} /> {t('deco.moveSpot')}
                </button>
                <button
                  type="button"
                  class="btn btn-small btn-danger"
                  onClick={() => {
                    if (apply(removePlacement(selMemory.id))) props.setSelected(null)
                  }}
                >
                  {t('deco.takeDown')}
                </button>
              </div>
            </div>
          )}
          {step === 3 && (
            <p class="deco-next-hint">
              {zh ? '摆好了。' : 'That’s the room.'}{' '}
              <button type="button" class="deco-link" onClick={props.onDone}>{zh ? '收工，看看整间屋子 →' : 'Done — see the whole room →'}</button>
            </p>
          )}
        </div>
      )}
    </section>
  )
}

export const KIND_ICON: Record<string, IconName> = {
  plant: 'plant',
  cactus: 'cactus',
  floorlamp: 'lamp',
  armchair: 'sofa',
  couch: 'sofa',
  bed: 'bed',
  stool: 'stool',
  basket: 'basket',
  bookcase: 'book',
  jarlamp: 'lamp',
  shell: 'shell',
  candle: 'candle',
  book: 'book',
  flower: 'flower',
  cassette: 'cassette',
  postcard: 'postcard',
  photo: 'photo',
  ticket: 'ticket',
  heart: 'star',
}
