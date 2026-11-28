import { useEffect, useRef } from 'preact/hooks'
import { Icon, type IconName } from './icons.tsx'

/**
 * Navigation that stays out of the room.
 *
 * Four places (Home, Decorate, Bag, World) each open a small tray of what lives there, anchored over the dock. Nothing
 * here is a page: picking an item closes the tray and goes to the object or sheet it names. Every destination is
 * also listed in `FeatureDirectory`, so nothing depends on guessing which tray holds it.
 */

export type NavItem = {
  id: string
  icon: IconName
  en: string
  zh: string
  /** One short line for the directory, so people can search by what they want to do. */
  hintEn: string
  hintZh: string
  badge?: number
  run: () => void
}
export type NavGroup = { id: 'home' | 'decorate' | 'bag' | 'world'; icon: IconName; en: string; zh: string; items: NavItem[] }

export function Tray(props: { group: NavGroup; zh: boolean; onPick: (i: NavItem) => void; onClose: () => void; onDirectory: () => void }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    first.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') props.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const label = props.zh ? props.group.zh : props.group.en
  return (
    <>
      <div class="tray-away" onPointerDown={props.onClose} aria-hidden="true" />
      <div class={`tray tray-${props.group.id}`} role="menu" aria-label={label}>
        {props.group.items.map((it, i) => (
          <button key={it.id} ref={i === 0 ? first : undefined} type="button" role="menuitem" class="tray-item" onClick={() => props.onPick(it)}>
            <Icon name={it.icon} size={22} />
            <span class="tray-label">{props.zh ? it.zh : it.en}</span>
            {!!it.badge && <span class="badge-count" aria-label={`${it.badge} new`}>{it.badge}</span>}
          </button>
        ))}
        <button type="button" class="tray-all" onClick={props.onDirectory}>{props.zh ? '全部功能' : 'All features'}</button>
      </div>
    </>
  )
}

/** Every feature, by what it is for. The backup for anyone who cannot find something, and for keyboard and screen reader users. */
export function FeatureDirectory(props: { groups: NavGroup[]; zh: boolean; onPick: (i: NavItem) => void; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') props.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const zh = props.zh
  return (
    <div class="directory" role="dialog" aria-modal="false" aria-label={zh ? '全部功能' : 'Everything you can do here'}>
      <header class="directory-head">
        <h2>{zh ? '这里能做的一切' : 'Everything you can do here'}</h2>
        <button ref={closeRef} type="button" class="directory-close" onClick={props.onClose} aria-label={zh ? '关闭' : 'Close'}>×</button>
      </header>
      <div class="directory-body">
        {props.groups.map((g) => (
          <section key={g.id} aria-label={zh ? g.zh : g.en}>
            <h3><Icon name={g.icon} size={16} /> {zh ? g.zh : g.en}</h3>
            <ul>
              {g.items.map((it) => (
                <li key={it.id}>
                  <button type="button" class="directory-item" onClick={() => props.onPick(it)}>
                    <Icon name={it.icon} size={20} />
                    <span>
                      <b>{zh ? it.zh : it.en}</b>
                      <em>{zh ? it.hintZh : it.hintEn}</em>
                    </span>
                    {!!it.badge && <span class="badge-count">{it.badge}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
