import { useEffect, useState } from 'preact/hooks'
import { PLACE_IDS, PLACES_DEF, type PlaceId } from '../../world/places.ts'
import { useLang } from '../i18n.ts'

/**
 * The map of the world, drawn as a place rather than a menu.
 *
 * It is a hand-illustrated storybook map (one SVG, no bitmaps): paper ground, a pond by the lantern garden, a
 * stream through the plaza, a hill of stars at the top and the cottage at the bottom. The six nodes sit where the
 * places really sit relative to each other (home → yard → plaza, garden west, lawn east, hill north), so the map
 * and the walk agree. Node buttons are painted signposts, not white cards; the place you are in gets a warm ring.
 *
 * Counts are the server's open connections; when the server cannot be reached it says so instead of inventing a
 * number.
 */
export function WorldMap(props: { here: PlaceId; onGo: (to: PlaceId) => void; onClose: () => void }) {
  const zh = useLang() === 'zh'
  const [counts, setCounts] = useState<Record<string, number> | null>(null)
  const [bad, setBad] = useState(false)
  useEffect(() => {
    let live = true
    const load = () =>
      fetch(new URL('api/presence', document.baseURI), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((j: { places: Record<string, number> }) => {
          if (live) {
            setCounts(j.places)
            setBad(false)
          }
        })
        .catch(() => {
          if (live) {
            setCounts(null)
            setBad(true)
          }
        })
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

  // The real walking graph, drawn as soft curves instead of straight lines.
  const edges: [PlaceId, PlaceId][] = []
  for (const id of PLACE_IDS) for (const p of PLACES_DEF[id].portals) if (PLACE_IDS.indexOf(id) < PLACE_IDS.indexOf(p.to)) edges.push([id, p.to])
  const XY = (id: PlaceId) => [PLACES_DEF[id].map.x * 400, PLACES_DEF[id].map.y * 300] as const

  const stars: [number, number][] = [
    [70, 26], [120, 14], [186, 32], [250, 18], [318, 30], [352, 12], [28, 48], [210, 54], [286, 46], [160, 8],
  ]
  const trees: [number, number][] = [
    [30, 210], [58, 244], [96, 232], [352, 214], [300, 258], [372, 252], [140, 86], [258, 78], [20, 270], [384, 176],
  ]

  return (
    <div class="worldmap" role="dialog" aria-modal="true" aria-label={zh ? '世界地图' : 'World map'}>
      <div class="worldmap-card">
        <header>
          <div>
            <h2>{zh ? '世界地图' : 'World map'}</h2>
            <p class="worldmap-sub">{zh ? '一张手绘的小镇地图 · 点一个地方就走过去' : 'A hand-drawn map of the neighbourhood · tap a place to walk there'}</p>
          </div>
          <button type="button" class="directory-close" onClick={props.onClose} aria-label={zh ? '关闭' : 'Close'}>×</button>
        </header>
        <div class="worldmap-board">
          <svg class="worldmap-art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <defs>
              <linearGradient id="li-paper" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#f8eed9" />
                <stop offset="1" stop-color="#e9d5b3" />
              </linearGradient>
              <linearGradient id="li-water" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#a9cbd0" />
                <stop offset="1" stop-color="#7fb0bd" />
              </linearGradient>
              <linearGradient id="li-hill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#4c567f" />
                <stop offset="1" stop-color="#38415f" />
              </linearGradient>
              <filter id="li-grain">
                <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n" />
                <feColorMatrix in="n" type="saturate" values="0" />
                <feComponentTransfer>
                  <feFuncA type="linear" slope="0.05" />
                </feComponentTransfer>
              </filter>
            </defs>
            <rect width="400" height="300" fill="url(#li-paper)" />
            <rect width="400" height="300" filter="url(#li-grain)" opacity="0.8" />

            {/* the hill at the top: night, stars */}
            <path d="M0 0h400v78c-52 14-118 22-200 22S60 92 0 78z" fill="url(#li-hill)" />
            {stars.map(([x, y], i) => (
              <path key={i} d={`M${x} ${y - 3.5}l1.1 2.3 2.3 1.1-2.3 1.1-1.1 2.3-1.1-2.3-2.3-1.1 2.3-1.1z`} fill="#ffe6a8" opacity=".9" />
            ))}
            <circle cx="352" cy="52" r="11" fill="#fff3cf" opacity=".92" />
            <circle cx="356" cy="49" r="9" fill="#38415f" opacity=".3" />

            {/* pond and stream */}
            <path d="M18 118c18-22 52-26 74-6 14 13 6 30-12 34-22 5-48-2-62-14z" fill="url(#li-water)" />
            <path d="M40 128c10-8 24-8 34 0" stroke="#dcedec" stroke-width="2" fill="none" opacity=".8" />
            <path d="M126 160c26-22 62-14 84 10 18 18 40 16 56 2" stroke="#cfe6e2" stroke-width="9" fill="none" opacity=".55" stroke-linecap="round" />

            {/* meadows */}
            <ellipse cx="300" cy="168" rx="86" ry="46" fill="#cfe0b0" opacity=".5" />
            <ellipse cx="118" cy="196" rx="92" ry="52" fill="#d9e5bd" opacity=".45" />
            <ellipse cx="250" cy="250" rx="120" ry="60" fill="#e3e8c8" opacity=".4" />

            {/* the walking graph */}
            {edges.map(([a, b]) => {
              const [x1, y1] = XY(a)
              const [x2, y2] = XY(b)
              const mx = (x1 + x2) / 2 + (y2 - y1) * 0.08
              const my = (y1 + y2) / 2 - (x2 - x1) * 0.08
              return <path key={a + b} d={`M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}`} class="li-route" />
            })}

            {/* cottage at home */}
            <g transform="translate(200 278)" class="li-house">
              <path d="M-15 2h30v-14h-30z" fill="#d9a06a" />
              <path d="M-18-12 0-25 18-12z" fill="#9a5337" />
              <rect x="-4.5" y="-8" width="9" height="10" fill="#ffe1a8" />
              <rect x="-2" y="-28" width="4" height="6" fill="#8a4a34" />
            </g>

            {/* garden lanterns */}
            <g transform="translate(62 118)" class="li-lanterns">
              {[[-22, 6], [0, -10], [22, 6], [0, 22]].map(([x, y], i) => (
                <g key={i} transform={`translate(${x} ${y})`}>
                  <circle cx="0" cy="0" r="8" fill="#ffc36e" opacity=".28" />
                  <rect x="-3" y="-4.5" width="6" height="9" rx="1.5" fill="#ffcf8a" />
                </g>
              ))}
            </g>

            {/* lawn: bunting + mown stripes */}
            <g transform="translate(336 148)" class="li-lawn">
              {[-18, -6, 6, 18].map((x, i) => <path key={i} d={`M${x} 0l6 9-6 0z`} fill={i % 2 ? '#e07a5f' : '#f2c14e'} opacity=".85" />)}
              {[4, 14, 24].map((y) => <path key={y} d={`M-52 ${y}h104`} stroke="#b9cd8f" stroke-width="2" opacity=".45" />)}
            </g>

            {/* trees */}
            {trees.map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y})`} class="li-tree">
                <rect x="-1.5" y="2" width="3" height="9" rx="1" fill="#8a6a45" />
                <ellipse cx="-4" cy="-1" rx="7" ry="7" fill={i % 3 ? '#7fa05c' : '#6d8f4e'} opacity=".92" />
                <ellipse cx="4" cy="-4" rx="6" ry="6" fill={i % 3 ? '#8aab67' : '#7a9c58'} opacity=".92" />
              </g>
            ))}

            {/* compass */}
            <g transform="translate(368 268)" opacity=".7" class="li-compass">
              <circle r="16" fill="none" stroke="#a98c62" stroke-width="1" />
              <path d="M0-13 3 0 0 13-3 0z" fill="#9a6b44" />
              <path d="M-13 0 0-3 13 0 0 3z" fill="#c9a97c" />
            </g>
          </svg>

          {PLACE_IDS.map((id) => {
            const d = PLACES_DEF[id]
            const n = d.presence ? counts?.[d.presence] : undefined
            const here = props.here === id
            return (
              <button
                key={id}
                type="button"
                class={`worldmap-node${here ? ' is-here' : ''}${d.presence ? ' is-public' : ''}`}
                style={{ left: `${d.map.x * 100}%`, top: `${d.map.y * 100}%` }}
                onClick={() => props.onGo(id)}
                aria-current={here ? 'location' : undefined}
                title={zh ? d.blurb.zh : d.blurb.en}
              >
                <b>{zh ? d.name.zh : d.name.en}</b>
                <span>
                  {here
                    ? (zh ? '你在这里' : 'you are here')
                    : d.presence
                      ? bad
                        ? (zh ? '人数未知' : 'count n/a')
                        : n === undefined
                          ? '·'
                          : n === 0
                            ? (zh ? '现在没人' : 'nobody now')
                            : zh ? `${n} 人` : `${n} here`
                      : zh ? '只有你' : 'private'}
                </span>
              </button>
            )
          })}
        </div>
        <p class="muted small worldmap-note">{bad
          ? (zh ? '人数暂时读不到（服务器没有回应）。' : 'Counts are unavailable: the server did not answer.')
          : (zh ? '人数是此刻真实打开的连接数，不是访客总数。' : 'A count is the connections open right now, not a visitor total.')}</p>
      </div>
    </div>
  )
}
