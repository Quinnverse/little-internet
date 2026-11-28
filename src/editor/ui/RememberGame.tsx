import { useMemo, useState } from 'preact/hooks'
import { Sheet, assetUrl, type Ctx } from './common.tsx'
import { Icon } from './icons.tsx'
import { sfx, primeSound } from './sfx.ts'

type Card = { id: string; title: string; date: string; thumb?: string; body: string }

/**
 * "Remember when" — three entries from the archive, dealt in a shuffled order, to be put back in the
 * order they happened. It is a small game with a small purpose: the owner leafs through their own
 * year. Nothing is scored beyond three stars, and every round ends with the three entries laid out
 * so any of them can be opened.
 */
export function RememberGame({ ctx, close, openPost }: { ctx: Ctx; close: () => void; openPost: (id: string) => void }) {
  const zh = ctx.project.site.lang === 'zh'
  const pool = useMemo<Card[]>(() => {
    const p = ctx.project
    return [...p.posts]
      .filter((x) => x.title.trim() && x.visibility !== 'private')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((x) => {
        const a = x.imageIds[0] ? p.assets.find((as) => as.id === x.imageIds[0]) : undefined
        return { id: x.id, title: x.title, date: x.createdAt.slice(0, 10), body: x.body, thumb: a ? assetUrl(a) : undefined }
      })
  }, [])
  const enough = pool.length >= 3
  const [round, setRound] = useState(0)
  const [picked, pick] = useState<string[]>([])
  const [done, setDone] = useState(false)
  const [stars, setStars] = useState(0)
  const [history, setHistory] = useState<{ cards: Card[]; order: string[] }[]>([])

  // Three rounds of three; each round picks entries spread across the archive so the dates differ.
  const rounds = useMemo(() => {
    if (!enough) return []
    const out: Card[][] = []
    const used = new Set<string>()
    for (let r = 0; r < 3; r++) {
      const cands = pool.filter((c) => !used.has(c.id))
      if (cands.length < 3) break
      // Spread the picks: one early, one middle, one late, then shuffle the dealt order.
      const sorted = [...cands]
      const idx = [0, Math.floor(sorted.length / 2), sorted.length - 1].map((i) => i + Math.floor(Math.random() * 2) - 0)
      const chosen = [...new Set(idx)].filter((i) => i >= 0 && i < sorted.length).slice(0, 3).map((i) => sorted[i]!)
      while (chosen.length < 3) { const c = sorted[Math.floor(Math.random() * sorted.length)]!; if (!chosen.includes(c)) chosen.push(c) }
      chosen.forEach((c) => used.add(c.id))
      out.push([...chosen].sort(() => Math.random() - 0.5))
    }
    return out
  }, [pool, enough])

  const cards = rounds[round] ?? []
  const correct = useMemo(() => [...cards].sort((a, b) => a.date.localeCompare(b.date)).map((c) => c.id), [cards])

  function choose(id: string) {
    if (picked.includes(id) || done) return
    primeSound(); sfx('paper')
    const next = [...picked, id]
    pick(next)
    if (next.length === 3) {
      const hit = next.filter((x, i) => x === correct[i]).length
      setStars((s) => s + hit)
      setHistory((h) => [...h, { cards, order: next }])
      setDone(true)
      if (hit === 3) { primeSound(); sfx('chime') }
    }
  }
  function next() {
    if (round + 1 >= rounds.length) { setRound(rounds.length); return }
    setRound((r) => r + 1); pick([]); setDone(false)
  }

  const finished = round >= rounds.length && rounds.length > 0
  return <Sheet wide title={zh ? '还记得那时吗' : 'Remember when'} onClose={close}>
    {!enough && <div class="rg-empty"><Icon name="star" size={28} /><p>{zh ? `还需要 ${3 - pool.length} 篇公开日记才能开始——先去写一点什么吧。` : `You need ${3 - pool.length} more public entries before this can start. Write something first.`}</p></div>}
    {enough && !finished && <div class="rg-round">
      <div class="rg-head"><span>{zh ? `第 ${round + 1} / ${rounds.length} 回合` : `Round ${round + 1} of ${rounds.length}`}</span><span class="rg-stars">{[0, 1, 2, 3, 4, 5, 6, 7, 8].filter((i) => i < rounds.length * 3).map((i) => <i class={i < stars ? 'on' : ''}>★</i>)}</span></div>
      <p class="rg-ask">{done ? (picked.every((x, i) => x === correct[i]) ? (zh ? '全对。你的时间感很好。' : 'All three. You know your own year.') : (zh ? '按时间排好了。' : 'That is the order you gave.')) : (zh ? '这三件事，哪件先发生？按顺序点它们。' : 'Which of these happened first? Tap them in order.')}</p>
      <div class="rg-cards">
        {cards.map((c) => {
          const at = picked.indexOf(c.id)
          const cls = 'rg-card' + (at >= 0 ? ' picked' : '') + (done ? (picked.indexOf(c.id) === correct.indexOf(c.id) ? ' right' : ' wrong') : '')
          return <button key={c.id} class={cls} onClick={() => choose(c.id)} disabled={done || at >= 0}>
            {c.thumb && <img src={c.thumb} alt="" />}
            <span class="rg-title">{c.title}</span>
            {done && <span class="rg-date">{c.date}</span>}
            {at >= 0 && <b class="rg-slot">{at + 1}</b>}
          </button>
        })}
      </div>
      <div class="choice-row">{done && <button onClick={next}>{round + 1 >= rounds.length ? (zh ? '看看这一年' : 'See the year') : (zh ? '下一回合' : 'Next round')}</button>}</div>
    </div>}
    {enough && finished && <div class="rg-year">
      <div class="rg-score"><strong>{stars}</strong><span>/ {rounds.length * 3} ★</span><p>{stars === rounds.length * 3 ? (zh ? '每一件都记得。' : 'You remember all of it.') : (zh ? '有些日子的先后，记不清也很正常。' : 'Some days blur together. That is allowed.')}</p></div>
      <ol class="rg-timeline">{history.flatMap((h) => h.cards).sort((a, b) => a.date.localeCompare(b.date)).map((c) => <li key={c.id}><time>{c.date}</time><button onClick={() => openPost(c.id)}>{c.thumb && <img src={c.thumb} alt="" />}<span>{c.title}</span></button></li>)}</ol>
      <div class="choice-row"><button onClick={() => { setRound(0); pick([]); setDone(false); setStars(0); setHistory([]) }}>{zh ? '再来一局' : 'Play again'}</button></div>
    </div>}
  </Sheet>
}
