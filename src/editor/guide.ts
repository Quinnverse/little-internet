/**
 * The house gives you a few small jobs, one at a time — like a game gives you quests.
 * Everything here is local-first: progress lives in this browser, keyed by nothing but the site slug,
 * so a visitor who opens the room for the first time always gets the same gentle start.
 */

export type StepId = 'window' | 'diary' | 'pet' | 'outside' | 'map'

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
}

export const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'window',
    target: 'button.hotspot[data-id="window"]',
    zh: '推开窗，让光进来',
    en: 'Open the window and let the light in',
    hintZh: '点窗边那圈光。屋里亮一点还是暗一点，都听你的。',
    hintEn: 'Tap the ring by the window. Bright or dim — your call.',
    where: 'room',
  },
  {
    id: 'diary',
    target: 'button.hotspot[data-id="diary"]',
    zh: '在书桌前写一句话',
    en: 'Write one line at the desk',
    hintZh: '手账只写给自己看。一句天气，一件小事，都算。',
    hintEn: 'The notebook is yours alone. One line is enough.',
    where: 'room',
  },
  {
    id: 'pet',
    target: 'button.hotspot[data-id="pet"]',
    zh: '和 Boo 打个招呼',
    en: 'Say hello to Boo',
    hintZh: 'Boo 一直待在屋子中间，点它就说话。',
    hintEn: 'Boo waits in the middle of the room. Tap it to talk.',
    where: 'room',
  },
  {
    id: 'outside',
    target: 'button.hotspot[data-id="door"]',
    zh: '出门看看小院',
    en: 'Step outside into the yard',
    hintZh: '门就在屋子正面。走出去，风是暖的。',
    hintEn: 'The door faces you. Outside, the air is warm.',
    where: 'room',
  },
  {
    id: 'map',
    target: '[data-guide="map"]',
    zh: '在广场上打开地图',
    en: 'Open the map from the plaza',
    hintZh: '地图上每一块牌子都能去。慢慢看，不着急。',
    hintEn: 'Every sign on the map leads somewhere. Take your time.',
    where: 'yard',
  },
]

const KEY = 'li-guide-v1'
type Done = Record<StepId, number>

function read(): Done {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return {} as Done
    return JSON.parse(raw) as Done
  } catch {
    return {} as Done
  }
}

let done: Done = read()
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

export const guide = {
  /** Ids finished, in the order they were finished (a number is the finish time). */
  done: () => done,
  step(): GuideStep | null {
    return GUIDE_STEPS.find((s) => !done[s.id]) ?? null
  },
  index(): number {
    return GUIDE_STEPS.filter((s) => done[s.id]).length
  },
  complete(id: StepId) {
    if (done[id]) return
    done = { ...done, [id]: Date.now() }
    try {
      localStorage.setItem(KEY, JSON.stringify(done))
    } catch {}
    emit()
  },
  reset() {
    done = {} as Done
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
