import { useEffect, useRef, useState } from 'preact/hooks'
import { Sheet } from './common.tsx'
import type { PastimeId } from '../../room3d/outdoor.ts'
import { primeSound, sfx } from './sfx.ts'

/**
 * The four things in your own yard. None of them keeps score, none of them asks you to come back tomorrow.
 * They exist because a home with somewhere to sit and nothing to finish is a different place from a home
 * that is only a menu.
 */

const REMEMBER = 'li-pastime:'
const remember = (id: PastimeId, line: string) => {
  try { localStorage.setItem(REMEMBER + id, line) } catch { /* private mode */ }
}
const remembered = (id: PastimeId): string => {
  try { return localStorage.getItem(REMEMBER + id) ?? '' } catch { return '' }
}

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
      {remembered(id) && <p class="pastime-remember" data-testid="pastime-remember">{zh ? `上次：${remembered(id)}` : `Last time: ${remembered(id)}`}</p>}
      {id === 'fishing' && <Fishing zh={zh} />}
      {id === 'chess' && <Chess zh={zh} />}
      {id === 'qin' && <Qin zh={zh} />}
      {id === 'tea' && <Tea zh={zh} />}
    </Sheet>
  )
}

function Fishing(props: { zh: boolean }) {
  // Casting is not the game; waiting is. The float sits there long enough that you stop watching it, then it dips
  // once. Reel inside that second and you get what was down there. Reel early and you pull the hook out of the water.
  const [phase, setPhase] = useState<'idle' | 'cast' | 'wait' | 'nibble' | 'done' | 'missed'>('idle')
  const [line, setLine] = useState('')
  const [kept, setKept] = useState(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = [] }
  const cast = () => {
    primeSound()
    sfx('door')
    clear()
    setPhase('cast')
    setLine('')
    timers.current.push(window.setTimeout(() => setPhase('wait'), 700))
    const nibbleAt = 1800 + Math.random() * 2600
    timers.current.push(window.setTimeout(() => {
      setPhase('nibble')
      sfx('paper')
      timers.current.push(window.setTimeout(() => {
        setPhase((p) => {
          if (p !== 'nibble') return p
          setLine(props.zh ? '浮标沉了一下，又浮回原处。你晚了一步。' : 'The float dipped and came back up. You were a moment late.')
          remember('fishing', props.zh ? '浮标沉下去过一次，我没赶上。' : 'The float went under once, and I missed it.')
          return 'missed'
        })
      }, 1150))
    }, nibbleAt))
  }
  const reel = () => {
    if (phase === 'wait' || phase === 'cast') {
      clear()
      setPhase('missed')
      setLine(props.zh ? '拽早了。钩子出了水面，什么都没带上来。' : 'Too early. The hook came out of the water with nothing on it.')
      return
    }
    if (phase !== 'nibble') return
    clear()
    const pool = props.zh
      ? ['一片月亮，掉进水里又浮上来', '一枚旧钮扣，铜的，还带着线', '一只很小的螃蟹，看完就放回去了', '一截被水磨圆的玻璃，对着灯会亮']
      : ['a piece of moonlight that sank and came back up', 'an old brass button, thread still in it', 'one very small crab, put back after looking', 'a piece of glass worn round by the water']
    const got = pool[Math.floor(Math.random() * pool.length)]!
    setLine(got)
    setPhase('done')
    setKept((n) => n + 1)
    remember('fishing', got)
    sfx('chime')
  }
  const bobbing = phase === 'nibble'
  return (
    <div class="pastime fishing" data-phase={phase}>
      <div class="fishing-water" aria-hidden="true">
        <span class="fw-sky" />
        <span class="fw-sun" />
        <span class="fw-bank" />
        <span class="fw-reeds l" />
        <span class="fw-reeds r" />
        <span class="fw-rod" />
        <i class="fw-ripple r1" /><i class="fw-ripple r2" /><i class="fw-ripple r3" />
        <span class={`fw-float${bobbing ? ' is-bobbing' : ''}${phase === 'nibble' ? ' is-nibbling' : ''}`} />
      </div>
      <p class="pastime-status" role="status">
        {phase === 'idle' && (props.zh ? '线还收着。' : 'The line is still wound up.')}
        {phase === 'cast' && (props.zh ? '甩出去了。' : 'Cast.')}
        {phase === 'wait' && (props.zh ? '浮标在水上，慢慢晃。别急。' : 'The float sits on the water, rocking. No hurry.')}
        {phase === 'nibble' && (props.zh ? '动了——现在收线。' : 'It moved — reel now.')}
        {phase === 'done' && line}
        {phase === 'missed' && line}
      </p>
      {phase === 'idle' || phase === 'cast' || phase === 'done' || phase === 'missed' ? (
        <button type="button" class="btn btn-primary" onClick={cast} disabled={phase === 'cast'} data-testid="fishing-cast">
          {props.zh ? (phase === 'idle' ? '抛竿' : '再抛一次') : phase === 'idle' ? 'Cast' : 'Cast again'}
        </button>
      ) : (
        <button type="button" class="btn btn-primary" onClick={reel} data-testid="fishing-reel">
          {props.zh ? '收线' : 'Reel in'}
        </button>
      )}
      {kept > 0 && (
        <p class="muted small" data-testid="fishing-kept">
          {props.zh ? `今天从水里上来 ${kept} 样东西，都放回原处了。` : `${kept} thing${kept > 1 ? 's' : ''} came up today, all put back.`}
        </p>
      )}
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
  const load = (key: string): number[] => {
    try {
      const raw = localStorage.getItem(CHESS_KEY + key)
      return raw ? (JSON.parse(raw) as number[]) : []
    } catch { return [] }
  }
  // Both sides are stored. Before this, the other side was drawn from `(i + moves) % 7`, so its stones hopped to a
  // new square every time you moved — it looked like an opponent that could not remember its own last move.
  const [moves, setMoves] = useState<number[]>(() => load('board'))
  const [them, setThem] = useState<number[]>(() => load('them'))
  const [reply, setReply] = useState('')
  const turn = moves.length
  const play = (i: number) => {
    if (moves.includes(i) || them.includes(i)) return
    const next = [...moves, i]
    setMoves(next)
    try { localStorage.setItem(CHESS_KEY + 'board', JSON.stringify(next)) } catch { /* private mode */ }
    sfx('tick')
    // It answers on the square that most opens the middle: centre first, then the four corners of the little board.
    const open = [12, 6, 8, 16, 18, 0, 4, 20, 24, 7, 11, 13, 17, 1, 3, 5, 9, 15, 19, 21, 23, 2, 10, 14, 22]
      .filter((c) => !next.includes(c) && !them.includes(c))
    const answer = open[0]
    if (answer !== undefined) {
      const yours = [...them, answer]
      setThem(yours)
      try { localStorage.setItem(CHESS_KEY + 'them', JSON.stringify(yours)) } catch { /* ignore */ }
    }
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
          const theirs = them.includes(i)
          return (
            <button key={i} type="button" role="gridcell" aria-label={`${Math.floor(i / 5) + 1}-${(i % 5) + 1}`} class={`chess-cell${(Math.floor(i / 5) + i) % 2 ? ' dark' : ''}`} onClick={() => play(i)}>
              {(mine || theirs) && <i class={mine ? 'me' : 'it'} />}
            </button>
          )
        })}
      </div>
      <p class="pastime-status" role="status">{reply || (props.zh ? `已经走了 ${turn} 手。` : `${turn} moves in.`)}</p>
      <button type="button" class="btn btn-small" onClick={() => { setMoves([]); setThem([]); setReply(''); try { localStorage.removeItem(CHESS_KEY + 'board'); localStorage.removeItem(CHESS_KEY + 'them') } catch { /* ignore */ } }}>
        {props.zh ? '重新摆一盘' : 'Set the board again'}
      </button>
    </div>
  )
}

