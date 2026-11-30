import { useEffect, useRef, useState } from 'preact/hooks'
import { Sheet } from './common.tsx'
import type { PastimeId } from '../../room3d/outdoor.ts'
import { primeSound, sfx } from './sfx.ts'

/**
 * The four things in your own yard. None of them keeps score, none of them asks you to come back tomorrow.
 * They exist because a home with somewhere to sit and nothing to finish is a different place from a home
 * that is only a menu.
 */

const LINES: Record<PastimeId, { zh: string; en: string; blurbZh: string; blurbEn: string }> = {
  fishing: {
    zh: '钓鱼', en: 'Fishing',
    blurbZh: '水面很静。浮标动一下，你就多等一会儿。',
    blurbEn: 'The water is still. The float dips, and you wait a little longer.',
  },
  chess: {
    zh: '下棋', en: 'A game of chess',
    blurbZh: '石桌上摆着一盘没下完的棋。它每次都接着上一手。',
    blurbEn: 'A half-played game on the stone table. It always picks up where you left it.',
  },
  qin: {
    zh: '弹琴', en: 'The qin',
    blurbZh: '七根弦，声音很轻，邻居听不见。',
    blurbEn: 'Seven strings, quiet enough that the neighbours never hear.',
  },
  tea: {
    zh: '煮茶', en: 'Tea',
    blurbZh: '小炉子还温着。等水开的三分钟，什么都不用做。',
    blurbEn: 'The little stove is still warm. Three minutes until the water boils, and nothing to do in them.',
  },
}

export function PastimeSheet(props: { id: PastimeId; onClose: () => void; zh: boolean }) {
  const { id, zh } = props
  const meta = LINES[id]
  return (
    <Sheet title={zh ? meta.zh : meta.en} onClose={props.onClose}>
      <p class="pastime-blurb">{zh ? meta.blurbZh : meta.blurbEn}</p>
      {id === 'fishing' && <Fishing zh={zh} />}
      {id === 'chess' && <Chess zh={zh} />}
      {id === 'qin' && <Qin zh={zh} />}
      {id === 'tea' && <Tea zh={zh} />}
    </Sheet>
  )
}

function Fishing(props: { zh: boolean }) {
  const [phase, setPhase] = useState<'idle' | 'cast' | 'wait' | 'done'>('idle')
  const [catchLine, setCatchLine] = useState('')
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  const cast = () => {
    primeSound()
    sfx('door')
    setPhase('cast')
    setCatchLine('')
    timers.current.push(window.setTimeout(() => setPhase('wait'), 700))
    timers.current.push(
      window.setTimeout(() => {
        const pool = props.zh
          ? ['一片月亮，掉进水里又浮上来', '一枚旧钮扣，铜的，还带着线', '什么也没有。但水面替你响了一声', '一只很小的螃蟹，看完就放回去了']
          : ['a piece of moonlight that sank and came back up', 'an old brass button, thread still in it', 'nothing at all — but the water answered for you', 'one very small crab, put back after looking']
        setCatchLine(pool[Math.floor(Math.random() * pool.length)]!)
        setPhase('done')
        sfx('chime')
      }, 3400),
    )
  }
  return (
    <div class="pastime fishing">
      <div class="fishing-water" aria-hidden="true">
        <span class="fw-sky" />
        <span class="fw-sun" />
        <span class="fw-bank" />
        <span class="fw-reeds l" />
        <span class="fw-reeds r" />
        <span class="fw-rod" />
        <i class="fw-ripple r1" /><i class="fw-ripple r2" /><i class="fw-ripple r3" />
        <span class={`fw-float${phase === 'wait' ? ' is-bobbing' : ''}`} />
      </div>
      <p class="pastime-status" role="status">
        {phase === 'idle' && (props.zh ? '线还收着。' : 'The line is still wound up.')}
        {phase === 'cast' && (props.zh ? '甩出去了。' : 'Cast.')}
        {phase === 'wait' && (props.zh ? '浮标在水上，慢慢晃。' : 'The float sits on the water, rocking.')}
        {phase === 'done' && catchLine}
      </p>
      <button type="button" class="btn btn-primary" onClick={cast} disabled={phase === 'cast' || phase === 'wait'}>
        {props.zh ? (phase === 'idle' ? '抛竿' : phase === 'done' ? '再抛一次' : '等着') : phase === 'idle' ? 'Cast' : phase === 'done' ? 'Cast again' : 'Wait'}
      </button>
    </div>
  )
}

const NOTES = [
  { zh: '宫', en: 'Do' }, { zh: '商', en: 'Re' }, { zh: '角', en: 'Mi' }, { zh: '徵', en: 'Sol' },
  { zh: '羽', en: 'La' }, { zh: '变宫', en: 'Ti' }, { zh: '清角', en: 'Fa' },
]

