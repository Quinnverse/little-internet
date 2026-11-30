/**
 * Boo's note about the garden: one short line, chosen from what is really stored.
 *
 * Every line states a fact the state proves (the plant's real age, its stage, whether today's find is kept, how long the owner
 * was away). Nothing here names or implies another person, asks for a return, counts days in a row, or says anything was missed.
 */
import { ageMs, ageWords, shownStage, STAGE_NOUN } from './growth.ts'
import { findFor, hash32, localDate } from './finds.ts'
import type { CollectedFind, Plant } from './schema.ts'

export type GrowthState = {
  plants: readonly Plant[]
  finds: readonly CollectedFind[]
  /** The previous real visit (before this one). Used only for the "you were away" line. */
  lastSeen?: string
  /** The home's stable id (libraryId or slug): seeds which line is chosen. */
  homeId: string
}

const DAY = 86_400_000
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** All true lines for this state, most relevant first. */
export function noteCandidates(state: GrowthState, now: number, lang: 'en' | 'zh'): { text: string; away?: true; find?: true }[] {
  const zh = lang === 'zh'
  const out: { text: string; away?: true; find?: true }[] = []
  const add = (text: string, flag?: 'away' | 'find') => out.push(flag === 'away' ? { text, away: true } : flag === 'find' ? { text, find: true } : { text })
  const plant = state.plants[0]
  const find = findFor(localDate(now), state.homeId)
  const kept = state.finds.some((f) => f.date === localDate(now))

  if (plant) {
    const stage = shownStage(plant, now, state.lastSeen)
    const noun = STAGE_NOUN[stage]
    const age = ageWords(ageMs(plant, now), lang)
    const name = plant.name?.trim()
    const seen = state.lastSeen ? Date.parse(state.lastSeen) : NaN
    if (Number.isFinite(seen) && now - seen >= 2 * DAY) {
      const days = Math.floor((now - seen) / DAY)
      add(zh ? `你离开了 ${days} 天；它一直在长。` : `You were away ${days} days; it kept growing.`, 'away')
    }
    add(
      name
        ? zh ? `${name}已经 ${age}了。` : `${name} is ${age} old.`
        : zh ? `你的${noun.zh}已经 ${age}了。` : `Your ${noun.en} is ${age} old.`,
    )
    add(
      stage === 0
        ? zh ? '种子正安静地待在土里。' : 'The seed is resting in the soil.'
        : zh ? `它现在是${noun.zh}。` : `It is a ${noun.en} now.`,
    )
  } else {
    add(zh ? '随时都可以种下一颗种子。' : 'There is room for a seed whenever you like.')
  }
  if (find) {
    if (kept) add(zh ? `你收下了今天的发现：${find.zh}。` : `You kept today\u2019s find: ${lower(find.en)}.`, 'find')
    else add(zh ? `今天找到了：${find.zh}，想要的话可以收下。` : `Today there is ${find.phraseEn} to find, if you want it.`, 'find')
  }
  return out
}

/** One line. The same state on the same date always gives the same line; a return after a break comes first. */
export function noteFor(state: GrowthState, now: number, lang: 'en' | 'zh', opts: { demo?: boolean } = {}): string {
  // In demo time the real record of "when you were last here" would be a lie, so the away line is never used.
  // Finds follow the real date, so a demo date must not talk about them either.
  const all = noteCandidates(opts.demo ? { ...state, lastSeen: undefined } : state, now, lang)
  const lines = opts.demo ? all.filter((c) => !c.find) : all
  const pick = lines[0]!.away ? 0 : hash32(`${state.homeId}|note|${localDate(now)}`) % lines.length
  const line = lines[pick]!.text
  return opts.demo ? (lang === 'zh' ? `（演示时间）${line}` : `(Demo time) ${line}`) : line
}