function Qin(props: { zh: boolean }) {
  // Seven strings, no score. What it does keep is the phrase you just played: four notes or more, and it can play it
  // back to you, one string at a time, so you hear what you did instead of only seeing the names of the notes.
  const PH = 'li-qin:phrase'
  const [sounded, setSounded] = useState<string[]>(() => {
    try { const raw = localStorage.getItem(PH); return raw ? (JSON.parse(raw) as string[]) : [] } catch { return [] }
  })
  const [playing, setPlaying] = useState(-1)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  const pluck = (i: number) => {
    primeSound()
    sfx('chime')
    setPlaying(i)
    timers.current.push(window.setTimeout(() => setPlaying(-1), 260))
    setSounded((cur) => {
      const next = [...cur, String(i)].slice(-8)
      try { localStorage.setItem(PH, JSON.stringify(next)) } catch { /* private mode */ }
      return next
    })
  }
  const replay = () => {
    primeSound()
    sounded.forEach((idx, k) => {
      timers.current.push(window.setTimeout(() => {
        setPlaying(Number(idx))
        sfx('chime')
        timers.current.push(window.setTimeout(() => setPlaying(-1), 240))
      }, k * 420))
    })
  }
  return (
    <div class="pastime qin">
      <div class="qin-strings">
        {NOTES.map((n, i) => (
          <button key={i} type="button" class={`qin-string${playing === i ? ' is-sounding' : ''}`} style={{ ['--i' as string]: String(i) }} onClick={() => pluck(i)} aria-label={props.zh ? n.zh : n.en}>
            <i />
          </button>
        ))}
      </div>
      <p class="pastime-status" role="status">
        {sounded.length ? sounded.map((i) => (props.zh ? NOTES[Number(i)]!.zh : NOTES[Number(i)]!.en)).join(' · ') : props.zh ? '拨一根弦。' : 'Pluck a string.'}
      </p>
      {sounded.length >= 3 && (
        <button type="button" class="btn btn-small" onClick={replay} data-testid="qin-replay">
          {props.zh ? '再听一遍刚才那几个音' : 'Hear those notes again'}
        </button>
      )}
      <p class="muted small">{props.zh ? '没有人会听见，也没有录音。' : 'Nobody hears it, and nothing is recorded.'}</p>
    </div>
  )
}

