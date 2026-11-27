import { useEffect, useMemo, useState } from 'preact/hooks'
import { addMomentDay, removeMomentDay, setMoments } from '../commands.ts'
import { getLang } from '../i18n.ts'
import {
  addReel,
  annotate,
  defaultRites,
  nextMoment,
  removeReel,
  riteDaysThisWeek,
  setReelNote,
  setRiteNote,
  todayKey,
  toggleRiteIn,
  type Reel,
  type ReelKind,
} from '../../core/moments.ts'
import { run, Sheet, type Ctx } from './common.tsx'
import { Icon } from './icons.tsx'

type Tab = 'calendar' | 'rites' | 'reels'

const RITE_LABEL: Record<string, { zh: string; en: string; hint: { zh: string; en: string } }> = {
  candle: { zh: '点一支蜡烛', en: 'Light a candle', hint: { zh: '为某个人，或只为这一刻', en: 'For someone, or just for now' } },
  tea: { zh: '泡一杯茶', en: 'Make tea', hint: { zh: '等水开的那几分钟', en: 'The minutes while the water boils' } },
  window: { zh: '开窗透气', en: 'Open the window', hint: { zh: '让屋子换一口空气', en: 'Let the room breathe' } },
  record: { zh: '放一张唱片', en: 'Play a record', hint: { zh: '让房间有点声音', en: 'Give the room a voice' } },
  bath: { zh: '好好洗澡', en: 'Take a proper bath', hint: { zh: '把一天冲掉', en: 'Wash the day off' } },
  letter: { zh: '写一句给以后', en: 'Write to later', hint: { zh: '一年后的自己会读到', en: 'A year from now will read it' } },
}

const REEL_LABEL: Record<ReelKind, { zh: string; en: string }> = {
  film: { zh: '电影', en: 'Film' },
  tape: { zh: '录像带', en: 'Tape' },
  song: { zh: '一首歌', en: 'Song' },
}

/** 还有 12 天 / 就是今天 / 已经过去 3 天 — the honest count, in the owner's words. */
function countdown(inDays: number, zh: boolean): string {
  if (!Number.isFinite(inDays)) return zh ? '日期看不出' : 'unreadable date'
  if (inDays === 0) return zh ? '就是今天' : 'today'
  if (inDays === 1) return zh ? '明天' : 'tomorrow'
  if (inDays > 0) return zh ? `还有 ${inDays} 天` : `in ${inDays} days`
  return zh ? `过去 ${-inDays} 天` : `${-inDays} days ago`
}

function dayMonth(date: string, zh: boolean): string {
  const [, m, d] = date.split('-')
  return zh ? `${Number(m)} 月 ${Number(d)} 日` : `${m}/${d}`
}

/**
 * Moment Studio: the part of the home that keeps time. Three quiet shelves — the days that matter,
 * the small rites you keep, and the reels you refuse to throw away. Everything stays on this device.
 */
