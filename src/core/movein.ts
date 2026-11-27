/**
 * Moving in: the first minute of a home.
 *
 * The opening used to be a form with a name field. A home game does not start like that: it starts with a
 * place, then a person, then a door. So this module holds the three pieces that make the first minute feel
 * like arriving somewhere rather than filling in a form:
 *
 *   1. the world the house sits in (the opening beats, shown before anything else);
 *   2. who you are (your name, your look, your companion);
 *   3. what you carry in the door — the starter bundle, which really puts a piece of furniture on the floor.
 *
 * The copy is deliberately plain and warm. No jargon, no product names, nothing that promises a feature.
 */

import { type DecorKind, type House } from './room.ts'

/** The opening, in three beats. Each is one screen of the world the owner is moving into. */
export const MOVEIN_BEATS = [
  {
    id: 'town',
    art: 'town',
    title: { en: 'A small town, all connected.', zh: '一个小镇，家家户户都通着信。' },
    body: {
      en: 'Every house here has an address. Letters, gifts and little news travel between them.',
      zh: '这里每一栋房子都有一个地址。信、礼物和一点点消息，就在它们之间来来去去。',
    },
  },
  {
    id: 'house',
    art: 'house',
    title: { en: 'There is a house with your name on it.', zh: '有一栋房子，门牌上写着你的名字。' },
    body: {
      en: 'It has been empty for a while. The lamp in the window was left on for you.',
      zh: '它空了一阵子。窗里的灯，给你留着。',
    },
  },
  {
    id: 'door',
    art: 'door',
    title: { en: 'The key is on the doormat.', zh: '钥匙就在门垫上。' },
    body: {
      en: 'Someone small is already inside, and has been waiting to say hello.',
      zh: '屋里住着一个小家伙，已经等了很久，只想跟你打个招呼。',
    },
  },
] as const

export type MoveinBeatId = (typeof MOVEIN_BEATS)[number]['id']

/** What you carry through the door. Each bundle really places a piece of furniture in the room. */
export type StarterKit = {
  id: string
  kind: DecorKind
  label: { en: string; zh: string }
  hint: { en: string; zh: string }
}

export const STARTER_KITS: readonly StarterKit[] = [
  {
    id: 'lamp',
    kind: 'floorlamp',
    label: { en: 'A standing lamp', zh: '一盏落地灯' },
    hint: { en: 'For the corner that stays dark.', zh: '给那个总是暗着的角落。' },
  },
  {
    id: 'chair',
    kind: 'armchair',
    label: { en: 'An armchair', zh: '一把扶手椅' },
    hint: { en: 'Somewhere to sit and do nothing.', zh: '一个什么都不做也能坐下的地方。' },
  },
  {
    id: 'plant',
    kind: 'plant',
    label: { en: 'A green plant', zh: '一盆绿植' },
    hint: { en: 'It will outlive you, probably.', zh: '大概会比你活得久。' },
  },
]

export function starterKit(id: string): StarterKit {
  return STARTER_KITS.find((k) => k.id === id) ?? STARTER_KITS[0]!
}

/**
 * The three steps of setting up a home, in the order a person actually meets them: who you are, what you
 * carry, and which house it all goes into.
 */
export const MOVEIN_STEPS = ['who', 'carry', 'home'] as const
export type MoveinStep = (typeof MOVEIN_STEPS)[number]

export function nextMoveinStep(step: MoveinStep): MoveinStep | null {
  const i = MOVEIN_STEPS.indexOf(step)
  return i >= 0 && i < MOVEIN_STEPS.length - 1 ? MOVEIN_STEPS[i + 1]! : null
}

/** The houses you can move into, with the one line that tells them apart. */
export type HomeChoice = {
  id: House
  label: { en: string; zh: string }
  body: { en: string; zh: string }
}

export const HOME_CHOICES: readonly HomeChoice[] = [
  {
    id: 'cabin',
    label: { en: 'The cabin', zh: '木屋' },
    body: { en: 'One open room, 6×6. Everything within a step.', zh: '一个开放空间，6×6。走一步就到。' },
  },
  {
    id: 'villa',
    label: { en: 'The villa', zh: '别墅' },
    body: { en: 'A main room and a reading nook, 8×6, with one door between them.', zh: '主厅加一个阅读角，8×6，中间只有一道门。' },
  },
]
