import { useEffect, useMemo, useState } from 'preact/hooks'
import { welcomeBack } from '../../core/welcome.ts'
import { useLang } from '../i18n.ts'
import { enterHome } from '../visits.ts'
import type { Ctx } from './common.tsx'

/**
 * What the home says when you come back. A few quiet lines that fade by themselves (or on a tap); see core/welcome.ts for
 * what is allowed to be said. It never blocks the room and never asks for anything.
 *
 * The visit is read once, when the home opens. Lines that come from the world ("the window", "the jar") are marked as the
 * world's; lines from the owner's own dates and posts are marked as theirs. Nothing is ever attributed to another person.
 */
export function WelcomeBack(props: { ctx: Ctx }) {
  const zh = useLang() === 'zh'
  const visit = useMemo(() => {
    try {
      return enterHome(localStorage, window.location.search, new Date())
    } catch {
      return { last: null, now: new Date(), demo: false }
    }
    // Once per opening of the home: later edits to the project must not re-greet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const notes = useMemo(() => welcomeBack(props.ctx.project, visit.last, visit.now), [visit])
  const [shown, setShown] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (!notes.length) return
    const a = window.setTimeout(() => setShown(true), 3200)
    const b = window.setTimeout(() => setGone(true), 3200 + 12000)
    return () => { window.clearTimeout(a); window.clearTimeout(b) }
  }, [notes.length])

  if (!notes.length || !shown || gone) return null
  return (
    <div class="welcome-back" role="status" aria-live="polite" onClick={() => setGone(true)}>
      {visit.demo && <span class="wb-demo">{zh ? '演示时钟' : 'demo clock'}</span>}
      {notes.map((n) => (
        <p key={n.id} class={`wb-${n.from}`}>
          <i aria-hidden="true">{n.from === 'world' ? '◦' : '·'}</i>
          {zh ? n.zh : n.en}
        </p>
      ))}
    </div>
  )
}