export function MomentStudio(props: { ctx: Ctx; onClose: () => void }) {
  const zh = getLang() === 'zh'
  const [tab, setTab] = useState<Tab>('calendar')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(() => todayKey())
  const [yearly, setYearly] = useState(true)
  const [reelTitle, setReelTitle] = useState('')
  const [reelKind, setReelKind] = useState<ReelKind>('film')
  const [openReel, setOpenReel] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  const moments = props.ctx.project.moments
  const today = new Date()

  // The six rites exist the first time the studio is opened; after that they are the owner's own.
  useEffect(() => {
    if (moments.rites.length === 0) {
      props.ctx.apply(setMoments((m) => ({ ...m, rites: defaultRites() })))
    }
    // Runs once per home: a rite is offered, never forced.
  }, [])

  const days = useMemo(() => annotate(moments.calendar, today), [moments.calendar, tab])
  const next = useMemo(() => nextMoment(moments.calendar, today), [moments.calendar, tab])
  const week = riteDaysThisWeek(moments.rites, today)
  const key = todayKey(today)

  const addDay = () => {
    const name = title.trim()
    if (!name) {
      props.ctx.toast(zh ? '先给这一天起个名字' : 'Give the day a name first', 'error')
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      props.ctx.toast(zh ? '日期不对' : 'That date is not right', 'error')
      return
    }
    if (run(props.ctx, addMomentDay({ title: name, date, yearly }))) {
      setTitle('')
      setYearly(true)
    }
  }

  const addTape = () => {
    const name = reelTitle.trim()
    if (!name) {
      props.ctx.toast(zh ? '给它起个名字' : 'Give it a name', 'error')
      return
    }
    run(props.ctx, setMoments((m) => ({ ...m, reels: addReel(m.reels, { title: name, kind: reelKind }) })))
    setReelTitle('')
  }

  const selected = moments.reels.find((r) => r.id === openReel) ?? null

  return (
    <Sheet title={zh ? '纪念日与仪式' : 'Dates and little rites'} onClose={props.onClose} wide>
      <div class="moment">
        <div class="moment-tabs" role="tablist" aria-label={zh ? '纪念日' : 'Moments'}>
          {([
            ['calendar', zh ? '重要日子' : 'Dates', days.length],
            ['rites', zh ? '小仪式' : 'Rites', week],
            ['reels', zh ? '影像架' : 'Reels', moments.reels.length],
          ] as const).map(([id, label, n]) => (
            <button
              type="button"
              role="tab"
              key={id}
              aria-selected={tab === id}
              class={`moment-tab${tab === id ? ' is-on' : ''}`}
              onClick={() => setTab(id as Tab)}
            >
              {label}
              {n > 0 && <span class="moment-n">{n}</span>}
            </button>
          ))}
        </div>

        {tab === 'calendar' && (
          <div class="moment-body">
            <div class={`moment-hero${next && next.inDays === 0 ? ' is-today' : ''}`}>
              {next ? (
                <>
                  <p class="moment-hero-k">{zh ? '下一个' : 'Next'}</p>
                  <strong class="moment-hero-n">{next.inDays}</strong>
                  <p class="moment-hero-l">
                    {next.inDays === 0 ? (zh ? '就是今天' : 'today') : zh ? '天后' : 'days away'}
                  </p>
                  <p class="moment-hero-t">{next.day.title}</p>
                  <p class="moment-hero-d">{dayMonth(next.day.date, zh)}{next.day.yearly ? (zh ? ' · 每年' : ' · every year') : ''}</p>
                </>
              ) : (
                <p class="moment-empty">{zh ? '还没有记下任何日子。生日、搬进来的那天、某个人的纪念日。' : 'No days yet. A birthday, the day you moved in, someone you miss.'}</p>
              )}
            </div>

            <form
              class="moment-form"
              onSubmit={(e) => {
                e.preventDefault()
                addDay()
              }}
            >
              <label class="moment-field">
                <span>{zh ? '哪一天' : 'The day'}</span>
                <input type="text" value={title} maxLength={60} placeholder={zh ? '比如：搬进这个家的那天' : 'e.g. the day I moved in'} onInput={(e) => setTitle(e.currentTarget.value)} />
              </label>
              <label class="moment-field moment-date">
                <span>{zh ? '日期' : 'Date'}</span>
                <input type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} />
              </label>
              <label class="moment-check">
                <input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.currentTarget.checked)} />
                <span>{zh ? '每年都记' : 'Every year'}</span>
              </label>
              <button type="submit" class="btn btn-primary">{zh ? '记下这一天' : 'Keep this day'}</button>
            </form>

            <ul class="moment-list">
              {days.map(({ day, inDays }) => (
                <li key={day.id} class={`moment-row${inDays === 0 ? ' is-today' : ''}`}>
                  <span class="moment-when">
                    <b>{dayMonth(day.date, zh)}</b>
                    <small>{countdown(inDays, zh)}</small>
                  </span>
                  <span class="moment-what">
                    <strong>{day.title}</strong>
                    {day.note && <small>{day.note}</small>}
                  </span>
                  <button
                    type="button"
                    class="icon-btn"
                    aria-label={zh ? `删除 ${day.title}` : `Delete ${day.title}`}
                    onClick={() => run(props.ctx, removeMomentDay(day.id))}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {tab === 'rites' && (
          <div class="moment-body">
            <p class="moment-lede">
              {zh
                ? `这周你有 ${week} 天做过一件小事。不打卡、不攒分，只是想让你看见自己其实一直在照顾自己。`
                : `${week} day${week === 1 ? '' : 's'} this week had one small thing in it. No streaks to keep, no points — just proof you look after yourself.`}
            </p>
            <div class="rite-grid">
              {moments.rites.map((rite) => {
                const done = rite.days.includes(key)
                const label = RITE_LABEL[rite.kind] ?? RITE_LABEL.candle!
                return (
                  <div key={rite.id} class={`rite-card rite-${rite.kind}${done ? ' is-done' : ''}`}>
                    <button
                      type="button"
                      class="rite-do"
                      aria-pressed={done}
                      onClick={() => run(props.ctx, setMoments((m) => ({ ...m, rites: toggleRiteIn(m.rites, rite.id, key) })))}
                    >
                      <span class="rite-art" aria-hidden="true" />
                      <strong>{zh ? label.zh : label.en}</strong>
                      <small>{done ? (zh ? '今天做过了' : 'done today') : zh ? label.hint.zh : label.hint.en}</small>
                      <span class="rite-mark" aria-hidden="true">{done ? '✓' : ''}</span>
                    </button>
                    <input
                      class="rite-note"
                      value={rite.note}
                      maxLength={140}
                      placeholder={zh ? '想留一句话吗' : 'A line to keep?'}
                      onInput={(e) => {
                        const note = e.currentTarget.value
                        props.ctx.apply(setMoments((m) => ({ ...m, rites: setRiteNote(m.rites, rite.id, note) })))
                      }}
                    />
                    {rite.days.length > 0 && (
                      <p class="rite-count">
                        {zh ? `一共做过 ${rite.days.length} 次` : `${rite.days.length} time${rite.days.length === 1 ? '' : 's'} so far`}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {tab === 'reels' && (
          <div class="moment-body">
            <form
              class="moment-form"
              onSubmit={(e) => {
                e.preventDefault()
                addTape()
              }}
            >
              <label class="moment-field">
                <span>{zh ? '架子上放什么' : 'What goes on the shelf'}</span>
                <input type="text" value={reelTitle} maxLength={60} placeholder={zh ? '比如：某个夏天反复看的电影' : 'e.g. the film I watched all one summer'} onInput={(e) => setReelTitle(e.currentTarget.value)} />
              </label>
              <label class="moment-field moment-kind">
                <span>{zh ? '种类' : 'Kind'}</span>
                <select value={reelKind} onChange={(e) => setReelKind(e.currentTarget.value as ReelKind)}>
                  {(Object.keys(REEL_LABEL) as ReelKind[]).map((k) => (
                    <option key={k} value={k}>{zh ? REEL_LABEL[k].zh : REEL_LABEL[k].en}</option>
                  ))}
                </select>
              </label>
              <button type="submit" class="btn btn-primary">{zh ? '放上去' : 'Put it up'}</button>
            </form>

            <div class="reel-shelf">
              {moments.reels.length === 0 && (
                <p class="moment-empty">{zh ? '架子还空着。放一部你舍不得删的电影。' : 'The shelf is empty. Put up a film you never delete.'}</p>
              )}
              {moments.reels.map((reel) => (
                <button
                  type="button"
                  key={reel.id}
                  class={`reel-spine${openReel === reel.id ? ' is-on' : ''}`}
                  style={{ '--reel-hue': String(reel.hue) }}
                  onClick={() => {
                    setOpenReel(reel.id)
                    setDraft(reel.note)
                  }}
                >
                  <span class="reel-cover" aria-hidden="true" />
                  <span class="reel-meta">
                    <strong>{reel.title}</strong>
                    <small>{zh ? REEL_LABEL[reel.kind].zh : REEL_LABEL[reel.kind].en}</small>
                  </span>
                </button>
              ))}
            </div>

            {selected && (
              <div class="reel-card">
                <div class="reel-card-head">
                  <strong>{selected.title}</strong>
                  <button
                    type="button"
                    class="icon-btn"
                    aria-label={zh ? `拿走 ${selected.title}` : `Remove ${selected.title}`}
                    onClick={() => {
                      run(props.ctx, setMoments((m) => ({ ...m, reels: removeReel(m.reels, selected.id) })))
                      setOpenReel(null)
                    }}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
                <textarea
                  value={draft}
                  rows={3}
                  maxLength={400}
                  placeholder={zh ? '为什么留着它？' : 'Why keep it?'}
                  onInput={(e) => setDraft(e.currentTarget.value)}
                />
                <div class="reel-card-actions">
                  <button
                    type="button"
                    class="btn btn-small"
                    onClick={() => {
                      run(
                        props.ctx,
                        setMoments((m) => ({ ...m, reels: setReelNote(m.reels, selected.id, draft) })),
                        zh ? '写下了' : 'Saved',
                      )
                    }}
                  >
                    {zh ? '保存这句' : 'Save the note'}
                  </button>
                  <button type="button" class="btn btn-small" onClick={() => setOpenReel(null)}>
                    {zh ? '放回架子' : 'Back to the shelf'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <p class="moment-privacy">
          {zh ? '这些只存在这台设备上，不会出现在你的网站上。' : 'This stays on this device. It never appears on your website.'}
        </p>
      </div>
    </Sheet>
  )
}

/** A one-line summary for the HUD: the next day that matters, if any. */
export function nextMomentLine(reels: readonly Reel[], calendar: ReturnType<typeof annotate>, zh: boolean): string {
  const first = calendar[0]
  if (first) return `${first.day.title} · ${countdown(first.inDays, zh)}`
  if (reels.length) return zh ? `${reels.length} 部还留在架子上` : `${reels.length} reels on the shelf`
  return zh ? '还没有记下日子' : 'no days yet'
}
