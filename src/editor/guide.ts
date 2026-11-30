/**
 * The house gives you a few small jobs, one at a time — like a game gives you quests.
 * Everything here is local-first: progress lives in this browser, keyed by nothing but the site slug,
 * so a visitor who opens the room for the first time always gets the same gentle start.
 */

export type StepId = 'window' | 'diary' | 'pet' | 'outside' | 'map' | 'wall' | 'records' | 'calendar'

export interface GuideDay {
  /** 1-based, like a day in a game. */
  n: number
  zh: string
  en: string
  steps: GuideStep[]
}

export interface GuideStep {
  id: StepId
  /** CSS selector for the thing in the room the step is about. */
  target: string
  /** Verb first, like a game objective. */
  zh: string
  en: string
  hintZh: string
  hintEn: string
  /** Where the target lives, so the card can say "in your room" / "in the yard". */
  where: 'room' | 'yard'
  /** Some jobs are a door, not a marker: pressing it moves the whole view instead of opening a panel. */
  go?: 'yard' | 'home' | 'map'
  /** What Boo says in the room when this job becomes current. The card explains; the ghost invites. */
  sayZh?: string
  sayEn?: string
}

const DAY1: GuideStep[] = [
  {
    id: 'window',
    target: 'button.hotspot[data-id="window"]',
    zh: '推开窗，让光进来',
    en: 'Open the window and let the light in',
    hintZh: '点窗边那圈光。屋里亮一点还是暗一点，都听你的。',
    hintEn: 'Tap the ring by the window. Bright or dim — your call.',
    where: 'room',
    sayZh: '窗边有点闷。推开一点，光就进来了。',
    sayEn: 'It is stuffy by the glass. Open it a little.',
  },
  {
    id: 'diary',
    target: 'button.hotspot[data-id="diary"]',
    zh: '在书桌前写一句话',
    en: 'Write one line at the desk',
    hintZh: '手账只写给自己看。一句天气，一件小事，都算。',
    hintEn: 'The notebook is yours alone. One line is enough.',
    where: 'room',
    sayZh: '桌子空着。写一句就够，不用写给谁看。',
    sayEn: 'The desk is empty. One line is enough.',
  },
  {
    id: 'pet',
    target: 'button.hotspot[data-id="pet"]',
    zh: '和 Boo 打个招呼',
    en: 'Say hello to Boo',
    hintZh: 'Boo 一直待在屋子中间，点它就说话。',
    hintEn: 'Boo waits in the middle of the room. Tap it to talk.',
    where: 'room',
    sayZh: '我在这儿。点我一下就行。',
    sayEn: 'I am right here. Tap me.',
  },
  {
    id: 'outside',
    target: 'button.hotspot[data-id="door"]',
    zh: '出门看看小院',
    en: 'Step outside into the yard',
    hintZh: '门就在屋子正面。走出去，风是暖的。',
    hintEn: 'The door faces you. Outside, the air is warm.',
    where: 'room',
    sayZh: '外面的风是暖的。出去看看？',
    sayEn: 'The air outside is warm. Shall we?',
    go: 'yard',
  },
  {
    id: 'map',
    target: '[data-guide="map"]',
    zh: '在广场上打开地图',
    en: 'Open the map from the plaza',
    hintZh: '地图上每一块牌子都能去。慢慢看，不着急。',
    hintEn: 'Every sign on the map leads somewhere. Take your time.',
    where: 'yard',
    sayZh: '广场那块牌子，能看见别处。',
    sayEn: 'The sign on the plaza shows other places.',
  },
]

