import { archiveLabel, EMPTY_FILTER, filledFields, filterPosts, parseTags, POST_KINDS, type ArchiveFilter, type PostKind } from './archive.ts'
import type { Post } from './schema.ts'

/**
 * Boo's local brain. Pure and deterministic: no network, no model, no randomness.
 *
 *   understand(text, context, posts, lang, now) → reply (+ new context)
 *
 * It only ever sees the OWNER's own records (the editor passes them in); the visitor's Boo has no access to this
 * module. Anything that would change content, tags, stars or visibility comes back as a *proposal* with the list
 * of affected records. Nothing is changed until the owner confirms in the UI.
 */

export type BooLang = 'en' | 'zh'

export type BooCard = { postId: string; title: string; date: string; excerpt: string; kind: PostKind; visibility: Post['visibility'] }

export type BooAction =
  | { type: 'visibility'; ids: string[]; to: 'public' | 'private' }
  | { type: 'tag'; ids: string[]; tag: string }
  | { type: 'star'; ids: string[] }

export type BooProposal = { action: BooAction; summary: string; affected: BooCard[] }

export type BooReply = {
  text: string
  cards: BooCard[]
  proposal?: BooProposal
  /** Short follow-up suggestions shown as buttons. */
  chips: string[]
  /** A hint for the UI: write something now, open the decorate mode, etc. */
  open?: 'write' | 'decorate' | 'archive'
}

export type BooContext = {
  filter: ArchiveFilter
  /** Free-text query of the last search (so "more" and "only private" continue it). */
  query: string
  /** Post ids shown last, in order; "make these private" refers to them. */
  shown: string[]
  offset: number
}

export const EMPTY_CONTEXT: BooContext = { filter: { ...EMPTY_FILTER }, query: '', shown: [], offset: 0 }

// ------------------------------------------------------------------ text helpers

const STOP_EN = new Set(['the', 'a', 'an', 'my', 'me', 'i', 'of', 'to', 'in', 'on', 'about', 'did', 'do', 'what', 'when', 'where', 'was', 'were', 'is', 'are', 'it', 'that', 'this', 'these', 'those', 'write', 'wrote', 'written', 'show', 'find', 'search', 'look', 'for', 'up', 'any', 'all', 'and', 'or', 'with', 'have', 'had', 'tell', 'please', 'can', 'you', 'remember', 'recall', 'notes', 'note', 'entries', 'entry', 'records', 'record', 'from', 'last', 'this', 'week', 'month', 'year', 'again', 'more'])
const STOP_ZH = ['我', '的', '了', '是', '在', '吗', '呢', '啊', '吧', '什么', '时候', '哪些', '哪里', '有没有', '有', '找', '搜索', '搜', '查', '看看', '看', '关于', '记录', '写过', '写', '请', '帮我', '一下', '那些', '这些', '给我', '告诉我', '还']

const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()

const hasCjk = (s: string) => /[\u3400-\u9fff]/.test(s)

