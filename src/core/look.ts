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
  hooded: { en: 'Hooded', zh: '兜帽', blurb: { en: 'Quiet, a bit hard to read.', zh: '安静，有点看不透。' } },
  rogue: { en: 'Scout', zh: '斥候', blurb: { en: 'Quick, always has a plan.', zh: '动作很快，总有主意。' } },
  mage: { en: 'Scholar', zh: '学者', blurb: { en: 'Always reading something.', zh: '总在读点什么。' } },
  knight: { en: 'Warden', zh: '守望者', blurb: { en: 'Steady. Will hold the door.', zh: '很稳，会替你守着门。' } },
  barbarian: { en: 'Wanderer', zh: '旅人', blurb: { en: 'Loud laugh, warm hands.', zh: '笑声很大，手很暖。' } },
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