/** Day two is about the room's own keepsakes: the things a person comes back for once the first day is done. */
const DAY2: GuideStep[] = [
  {
    id: 'wall',
    target: 'button.hotspot[data-id="wall"]',
    zh: '在照片墙上钉第一张照片',
    en: 'Pin the first photo on the wall',
    hintZh: '墙上那些小夹子一直空着。钉一张，屋子就有你的痕迹了。',
    hintEn: 'The little pegs on the wall have been waiting. One photo is enough.',
    where: 'room',
    sayZh: '墙上那些小夹子，空了好久了。',
    sayEn: 'Those little pegs have been empty a while.',
  },
  {
    id: 'records',
    target: 'button.hotspot[data-id="records"]',
    zh: '放一张唱片',
    en: 'Put a record on',
    hintZh: '唱片机在窗边。挑一张，让屋子有点声音。',
    hintEn: 'The player sits by the window. Pick one and let the room have a voice.',
    where: 'room',
    sayZh: '放一张吧。屋子太安静了。',
    sayEn: 'Put one on. The room is too quiet.',
  },
  {
    id: 'calendar',
    target: 'button.hotspot[data-id="calendar"]',
    zh: '把一个日子记进日历',
    en: 'Keep one day on the calendar',
    hintZh: '生日、搬家那天、或者只是今天。记下来就会有人记得。',
    hintEn: 'A birthday, the day you moved in, or just today. Written down, it is remembered.',
    where: 'room',
    sayZh: '把今天记下来？以后会想看的。',
    sayEn: 'Keep today? You will want it later.',
  },
]

export const GUIDE_DAYS: GuideDay[] = [
  { n: 1, zh: '第 1 天 · 认识这间屋子', en: 'Day 1 · getting to know the room', steps: DAY1 },
  { n: 2, zh: '第 2 天 · 让屋子像你的', en: 'Day 2 · making it yours', steps: DAY2 },
]

export const GUIDE_STEPS: GuideStep[] = DAY1

const KEY = 'li-guide-v2'

type Done = Partial<Record<StepId, number>>
/** A day is closed on purpose, not by arithmetic: the player is told "that is the day done" and chooses to move on. */
type Closed = Record<number, boolean>
interface Saved {
  done: Done
  closed: Closed
}

function read(): Saved {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { done: {}, closed: {} }
    const parsed = JSON.parse(raw) as Partial<Saved> & Done
    // An older save is a flat map of finished steps. Keep it; the days sort themselves out from there.
    if (parsed && typeof parsed === 'object' && 'done' in parsed) {
      return { done: (parsed.done ?? {}) as Done, closed: (parsed.closed ?? {}) as Closed }
    }
    return { done: parsed as Done, closed: {} }
  } catch {
    return { done: {}, closed: {} }
  }
}

let saved: Saved = read()
const listeners = new Set<() => void>()

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {}
}

function emit() {
  for (const l of listeners) l()
}

/** The day being played: the first day the player has not closed yet. */
function currentDay(): GuideDay {
  const open = GUIDE_DAYS.find((d) => !saved.closed[d.n])
  return open ?? GUIDE_DAYS[GUIDE_DAYS.length - 1]!
}

function finishedIn(day: GuideDay): boolean {
  return day.steps.every((s) => !!saved.done[s.id])
}

export const guide = {
  /** Ids finished, in the order they were finished (a number is the finish time). */
  done: () => saved.done,
  closed: () => saved.closed,
  day: currentDay,
  dayIndex(): number {
    return currentDay().n
  },
  step(): GuideStep | null {
    const d = currentDay()
    return d.steps.find((s) => !saved.done[s.id]) ?? null
  },
  index(): number {
    return currentDay().steps.filter((s) => !!saved.done[s.id]).length
  },
  total(): number {
    return currentDay().steps.length
  },
  /** Every day closed: there is nothing left to be told to do. */
  allDone(): boolean {
    return GUIDE_DAYS.every((d) => !!saved.closed[d.n])
  },
  /** The day after this one, offered only once this one is finished. */
  tomorrow(): GuideDay | null {
    const cur = currentDay()
    if (!finishedIn(cur)) return null
    return GUIDE_DAYS.find((d) => d.n === cur.n + 1) ?? null
  },
  /** Close today and let the next day's list appear — the player asked to keep going, so do not make them wait. */
  openNextDay(): void {
    const cur = currentDay()
    if (!finishedIn(cur)) return
    saved = { ...saved, closed: { ...saved.closed, [cur.n]: true } }
    persist()
    emit()
  },
  /** Put today's card away without finishing it. The list is an offer, not a lock. */
  dismissToday(): void {
    const cur = currentDay()
    saved = { ...saved, closed: { ...saved.closed, [cur.n]: true } }
    persist()
    emit()
  },
  complete(id: StepId) {
    if (saved.done[id]) return
    saved = { ...saved, done: { ...saved.done, [id]: Date.now() } }
    persist()
    emit()
  },
  reset() {
    saved = { done: {}, closed: {} }
    try {
      localStorage.removeItem(KEY)
    } catch {}
    emit()
  },
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
}