function Tea(props: { zh: boolean }) {
  // A pot of water takes as long as it takes. The clock lives in localStorage, so leaving the yard and coming back
  // does not reset it — you come back to water that is already talking, or tea that has gone cold without you.
  const KEY = 'li-tea:start'
  const BOIL = 45_000
  const DRINK = 105_000
  const [start, setStart] = useState<number | null>(() => {
    try { const raw = localStorage.getItem(KEY); return raw ? Number(raw) : null } catch { return null }
  })
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (start === null) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [start])
  const elapsed = start === null ? 0 : Math.max(0, now - start)
  const step: 'cold' | 'heating' | 'ready' | 'stewed' = start === null ? 'cold' : elapsed < BOIL ? 'heating' : elapsed < DRINK ? 'ready' : 'stewed'
  const mmss = `${Math.floor(elapsed / 60000)}:${String(Math.floor((elapsed % 60000) / 1000)).padStart(2, '0')}`
  const put = () => { primeSound(); sfx('paper'); const t = Date.now(); setStart(t); setNow(t); try { localStorage.setItem(KEY, String(t)) } catch { /* ignore */ } }
  const done = () => { sfx('chime'); setStart(null); try { localStorage.removeItem(KEY) } catch { /* ignore */ } }
  return (
    <div class="pastime tea" data-step={step}>
      <div class={`tea-stove is-${step === 'stewed' ? 'cold' : step}`} aria-hidden="true">
        <span class="tea-table" />
        <span class="tea-base"><i class="tea-mouth" /></span>
        <span class="tea-kettle"><i class="tea-lid" /><i class="tea-spout" /><i class="tea-handle" /></span>
        <span class="tea-cups"><i /><i /><i /></span>
        <i class="tea-steam s1" /><i class="tea-steam s2" /><i class="tea-steam s3" />
      </div>
      <p class="pastime-status" role="status">
        {step === 'cold' && (props.zh ? '炉子是温的，水还没放。' : 'The stove is warm. No water yet.')}
        {step === 'heating' && (props.zh ? `水在响，还没开。${mmss}。你可以走开。` : `The water is talking, not boiling. ${mmss}. You can walk away.`)}
        {step === 'ready' && (props.zh ? `茶好了，${mmss}。再放就凉了。` : `Tea is ready at ${mmss}. Leave it longer and it goes cold.`)}
        {step === 'stewed' && (props.zh ? `茶凉了（${mmss}）。倒掉，重新煮一壶。` : `The tea went cold (${mmss}). Pour it out and start again.`)}
      </p>
      {step === 'cold' && <button type="button" class="btn btn-primary" onClick={put} data-testid="tea-put">{props.zh ? '注水，等它开' : 'Pour water and wait'}</button>}
      {step === 'ready' && <button type="button" class="btn btn-primary" onClick={done} data-testid="tea-drink">{props.zh ? '喝一口' : 'Drink it'}</button>}
      {step === 'heating' && <p class="muted small">{props.zh ? '不用守着。走出院子再回来，它自己在烧。' : 'No need to stand here. Leave the yard and come back; it keeps boiling.'}</p>}
      {step === 'stewed' && <button type="button" class="btn btn-small" onClick={put} data-testid="tea-again">{props.zh ? '重新煮' : 'Make another'}</button>}
    </div>
  )
}
