import { PEOPLE, type PersonChoice, type Project } from './schema.ts'

/**
 * Who the owner looks like. One answer for the home, the places and what other people see on the plaza.
 *
 * - `outfit: 'hidden'` still means "room only": nobody is drawn.
 * - A person picked at the mirror wins.
 * - Homes made before the mirror have only `outfit` (warm or cool), which keeps meaning the same two people as before.
 *
 * Pure. Nothing here is shared with anyone: what other people see is the presence `look` (warm or cool), chosen from this.
 */
export const PERSON_NAME: Record<PersonChoice, { en: string; zh: string; blurb: { en: string; zh: string } }> = {
  hooded: { en: 'Oat', zh: '燕麦', blurb: { en: 'Cream jumper, clay pinafore, hair to the jaw.', zh: '奶油毛衣，陶土色背带裙，齐颌短发。' } },
  rogue: { en: 'Ink', zh: '墨蓝', blurb: { en: 'Navy pinafore, hair up in two buns.', zh: '藏青背带裙，两个小丸子。' } },
  mage: { en: 'Plum', zh: '梅紫', blurb: { en: 'Plum pinafore, a loose ponytail.', zh: '梅子色背带裙，松松的马尾。' } },
  knight: { en: 'Rose', zh: '玫瑰', blurb: { en: 'Dusty rose, auburn hair worn long.', zh: '灰粉色，赤褐长发。' } },
  barbarian: { en: 'Sand', zh: '麦沙', blurb: { en: 'Sand pinafore, fair hair cut short.', zh: '沙色背带裙，浅色短发。' } },
}

export type Look = { visible: boolean; person: PersonChoice }

export function lookOf(p: Pick<Project, 'privateHome'>): Look {
  const home = p.privateHome
  if (home?.outfit === 'hidden') return { visible: false, person: home.person ?? 'hooded' }
  if (home?.person) return { visible: true, person: home.person }
  return { visible: true, person: home?.outfit === 'cool' ? 'mage' : 'hooded' }
}

/** What others see on the plaza. They get one of two colours, never the person's name or the mirror's choice. */
export const presenceLook = (p: Pick<Project, 'privateHome'>): 'warm' | 'cool' => (lookOf(p).person === 'mage' || lookOf(p).person === 'knight' ? 'cool' : 'warm')

export const nextPerson = (cur: PersonChoice, dir: 1 | -1): PersonChoice => PEOPLE[(PEOPLE.indexOf(cur) + dir + PEOPLE.length) % PEOPLE.length]!

/** Command-style update that keeps everything else in privateHome. */
export const choosePerson = (person: PersonChoice) => (p: Project): Project => ({ ...p, privateHome: { ...p.privateHome, person } })
