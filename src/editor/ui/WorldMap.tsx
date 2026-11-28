import { useEffect, useState } from 'preact/hooks'
import { PLACE_IDS, PLACES_DEF, type PlaceId } from '../../world/places.ts'
import { useLang } from '../i18n.ts'

/**
 * The map of the world. You can walk everywhere, but a map is also the quickest way to get somewhere, and the one place
 * that says plainly how many people are in each public place right now. Those numbers come from the server's count of
 * open connections; if the server cannot be reached the map says so instead of showing a number.
 */
export function WorldMap(props: { here: PlaceId; onGo: (to: PlaceId) => void; onClose: () => void }) {
  const zh = useLang() === 'zh'
  const [counts, setCounts] = useState<Record<string, number> | null>(null)
  useEffect(() => {
    let live = true
    const load = () =>
      fetch(new URL('api/presence', document.baseURI), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((j: { places: Record<string, number> }) => live && setCounts(j.places))
        .catch(() => live && setCounts(null))
    void load()
    const id = window.setInterval(load, 5000)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      live = false
      window.clearInterval(id)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  const edges: [PlaceId, PlaceId][] = []
  for (const id of PLACE_IDS) for (const p of PLACES_DEF[id].portals) if (PLACE_IDS.indexOf(id) < PLACE_IDS.indexOf(p.to)) edges.push([id, p.to])
  return (
    <div class="worldmap" role="dialog" aria-modal="true" aria-label={zh ? '世界地图' : 'World map'}>
      <div class="worldmap-card">
        <header>
          <h2>{zh ? '世界地图' : 'World map'}</h2>
          <button type="button" class="directory-close" onClick={props.onClose} aria-label={zh ? '关闭' : 'Close'}>×</button>
        </header>
        <div class="worldmap-board">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {edges.map(([a, b]) => (
              <line key={a + b} x1={PLACES_DEF[a].map.x * 100} y1={PLACES_DEF[a].map.y * 100} x2={PLACES_DEF[b].map.x * 100} y2={PLACES_DEF[b].map.y * 100} />
            ))}
          </svg>
          {PLACE_IDS.map((id) => {
            const d = PLACES_DEF[id]
            const n = d.presence ? counts?.[d.presence] : undefined
            return (
              <button
                key={id}
                type="button"
                class={`worldmap-node${props.here === id ? ' is-here' : ''}${d.presence ? ' is-public' : ''}`}
                style={{ left: `${d.map.x * 100}%`, top: `${d.map.y * 100}%` }}
                onClick={() => props.onGo(id)}
                aria-current={props.here === id ? 'location' : undefined}
              >
                <b>{zh ? d.name.zh : d.name.en}</b>
                <span>
                  {props.here === id ? (zh ? '你在这里' : 'you are here') : d.presence ? (n === undefined ? (zh ? '人数未知' : 'count unavailable') : n === 0 ? (zh ? '现在没人' : 'nobody right now') : zh ? `${n} 人` : `${n} here`) : zh ? '只有你' : 'private'}
                </span>
              </button>
            )
          })}
        </div>
        <p class="muted small">{zh ? '人数是此刻真实打开的连接数。' : 'Counts are the connections actually open right now.'}</p>
      </div>
    </div>
  )
}
