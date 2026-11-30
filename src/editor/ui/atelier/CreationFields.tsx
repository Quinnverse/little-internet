import { useState } from 'preact/hooks'
import { archiveLabel } from '../../../core/archive.ts'
import type { WidgetContent } from '../../../core/design.ts'
import type { Post } from '../../../core/schema.ts'
import { setVisibility } from '../../commands.ts'
import { ts } from '../../i18nSite.ts'
import { Field, formatDate, type Ctx } from '../common.tsx'

type Creation = Extract<WidgetContent, { type: 'creation' }>

/**
 * Inspector fields of a creation component: pick one of the owner's entries to show as a card.
 * Choosing a PRIVATE entry never makes it public by itself: a consent step asks first, and only the
 * existing setVisibility command (which refuses gifts the sender did not allow to be shared) changes it.
 * Saying no leaves the entry private and the component pointing at nothing.
 */
export function CreationFields(props: { ctx: Ctx; c: Creation; setC: (c: WidgetContent, key: string) => boolean }) {
  const { ctx, c, setC } = props
  const lang = ctx.project.site.lang
  const [asking, setAsking] = useState<string | null>(null)
  const posts = [...ctx.project.posts].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  const current = c.postId ? ctx.project.posts.find((p) => p.id === c.postId) : undefined
  const asked = asking ? ctx.project.posts.find((p) => p.id === asking) : undefined
  const shareable = (p: Post) => p.kind !== 'gift' || ctx.project.gifts.some((g) => g.postId === p.id && g.shareable)

  const point = (id: string) => setC({ ...c, postId: id }, 'post')

  const choose = (p: Post) => {
    if (p.visibility === 'public') {
      setAsking(null)
      point(p.id)
    } else if (!shareable(p)) {
      ctx.toast(ts('cr.giftBlocked'), 'error')
    } else {
      setAsking(p.id)
    }
  }

  const consent = () => {
    if (!asked) return
    const r = ctx.apply(setVisibility(asked.id, 'public'))
    if (!r.ok) {
      ctx.toast(r.reason, 'error')
      setAsking(null)
      return
    }
    point(asked.id)
    ctx.toast(ts('cr.nowPublic', { title: asked.title || formatDate(asked.createdAt) }))
    setAsking(null)
  }

  const decline = () => {
    setAsking(null)
    ctx.toast(ts('cr.kept'))
  }

  return (
    <>
      <span class="field-label">{ts('cr.entry')}</span>
      {posts.length === 0 && <p class="muted small">{ts('cr.noEntries')}</p>}
      <div class="pick-list" role="radiogroup" aria-label={ts('cr.pick')}>
        {posts.map((p) => (
          <label class="switch-row" key={p.id}>
            <input type="radio" name="creation-entry" checked={c.postId === p.id || asking === p.id} disabled={p.visibility === 'private' && !shareable(p)} onChange={() => choose(p)} />
            <span>
              {p.title || formatDate(p.createdAt)} <span class="muted small">{archiveLabel(`kind.${p.kind}`, lang)} · {formatDate(p.createdAt)} · {p.visibility === 'public' ? ts('cr.public') : ts('cr.private')}</span>
            </span>
          </label>
        ))}
      </div>

      {asked && (
        <div class="card at-confirm" role="alertdialog" aria-label={ts('cr.consentTitle')}>
          <p><strong>{ts('cr.consentTitle')}</strong></p>
          <p class="muted small">{ts('cr.consentBody', { title: asked.title || formatDate(asked.createdAt) })}</p>
          <div class="choice-row">
            <button type="button" class="btn btn-primary btn-small" onClick={consent}>{ts('cr.consentYes')}</button>
            <button type="button" class="btn btn-small" onClick={decline}>{ts('cr.consentNo')}</button>
          </div>
        </div>
      )}

      {c.postId && !current && <p class="muted small" role="status">{ts('cr.missing')}</p>}
      {current && current.visibility === 'private' && (
        <div role="status">
          <p class="muted small">{ts('cr.hiddenWhilePrivate')}</p>
          {shareable(current) && (
            <button type="button" class="btn btn-small" onClick={() => setAsking(current.id)}>{ts('cr.consentYes')}</button>
          )}
        </div>
      )}

      <label class="switch-row">
        <input type="checkbox" checked={c.showImage} onChange={(e) => setC({ ...c, showImage: e.currentTarget.checked }, 'img')} />
        <span>{ts('cr.showImage')}</span>
      </label>
      <Field label={ts('cr.caption')}>
        <input value={c.caption ?? ''} maxLength={200} onInput={(e) => setC({ ...c, caption: e.currentTarget.value }, 'cap')} />
      </Field>
    </>
  )
}