/** Search terms from a free sentence: stop words removed; CJK text is matched as whole phrases and bigrams. */
export function searchTerms(input: string): string[] {
  let s = norm(input).replace(/[?？!！。,.，、;；:："“”'’()（）]/g, ' ')
  for (const w of STOP_ZH) s = s.split(w).join(' ')
  const terms = new Set<string>()
  for (const part of s.split(/\s+/).filter(Boolean)) {
    if (hasCjk(part)) {
      const chars = [...part].filter((c) => /[\u3400-\u9fff0-9a-z]/.test(c))
      const whole = chars.join('')
      if (whole.length >= 2) terms.add(whole)
      if (whole.length === 1) terms.add(whole)
      for (let i = 0; i + 1 < chars.length; i++) terms.add(chars[i]! + chars[i + 1]!)
    } else if (!STOP_EN.has(part) && part.length >= 2) terms.add(part)
  }
  return [...terms]
}

function scorePost(p: Post, terms: string[]): number {
  if (!terms.length) return 0
  const title = norm(p.title)
  const tags = p.tags.join(' ')
  const fields = filledFields(p).map((f) => norm(f.value)).join(' ')
  const body = norm(p.body)
  let score = 0
  for (const t of terms) {
    if (title.includes(t)) score += 4
    if (tags.includes(t)) score += 4
    if (fields.includes(t)) score += 3
    if (body.includes(t)) score += 1 + Math.min(2, body.split(t).length - 2)
  }
  return score
}

function excerptAround(p: Post, terms: string[]): string {
  const text = [p.fields.quote, p.body].filter(Boolean).join(' · ').replace(/\s+/g, ' ').trim() || p.title
  const low = text.toLowerCase()
  let at = -1
  for (const t of terms) {
    const i = low.indexOf(t)
    if (i >= 0 && (at < 0 || i < at)) at = i
  }
  const start = Math.max(0, (at < 0 ? 0 : at) - 40)
  const slice = text.slice(start, start + 140)
  return `${start > 0 ? '…' : ''}${slice}${start + 140 < text.length ? '…' : ''}`
}

export function toCard(p: Post, terms: string[] = []): BooCard {
  return { postId: p.id, title: p.title || p.createdAt.slice(0, 10), date: p.createdAt.slice(0, 10), excerpt: excerptAround(p, terms), kind: p.kind, visibility: p.visibility }
}

// ------------------------------------------------------------------ time ranges

function rangeFor(s: string, now: Date): { from: string; to: string; label: [string, string] } | null {
  const day = (d: Date) => d.toISOString().slice(0, 10)
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const dow = (startOfDay.getUTCDay() + 6) % 7 // Monday = 0
  const monday = new Date(startOfDay.getTime() - dow * 86400000)
  const plus = (d: Date, n: number) => new Date(d.getTime() + n * 86400000)
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  const lastDay = (yy: number, mm: number) => new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  if (/last week|上周|上星期/.test(s)) return { from: day(plus(monday, -7)), to: day(plus(monday, -1)), label: ['last week', '上周'] }
  if (/this week|本周|这周|这星期/.test(s)) return { from: day(monday), to: day(plus(monday, 6)), label: ['this week', '本周'] }
  if (/last month|上个月|上月/.test(s)) {
    const py = m === 0 ? y - 1 : y
    const pm = m === 0 ? 11 : m - 1
    return { from: `${py}-${pad(pm + 1)}-01`, to: `${py}-${pad(pm + 1)}-${pad(lastDay(py, pm))}`, label: ['last month', '上个月'] }
  }
  if (/this month|这个月|本月/.test(s)) return { from: `${y}-${pad(m + 1)}-01`, to: `${y}-${pad(m + 1)}-${pad(lastDay(y, m))}`, label: ['this month', '这个月'] }
  if (/last year|去年/.test(s)) return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, label: ['last year', '去年'] }
  if (/this year|今年/.test(s)) return { from: `${y}-01-01`, to: `${y}-12-31`, label: ['this year', '今年'] }
  if (/yesterday|昨天/.test(s)) return { from: day(plus(startOfDay, -1)), to: day(plus(startOfDay, -1)), label: ['yesterday', '昨天'] }
  if (/\btoday\b|今天/.test(s)) return { from: day(startOfDay), to: day(startOfDay), label: ['today', '今天'] }
  return null
}

const KIND_WORDS: [PostKind, RegExp][] = [
  ['reading', /reading note|book|read|阅读|读书|书摘|书/],
  ['outfit', /outfit|wear|clothes|穿搭|穿/],
  ['collection', /collection|collect|收藏/],
  ['memo', /memo|to-?do|reminder|备忘|待办/],
  ['photo', /photo|picture|照片|相片/],
  ['travel', /travel|trip|journey|旅行|旅游|出行/],
  ['diary', /diary|journal|日记/],
]

function kindIn(s: string): PostKind | null {
  for (const [k, re] of KIND_WORDS) if (re.test(s)) return k
  return null
}

// ------------------------------------------------------------------ the brain

const T = (lang: BooLang, en: string, zh: string) => (lang === 'zh' ? zh : en)

function chipsFor(lang: BooLang): string[] {
  return lang === 'zh' ? ['往年今日', '这个月我写了什么', '我有多少阅读笔记', '帮我找关于雨的记录'] : ['On this day', 'What did I write this month?', 'How many reading notes do I have?', 'Find notes about rain']
}

/**
 * Does this sentence ask about records? Shared by the companion layer (which must not swallow a real query)
 * and by the search fallback (which must not answer a chat line with "I can't find anything").
 */
const QUERY_RE = /#[^\s]+|记录|笔记|日记|照片|穿搭|收藏|备忘|写了|写过|写了什么|多少|几条|几篇|找|搜|查|看看|关于|私密|公开|标签|加星|这些|它们|only|private|public|\bmore\b|\btag\b|\bstar\b|\bmake\b|\bthese\b|\bthem\b|\bfind\b|\bsearch\b|\bshow\b|look for|about|how many|records?|notes?|posts?|\bwrote\b|\bwrite about\b/

export type BooInput = { text: string; ctx: BooContext; posts: readonly Post[]; lang: BooLang; now: Date; name: string; freeSlots?: number; decorCount?: number }

export function understand(i: BooInput): { reply: BooReply; ctx: BooContext } {
  const { posts, lang, now } = i
  const raw = i.text.trim()
  const s = norm(raw)
  const ctx = i.ctx
  const reply = (r: Partial<BooReply> & { text: string }, next: Partial<BooContext> = {}): { reply: BooReply; ctx: BooContext } => ({
    reply: { cards: [], chips: [], ...r },
    ctx: { ...ctx, ...next },
  })

  if (!s) return reply({ text: T(lang, 'I am listening.', '我在听。'), chips: chipsFor(lang) })

  // ---- greetings and small talk
  if (/^(hi|hello|hey|yo|good (morning|evening)|你好|嗨|哈喽|早|晚上好|在吗)/.test(s) && s.length <= 14) {
    const n = posts.length
    return reply({
      text: n
        ? T(lang, `Hi! I'm ${i.name}. I remember ${n} of your records. Ask me anything about them.`, `嗨！我是${i.name}。我记得你的 ${n} 条记录，随便问我。`)
        : T(lang, `Hi! I'm ${i.name}. Nothing is written yet. Whenever you like, we can start with one line.`, `嗨！我是${i.name}。现在还没有记录，想写的时候，从一句话开始就好。`),
      chips: n ? chipsFor(lang) : [T(lang, 'Write something', '写点什么')],
    })
  }
  // ---- being company. Boo is a housemate first and a search box second, so plain talk gets a plain answer
  // instead of "I can't find anything about that".
  const company = converse(s, i)
  if (company) return company

  if (/\bwho are you\b|\bwhat are you\b(?! doing)|你是谁|你是什么/.test(s))
    return reply({ text: T(lang, `I'm ${i.name}, a little ghost who lives in your home. I only know what you wrote, and I only read it on this device unless you connect a model.`, `我是${i.name}，住在你家里的小幽灵。我只知道你写过的东西，而且只在这台设备上读，除非你自己连接模型。`) })
  if (/thank|thanks|谢谢|谢了/.test(s)) return reply({ text: T(lang, 'Any time.', '随时。') })
  if (/help|what can you do|你能做什么|能做什么|你会什么|帮助/.test(s))
    return reply({
      text: T(
        lang,
        'Ask me to find records ("notes about rain"), look at a time ("what did I write last month?"), count things ("how many reading notes?"), or change several at once ("make these private"). I always show you what would change and wait for your yes.',
        '你可以让我找记录（“关于雨的记录”）、看某段时间（“上个月我写了什么”）、数一数（“有多少阅读笔记”），或一次改几条（“把这些设为私密”）。我总会先告诉你会改什么，等你点头。',
      ),
      chips: chipsFor(lang),
    })

  // ---- feelings: kind words, then an offer to write (never advice, never medical)
  if (/(i am|i'm|im|feel|feeling) (so |very |really )?(sad|tired|anxious|lonely|stressed|down|happy|excited|calm)|我(很|好|有点)?(难过|累|焦虑|孤独|压力|开心|高兴|平静)|心情不好/.test(s)) {
    const low = /sad|tired|anxious|lonely|stressed|down|难过|累|焦虑|孤独|压力|心情不好/.test(s)
    return reply({
      text: low
        ? T(lang, "I'm here. You don't have to fix anything. If you'd like, we can put a few words about it somewhere only you can read.", '我在这儿。不用马上解决什么。如果愿意，可以把几句话写在只有你能看到的地方。')
        : T(lang, "That's lovely to hear. Want to keep a line about it?", '真好。要不要留一句话记下来？'),
      chips: [T(lang, 'Write something', '写点什么')],
      open: 'write',
    })
  }

  if (/写封信|怎么写信|信件建议|make a letter|write a letter|letter idea/.test(s)) {
    return reply({ text: T(lang, 'Think of one moment you shared. Start with “I still remember…” and add a photo, a pressed flower sticker or your voice. You can choose a recipient in Letters when it feels ready.', '想一件你们一起经历的小事，从“我还记得……”写起。可以夹一张照片、贴一朵花，或者录下你的声音。写好后再去信件里选收件人。') })
  }

  // ---- decoration help (uses real counts from the room)
  if (/decorat|furniture|what should i put|装修|摆什么|家具|布置/.test(s) && !/note|record|记录|笔记/.test(s)) {
    const free = i.freeSlots ?? 0
    return reply({
      text: T(
        lang,
        free > 0
          ? `Your shelves and walls have ${free} free spots for keepsakes. Pick a keepsake when you save an entry, or open Decorate to move things around.`
          : 'Your keepsake spots are all used. Open Decorate to rearrange, or remove one you no longer want on display.',
        free > 0 ? `你的书架和墙面还有 ${free} 个空位可以放纪念物。保存记录时可以挑一个，或者进入装修模式调整布局。` : '纪念物的位置都用完了。进入装修模式调整布局，或者移走不想展示的。',
      ),
      chips: [T(lang, 'Open Decorate', '去装修')],
      open: 'decorate',
    })
  }

  // ---- continuing the last search
  if (/^(more|show more|next|还有吗|更多|再来|继续)/.test(s) && ctx.query + ctx.shown.join('') !== '') {
    return search({ ...i, text: ctx.query }, ctx.filter, ctx.query, ctx.offset + 3, true)
  }
  if (/only private|just private|只看私密|只要私密/.test(s)) return search({ ...i, text: ctx.query }, { ...ctx.filter, visibility: 'private' }, ctx.query, 0)
  if (/only public|just public|只看公开|只要公开/.test(s)) return search({ ...i, text: ctx.query }, { ...ctx.filter, visibility: 'public' }, ctx.query, 0)

  // ---- on this day
  if (/on this day|往年今日|去年的今天|历年今天|这一天/.test(s)) {
    const md = `${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`
    const hits = posts.filter((p) => p.createdAt.slice(5, 10) === md && p.createdAt.slice(0, 4) < String(now.getUTCFullYear()))
    return reply(
      {
        text: hits.length ? T(lang, `On this day in earlier years you wrote ${hits.length} ${hits.length === 1 ? 'record' : 'records'}:`, `往年的今天，你写过 ${hits.length} 条记录：`) : T(lang, 'Nothing from this day in earlier years yet.', '往年的今天还没有记录。'),
        cards: hits.slice(0, 3).map((p) => toCard(p)),
        chips: hits.length ? [T(lang, 'Make these private', '把这些设为私密')] : [],
      },
      { shown: hits.slice(0, 3).map((p) => p.id), offset: 0, query: '' },
    )
  }

  // ---- counting
  if (/how many|count|多少|几条|几篇|有几/.test(s)) {
    const k = kindIn(s)
    const list = k ? posts.filter((p) => p.kind === k) : [...posts]
    const priv = list.filter((p) => p.visibility === 'private').length
    const label = k ? archiveLabel(`kind.${k}`, lang) : T(lang, 'records', '记录')
    return reply({
      text: T(lang, `${list.length} ${label}${k ? '' : ''}: ${priv} private, ${list.length - priv} public.`, `${label}共 ${list.length} 条：${priv} 条私密，${list.length - priv} 条公开。`),
      chips: list.length ? [T(lang, `Show ${label}`, `看看${label}`)] : [],
    }, k ? { filter: { ...EMPTY_FILTER, kind: k }, query: '', shown: [], offset: 0 } : {})
  }

  // ---- actions (always a proposal, never executed here)
  const act = /make (these|them|those|it) (private|public)|设为(私密|公开)|变成(私密|公开)|(these|them|those|这些|它们).{0,6}(private|public|私密|公开)/.exec(s)
  if (act) {
    const to: 'public' | 'private' = /public|公开/.test(act[0]) ? 'public' : 'private'
    return propose(i, { type: 'visibility', ids: ctx.shown, to }, to === 'public'
      ? T(lang, 'Make these public (visitors to your website will be able to read them)', '设为公开（访问你网站的人将能读到）')
      : T(lang, 'Make these private (they will disappear from your website the next time it is published)', '设为私密（下次发布时会从你的网站消失）'))
  }
  const tagM = /(?:tag|label) (?:these|them|those|it)(?: as| with)? #?([^\s]+)|给(?:这些|它们)?(?:加|打)(?:上)?(?:标签)?[ ：:]*#?([^\s]+)/.exec(raw)
  if (tagM) {
    const [tag] = parseTags(tagM[1] ?? tagM[2] ?? '')
    if (!tag) return reply({ text: T(lang, 'Which tag? For example "tag these #rain".', '加什么标签？比如“给这些加标签 雨天”。') })
    return propose(i, { type: 'tag', ids: ctx.shown, tag }, T(lang, `Add the tag #${tag}`, `添加标签 #${tag}`))
  }
  if (/star (these|them|those|it)|给(这些|它们)?加星|加星标/.test(s)) return propose(i, { type: 'star', ids: ctx.shown }, T(lang, 'Star these', '给这些加星标'))

  // ---- search (also the fallback for anything else with meaningful words)
  const kind = kindIn(s)
  const range = rangeFor(s, now)
  const filter: ArchiveFilter = { ...EMPTY_FILTER, ...(kind ? { kind } : {}), ...(range ? { from: range.from, to: range.to } : {}) }
  const terms = searchTerms(
    s
      .replace(/last week|this week|last month|this month|last year|this year|yesterday|today|上周|本周|这周|上个月|这个月|本月|去年|今年|昨天|今天/g, ' ')
      .replace(new RegExp(KIND_WORDS.map(([, re]) => re.source).join('|'), 'g'), ' '),
  )
  const tagOnly = /^#(\S+)$/.exec(raw)
  if (tagOnly) filter.tag = parseTags(tagOnly[1]!)[0] ?? ''
  return search(i, filter, tagOnly ? '' : terms.join(' '), 0, false, range?.label, !QUERY_RE.test(s))
}

/**
 * Plain talk. Boo lives in the room, so "你在干嘛", "我回来了", "晚安" deserve an answer from a housemate,
 * not a failed search. Returns null when the sentence is a question about records, which the caller handles.
 * Deterministic: the same words at the same hour always give the same answer.
 */
function converse(s: string, i: BooInput): { reply: BooReply; ctx: BooContext } | null {
  const { lang } = i
  const h = i.now.getHours()
  const when = h < 5 ? T(lang, 'this quiet hour', '这个最安静的时辰') : h < 11 ? T(lang, 'the morning light', '早晨的光') : h < 17 ? T(lang, 'the afternoon light', '下午的光') : T(lang, 'the evening light', '傍晚的光')
  const out = (text: string, chips: string[] = chipsFor(lang), open?: BooReply['open']) => ({ reply: { text, cards: [], chips, ...(open ? { open } : {}) }, ctx: i.ctx })

  // Anything that looks like a question about records stays with the archive search.
  if (QUERY_RE.test(s)) return null

  if (/(what are you doing|what r u doing|what are you up to|你在干嘛|你在干什么|干什么呢|忙什么)/.test(s))
    return out(T(lang, `Watching ${when} move across your floor. I'm not doing much — that's the good part. How is your day going?`, `在看${when}在地板上挪。没做什么，这样挺好。你今天怎么样？`))

  if (/(i miss you|miss you|love you|喜欢你|爱你|想你)/.test(s))
    return out(T(lang, "I'm right here. When you're out, I count the books on your shelf and wait for the door.", '我在这儿。你出门的时候，我就数书架上的书，等你开门。'))

  if (/(good ?night|goodnight|晚安|睡了|去睡)/.test(s))
    return out(T(lang, "Good night. I'll leave a small light on, so you can find your way back.", '晚安。我给你留一盏小灯，回来时看得见路。'))

  if (/(i'?m back|im back|我回来了|我回来啦|到家了)/.test(s))
    return out(T(lang, 'Welcome home. The kettle is where you left it, and so am I.', '欢迎回家。水壶还在你放的地方，我也在。'))

  if (/(bored|so boring|无聊|好无聊)/.test(s))
    return out(T(lang, 'Then let us do one small thing: move a chair, write one line, or send someone a letter. Which one sounds least like a chore?', '那做一件小事吧：挪一把椅子、写一句话，或者给谁写封信。哪个听起来最不费劲？'), [T(lang, 'Decorate', '去装修'), T(lang, 'Write a line', '写一句'), T(lang, 'Letters', '信件')])

  if (/(how are you|how r u|你好吗|你怎么样|最近怎么样)/.test(s))
    return out(T(lang, 'I am well. The room is quiet and the light is where you left it. How have you been?', '我挺好的。房间很安静，光也在你留下的位置。你最近怎么样？'))

  if (/(stay with me|keep me company|陪我|陪我一会|别走)/.test(s))
    return out(T(lang, "I'm not going anywhere. Do your thing — I'll be quiet about it.", '我不走。你做你的事，我不吵。'))

  if (/(weather|下雨吗|天气)/.test(s))
    return out(T(lang, "I can't see outside — only the light that reaches the floor. It looks soft today.", '外面我看不见，只看得见落到地板上的光。今天的光很软。'))

  if (/(^\s*(ok|okay|yeah|yep|sure|hmm+|mm+|嗯+|哦+|好|行|可以|收到)\s*[。.!！]?$)/.test(s)) {
    if (i.ctx.query || i.ctx.shown.length) return out(T(lang, 'Want me to keep looking, or was that enough?', '要我接着找，还是这些就够了？'), [T(lang, 'More', '更多'), T(lang, 'Something else', '换个话题')])
    return out(T(lang, 'I am listening.', '我在听。'))
  }

  return null
}

function propose(i: BooInput, action: BooAction, summary: string): { reply: BooReply; ctx: BooContext } {
  const { lang } = i
  const ids = action.ids
  if (!ids.length) return { reply: { text: T(lang, 'Show me some records first (ask me to find them), then tell me what to do with them.', '先让我找出一些记录，再告诉我怎么处理它们。'), cards: [], chips: chipsFor(lang) }, ctx: i.ctx }
  const byId = new Map(i.posts.map((p) => [p.id, p]))
  const affected = ids.map((id) => byId.get(id)).filter((p): p is Post => !!p).map((p) => toCard(p))
  return {
    reply: { text: T(lang, 'Here is what I would do. Nothing changes until you confirm:', '我打算这样做，你确认之前不会改动任何东西：'), cards: [], chips: [], proposal: { action, summary, affected } },
    ctx: i.ctx,
  }
}

function search(i: BooInput, filter: ArchiveFilter, query: string, offset: number, continued = false, rangeLabel?: [string, string], soft = false): { reply: BooReply; ctx: BooContext } {
  const { lang, posts } = i
  const terms = searchTerms(query)
  const pool = filterPosts(posts, { ...filter, q: '' }, lang)
  const rank = (ts: string[]) => {
    const scored = pool.map((p) => ({ p, s: scorePost(p, ts) })).filter((x) => x.s > 0)
    scored.sort((a, b) => b.s - a.s || (a.p.createdAt < b.p.createdAt ? 1 : -1))
    return scored.map((x) => x.p)
  }
  let results: Post[]
  let usedTerms = terms
  if (terms.length) {
    results = rank(terms)
    // Chinese has no spaces: if the phrases found nothing, try the characters one by one ("下雨" finds "下了一点雨").
    if (!results.length && hasCjk(query)) {
      const chars = [...new Set([...query].filter((c) => /[\u3400-\u9fff]/.test(c) && !'的了是在吗呢啊吧我有'.includes(c)))]
      if (chars.length) {
        results = rank(chars)
        usedTerms = chars
      }
    }
  } else {
    results = pool
  }
  const page = results.slice(offset, offset + 3)
  const when = rangeLabel ? T(lang, ` from ${rangeLabel[0]}`, `（${rangeLabel[1]}）`) : ''
  const what = filter.kind !== 'all' ? archiveLabel(`kind.${filter.kind}`, lang) : T(lang, 'records', '记录')
  let text: string
  if (!results.length && soft && !rangeLabel) {
    // It was never a query. Say so like a housemate would, and offer a way in.
    return {
      reply: {
        text: T(lang, "I didn't quite follow that. We can look through your records, or just talk — which do you feel like?", '这句我没太跟上。我们可以翻翻记录，或者就聊聊——你更想哪个？'),
        cards: [],
        chips: [T(lang, 'Look through records', '翻记录'), T(lang, 'Just talk', '就聊聊'), T(lang, 'What can you do?', '你能做什么')],
      },
      ctx: i.ctx,
    }
  }
  if (!results.length) {
    text = terms.length
      ? T(
          lang,
          `I can't find anything about "${terms.join(' ')}"${when}. I only know what you wrote here — not the wider internet. Would you like to write a line about it?`,
          `我没找到关于“${terms.join(' ')}”的${what}${when}。我只知道你在家里写过的东西，外面的世界我不联网。要不要现在写一句？`,
        )
      : T(lang, `No ${what}${when} yet. Would you like to start one?`, `${when}还没有${what}。要不要现在开始第一条？`)
  } else if (continued && !page.length) {
    text = T(lang, "That's all I have for this.", '这些就是全部了。')
  } else if (terms.length) {
    text = T(lang, `I found ${results.length} ${results.length === 1 ? 'record' : 'records'} about "${terms.join(' ')}"${when}. ${offset ? 'More:' : 'The closest:'}`, `找到 ${results.length} 条关于“${terms.join(' ')}”的${what}${when}。${offset ? '更多：' : '最相关的：'}`)
  } else {
    text = T(lang, `${results.length} ${what}${when}. ${offset ? 'More:' : 'Newest first:'}`, `${when}共 ${results.length} 条${what}。${offset ? '更多：' : '按时间从新到旧：'}`)
  }
  const chips: string[] = []
  if (!results.length) chips.push(T(lang, 'Write a line', '写一句'), T(lang, 'What can you do?', '你能做什么'))
  if (offset + 3 < results.length) chips.push(T(lang, 'More', '更多'))
  if (page.length) chips.push(T(lang, 'Make these private', '把这些设为私密'), T(lang, 'Only private ones', '只看私密'))
  return {
    reply: { text, cards: page.map((p) => toCard(p, usedTerms)), chips },
    ctx: { filter, query, shown: page.length ? page.map((p) => p.id) : i.ctx.shown, offset },
  }
}

/** The kinds Boo can talk about (for the UI hint). */
export const BOO_KINDS = POST_KINDS
