import type { BooCard } from '../core/boo.ts'

/**
 * Optional language-model adapter for Boo. OFF by default. The local brain (src/core/boo.ts) always answers
 * first; a model can only REPHRASE that answer in a warmer voice. It cannot search, decide or change anything.
 *
 * Privacy rules enforced here (and tested against a mock server):
 *  1. Nothing is sent unless the owner turned the model on AND typed an endpoint themselves.
 *  2. By default only the owner's question and Boo's already-written reply TEXT are sent, never record cards,
 *     titles, bodies, tags or fields. Sending record text needs a second, separate consent switch.
 *  3. Only https endpoints (or http://localhost for development) are accepted; the key lives in this browser only.
 *  4. Any failure, timeout or odd answer falls back silently to the local reply.
 */

export type ModelSettings = {
  enabled: boolean
  endpoint: string
  model: string
  apiKey: string
  /** Second consent: allow the excerpts of matched records to be sent along. */
  sendRecordText: boolean
  /**
   * 'warm' keeps the local brain in charge and lets the model reword its answer.
   * 'chat' lets the model hold the conversation itself, with the local answer as a fallback.
   */
  mode: 'warm' | 'chat'
}

export const MODEL_OFF: ModelSettings = { enabled: false, endpoint: '', model: '', apiKey: '', sendRecordText: false, mode: 'warm' }

/** One line of the conversation, kept so the model can answer the next line in context. */
export type ChatTurn = { role: 'user' | 'assistant'; content: string }
const KEY = 'li-boo-model'

export function loadModelSettings(): ModelSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ModelSettings> | null
    const mode = raw?.mode === 'chat' ? 'chat' : 'warm'
    return { ...MODEL_OFF, ...(raw ?? {}), enabled: !!raw?.enabled, sendRecordText: !!raw?.sendRecordText, mode }
  } catch {
    return MODEL_OFF
  }
}

export function saveModelSettings(s: ModelSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* ignore */
  }
}

export function endpointAllowed(url: string): boolean {
  try {
    const u = new URL(url)
    if (u.username || u.password) return false
    return u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'))
  } catch {
    return false
  }
}

/** What would be sent for a turn, so the UI can show it to the owner before and after. */
export function buildPayload(s: ModelSettings, question: string, localReply: string, cards: BooCard[], petName: string, lang: 'en' | 'zh') {
  const system =
    lang === 'zh'
      ? `你是${petName}，一只住在主人家里的温柔小幽灵。只用主人的语言，用一两句话，把“草稿回复”改写得更温暖自然。不要增加草稿里没有的事实，不要提建议或诊断，不要假装执行了任何操作。`
      : `You are ${petName}, a gentle little ghost who lives in the owner's home. Rewrite the DRAFT REPLY in one or two warm, natural sentences, in the owner's language. Do not add facts that are not in the draft, do not give advice or diagnoses, and never claim to have done anything.`
  const parts = [`Owner's message: ${question}`, `DRAFT REPLY: ${localReply}`]
  if (s.sendRecordText && cards.length) parts.push(`Matched records:\n${cards.map((c) => `- ${c.title} (${c.date}): ${c.excerpt}`).join('\n')}`)
  return { model: s.model, temperature: 0.6, max_tokens: 160, messages: [{ role: 'system', content: system }, { role: 'user', content: parts.join('\n\n') }] }
}

/**
 * The base URL of an OpenAI-compatible endpoint, so we can ask the server what models it has.
 * The path is kept as it is — only the chat part is trimmed — because the model list lives next to it
 * (…/v1/chat/completions → …/v1/models).
 */
export function baseUrlOf(endpoint: string): string | null {
  try {
    const u = new URL(endpoint)
    return `${u.origin}${u.pathname.replace(/\/chat\/completions\/?$/, '')}`
  } catch {
    return null
  }
}

