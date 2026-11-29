import { countKeeps } from './keeps.ts'
import type { Project } from './schema.ts'

/**
 * What to say when someone comes back to their home.
 *
 * Rules this file keeps, because they are the point of it:
 * - Only true things. The time away is the real difference between two timestamps; the season is the real month; a date is a
 *   date the owner wrote down; a keepsake is one they caught. Nothing here is invented, and nothing says what friends did.
 * - Nothing counts days in a row, nothing says "you missed", nothing is lost by being away. A year away and a minute away
 *   are both welcomed.
 * - Things that come from the world rather than from a person say so ("the garden", "the window"), so they are never
 *   mistaken for a message from someone.
 * - At most three lines, and none if there is nothing worth saying. Quiet is allowed.
 *
 * Pure: the clock is an argument, so a demo clock can drive it without touching a real record.
 */

export type Note = { id: string; en: string; zh: string; from: 'world' | 'you' }

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'

/** Northern-hemisphere meteorological seasons. The app has no location, so this is a convention, and it is only used for wording. */
export function seasonOf(month0: number): Season {
  if (month0 >= 2 && month0 <= 4) return 'spring'
  if (month0 >= 5 && month0 <= 7) return 'summer'
  if (month0 >= 8 && month0 <= 10) return 'autumn'
  return 'winter'
}

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR

/** A gentle way to say how long it has been, or null when it has barely been any time at all. */
export function awayPhrase(ms: number): { en: string; zh: string } | null {
  if (ms < 30 * MIN) return null
  if (ms < 20 * HOUR) {
    const h = Math.max(1, Math.round(ms / HOUR))
    return { en: h === 1 ? 'about an hour' : `about ${h} hours`, zh: `大约 ${h} 个小时` }
  }
  const d = Math.round(ms / DAY)
  if (d <= 1) return { en: 'a day', zh: '一天' }
  if (d < 14) return { en: `${d} days`, zh: `${d} 天` }
  if (d < 60) { const w = Math.round(d / 7); return { en: `${w} weeks`, zh: `${w} 周` } }
  if (d < 700) { const m = Math.round(d / 30); return { en: `${m} months`, zh: `${m} 个月` } }
  const y = Math.round(d / 365)
  return { en: y === 1 ? 'a year' : `${y} years`, zh: `${y} 年` }
}

const SEASON_LINE: Record<Season, { en: string; zh: string }> = {
  spring: { en: 'Spring has come to the window.', zh: '窗外已经是春天了。' },
  summer: { en: 'It is summer outside the window.', zh: '窗外是夏天了。' },
  autumn: { en: 'The window shows autumn now.', zh: '窗外已经入秋了。' },
  winter: { en: 'Winter at the window.', zh: '窗外是冬天了。' },
}

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/**
 * The lines for this return. `last` is when the owner was last here (null on the very first visit: then there is nothing to
 * compare with, so nothing is said). `now` is the real or demo time.
 */
export function welcomeBack(p: Pick<Project, 'privateHome' | 'posts'>, last: Date | null, now: Date): Note[] {
  if (!last || last.getTime() > now.getTime()) return []
  const out: Note[] = []
  const away = awayPhrase(now.getTime() - last.getTime())

  // 1. A date the owner wrote down, today. Always worth saying, even when they were only gone for an hour.
  const today = ymd(now)
  for (const d of p.privateHome?.dates ?? []) {
    if (d.day.slice(5) === today.slice(5)) {
      const years = now.getFullYear() - Number(d.day.slice(0, 4))
      out.push({
        id: `date-${d.id}`,
        en: years > 0 ? `Today is “${d.name}”, ${years === 1 ? 'a year' : `${years} years`} on.` : `Today is “${d.name}”.`,
        zh: years > 0 ? `今天是「${d.name}」，已经过去 ${years} 年了。` : `今天是「${d.name}」。`,
        from: 'you',
      })
    }
  }

  // 2. The same day last year, if the owner wrote something that day. A real post of theirs, quoted by title only.
  const lastYear = `${now.getFullYear() - 1}-${today.slice(5)}`
  const wrote = p.posts.find((x) => x.createdAt.slice(0, 10) === lastYear)
  if (wrote) out.push({ id: 'last-year', en: `A year ago today you wrote “${wrote.title}”.`, zh: `一年前的今天，你写下了「${wrote.title}」。`, from: 'you' })

  if (away) {
    // 3. The season, but only when it has actually changed since the last visit (so it is a thing that happened, not a thing said every time).
    const s0 = seasonOf(last.getMonth()), s1 = seasonOf(now.getMonth())
    if (s0 !== s1) out.push({ id: 'season', ...SEASON_LINE[s1], from: 'world' })

    // 4. The jar: if the owner has caught fireflies, the garden remembers it, once a long absence has gone by.
    const flies = countKeeps(p, 'firefly')
    if (flies > 0 && now.getTime() - last.getTime() >= 3 * DAY) {
      out.push({ id: 'jar', en: `The jar on the hill still holds ${flies === 1 ? 'your firefly' : `your ${flies} fireflies`}.`, zh: `山丘上的罐子里，还留着你的 ${flies} 只萤火虫。`, from: 'world' })
    }
  }

  // After a real absence the greeting comes first, then what is true about it. Nothing is asked of them.
  if (away && now.getTime() - last.getTime() >= 2 * DAY) {
    out.unshift({ id: 'welcome', en: `Welcome back. It has been ${away.en}, and nothing needed you.`, zh: `欢迎回来。已经 ${away.zh} 了，什么都没有等着你。`, from: 'world' })
  }
  return out.slice(0, 3)
}