const CHESS_KEY = 'li-chess:'
function Chess(props: { zh: boolean }) {
  // A five-by-five corner of the board is enough to play a few moves and enough to read on a phone.
  const [moves, setMoves] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(CHESS_KEY + 'board')
      return raw ? (JSON.parse(raw) as number[]) : []
    } catch { return [] }
  })
  const [reply, setReply] = useState('')
  const turn = moves.length
  const play = (i: number) => {
    if (moves.includes(i)) return
    const next = [...moves, i]
    setMoves(next)
    try { localStorage.setItem(CHESS_KEY + 'board', JSON.stringify(next)) } catch { /* private mode */ }
    sfx('tick')
    const replies = props.zh
      ? ['它想了一会儿，把子挪到角上。', '它没有吃你，先把中间让开了。', '它下得很慢，像是怕你走。']
      : ['It thinks, then moves a piece to the corner.', 'It does not take you — it opens the middle instead.', 'It plays slowly, as if it would rather you stayed.']
    setReply(replies[next.length % replies.length]!)
  }
  return (
    <div class="pastime chess">
      <div class="chess-board" role="grid" aria-label={props.zh ? '棋盘' : 'Chess board'}>
        {Array.from({ length: 25 }).map((_, i) => {
          const mine = moves.includes(i)
          const theirs = !mine && (i + moves.length) % 7 === 0
          return (
            <button key={i} type="button" role="gridcell" aria-label={`${Math.floor(i / 5) + 1}-${(i % 5) + 1}`} class={`chess-cell${(Math.floor(i / 5) + i) % 2 ? ' dark' : ''}`} onClick={() => play(i)}>
              {(mine || theirs) && <i class={mine ? 'me' : 'it'} />}
            </button>
          )
        })}
      </div>
      <p class="pastime-status" role="status">{reply || (props.zh ? `已经走了 ${turn} 手。` : `${turn} moves in.`)}</p>
      <button type="button" class="btn btn-small" onClick={() => { setMoves([]); setReply(''); try { localStorage.removeItem(CHESS_KEY + 'board') } catch { /* ignore */ } }}>
        {props.zh ? '重新摆一盘' : 'Set the board again'}
      </button>
    </div>
  )
}

function Qin(props: { zh: boolean }) {
  const [sounded, setSounded] = useState<string[]>([])
  const pluck = (n: (typeof NOTES)[number]) => {
    primeSound()
    sfx('chime')
    setSounded((cur) => [...cur.slice(-6), props.zh ? n.zh : n.en])
  }
  return (
    <div class="pastime qin">
      <div class="qin-strings">
        {NOTES.map((n, i) => (
          <button key={i} type="button" class="qin-string" style={{ ['--i' as string]: String(i) }} onClick={() => pluck(n)} aria-label={props.zh ? n.zh : n.en}>
            <i />
          </button>
        ))}
      </div>
      <p class="pastime-status" role="status">{sounded.length ? sounded.join(' · ') : props.zh ? '拨一根弦。' : 'Pluck a string.'}</p>
      <p class="muted small">{props.zh ? '没有人会听见，也没有录音。' : 'Nobody hears it, and nothing is recorded.'}</p>
    </div>
  )
}

function Tea(props: { zh: boolean }) {
  const [step, setStep] = useState<'cold' | 'heating' | 'ready'>('cold')
  useEffect(() => {
    if (step !== 'heating') return
    const t = window.setTimeout(() => { setStep('ready'); sfx('chime') }, 3200)
    return () => window.clearTimeout(t)
  }, [step])
  return (
    <div class="pastime tea">
      <div class={`tea-stove is-${step}`} aria-hidden="true">
        <span class="tea-table" />
        <span class="tea-base"><i class="tea-mouth" /></span>
        <span class="tea-kettle">
          <i class="tea-lid" />
          <i class="tea-spout" />
          <i class="tea-handle" />
        </span>
        <span class="tea-cups"><i /><i /><i /></span>
        <i class="tea-steam s1" /><i class="tea-steam s2" /><i class="tea-steam s3" />
      </div>
      <p class="pastime-status" role="status">
        {step === 'cold' && (props.zh ? '炉子是温的，水还没放。' : 'The stove is warm. No water yet.')}
        {step === 'heating' && (props.zh ? '水在响，还没开。' : 'The water is talking, not boiling.')}
        {step === 'ready' && (props.zh ? '茶好了。就着这时刻喝一口。' : 'Tea is ready. Drink it while it is hot.')}
      </p>
      <button type="button" class="btn btn-primary" onClick={() => { primeSound(); sfx('paper'); setStep('heating') }} disabled={step === 'heating'}>
        {props.zh ? (step === 'cold' ? '注水，等它开' : step === 'ready' ? '再煮一壶' : '等着') : step === 'cold' ? 'Pour water and wait' : step === 'ready' ? 'Make another' : 'Wait'}
      </button>
    </div>
  )
}