/** Ollama-style model list, used by the "use the model on this computer" button. */
export async function listModels(endpoint: string, doFetch: typeof fetch = fetch, timeoutMs = 4000): Promise<string[]> {
  const base = baseUrlOf(endpoint)
  if (!base) return []
  try {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), timeoutMs)
    const r = await doFetch(`${base.replace(/\/$/, '')}/models`, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
    clearTimeout(timer)
    if (!r.ok) return []
    const j = (await r.json()) as { data?: { id?: string }[]; models?: { name?: string }[] }
    const ids = (j.data ?? []).map((m) => m.id ?? '').filter(Boolean)
    const names = (j.models ?? []).map((m) => m.name ?? '').filter(Boolean)
    return [...new Set([...ids, ...names])]
  } catch {
    return []
  }
}

/** The conversation the model is given, plus the owner's new line. */
export function buildChatPayload(s: ModelSettings, question: string, history: readonly ChatTurn[], petName: string, lang: 'en' | 'zh') {
  const system =
    lang === 'zh'
      ? `你是${petName}，住在主人家里的温柔小幽灵。用主人的语言回答，一到三句，像朋友一样自然。你知道这个家的基本情况：主人正在布置自己的小家，房间里有书桌、日记、电脑、留声机、信箱和好友的礼物。你可以闲聊、安慰、追问，但不能编造事实、不能声称已经替你做了什么、不能给出医疗或法律建议。`
      : `You are ${petName}, a gentle little ghost who lives in the owner's home. Answer in the owner's language, in one to three sentences, like a friend. You know this home: the owner is moving in, and the rooms hold a desk, a diary, a computer, an answering machine, a letter box and gifts from friends. You may chat, comfort and ask questions, but never invent facts, never claim to have done something for the owner, and never give medical or legal advice.`
  const recent = history.slice(-8).map((t) => ({ role: t.role, content: t.content }))
  return {
    model: s.model,
    temperature: 0.7,
    max_tokens: 220,
    messages: [{ role: 'system', content: system }, ...recent, { role: 'user', content: question }],
  }
}

/**
 * One turn of real conversation with the model. The history is returned with the answer so the caller can
 * keep it; a failure returns the local reply and leaves the history alone, so a flaky model never eats
 * the conversation.
 */
export async function chat(
  s: ModelSettings,
  question: string,
  history: readonly ChatTurn[],
  localReply: string,
  petName: string,
  lang: 'en' | 'zh',
  doFetch: typeof fetch = fetch,
  timeoutMs = 20000,
): Promise<{ text: string; history: ChatTurn[] }> {
  if (!s.enabled || !s.endpoint || !endpointAllowed(s.endpoint)) return { text: localReply, history: [...history] }
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const r = await doFetch(s.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(s.apiKey ? { Authorization: `Bearer ${s.apiKey}` } : {}) },
      body: JSON.stringify(buildChatPayload(s, question, history, petName, lang)),
      signal: ctl.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!r.ok) return { text: localReply, history: [...history] }
    const j = (await r.json()) as { choices?: { message?: { content?: unknown } }[] }
    const out = j.choices?.[0]?.message?.content
    if (typeof out !== 'string') return { text: localReply, history: [...history] }
    const text = out.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim()
    if (!text || text.length > 2000) return { text: localReply, history: [...history] }
    return {
      text,
      history: [...history, { role: 'user' as const, content: question }, { role: 'assistant' as const, content: text }].slice(-16),
    }
  } catch {
    return { text: localReply, history: [...history] }
  } finally {
    clearTimeout(timer)
  }
}

export async function rephrase(
  s: ModelSettings,
  question: string,
  localReply: string,
  cards: BooCard[],
  petName: string,
  lang: 'en' | 'zh',
  doFetch: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<string> {
  if (!s.enabled || !s.endpoint || !endpointAllowed(s.endpoint)) return localReply
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const r = await doFetch(s.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(s.apiKey ? { Authorization: `Bearer ${s.apiKey}` } : {}) },
      body: JSON.stringify(buildPayload(s, question, localReply, cards, petName, lang)),
      signal: ctl.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!r.ok) return localReply
    const j = (await r.json()) as { choices?: { message?: { content?: unknown } }[] }
    const out = j.choices?.[0]?.message?.content
    if (typeof out !== 'string') return localReply
    const text = out.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim()
    return text && text.length <= 600 ? text : localReply
  } catch {
    return localReply
  } finally {
    clearTimeout(timer)
  }
}
