import { useEffect, useState } from 'preact/hooks'
import { PLACE_IDS, PLACES_DEF, type PlaceId } from '../../world/places.ts'
import { useLang } from '../i18n.ts'

/**
 * The map of the world, drawn as a place rather than a menu.
 *
 * One SVG painted like a page from an atlas: a night hill at the top with the observatory and the trail
 * down, fields and hedgerows in the middle, the pond and the lantern garden west, the lawn with its deck
 * and bunting east, the little temple south-west and the cottage at the bottom with its fence, mailbox and
 * lit window. The six nodes sit where the places really sit relative to each other (home → yard → plaza,
 * garden west, lawn east, hill north), so the map and the walk agree.
 *
 * Counts are the server's open connections; when the server cannot be reached it says nothing instead of
 * inventing a number.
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

  return (
    <div class="worldmap" role="dialog" aria-modal="true" aria-label={zh ? '世界地图' : 'World map'}>
      <div class="worldmap-card">
        <header>
          <div>
            <h2>{zh ? '世界地图' : 'World map'}</h2>
            <p class="worldmap-sub">{zh ? '一张手绘的小镇地图 · 点一个地方就走过去' : 'A hand-drawn map of the neighbourhood · tap a place to walk there'}</p>
          </div>
          <button type="button" class="directory-close" onClick={props.onClose} aria-label={zh ? '关闭' : '关闭'}>×</button>
        </header>
        <div class="worldmap-board">
          <MapArt />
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
                {(() => {
                  const sub = here
                    ? zh ? '你在这里' : 'you are here'
                    : !d.presence
                      ? zh ? '只有你' : 'private'
                      : bad || n === undefined
                        ? null
                        : n === 0
                          ? zh ? '现在没人' : 'nobody now'
                          : zh ? `${n} 人` : `${n} here`
                  return sub ? <span>{sub}</span> : null
                })()}
                <i class="pin" aria-hidden="true" />
              </button>
            )
          })}
        </div>
        <p class="worldmap-note">{zh ? '地图画的是真实的位置关系：走的路和这张图一致。' : 'The map follows the real walking graph: the paths here are the paths outside.'}</p>
      </div>
    </div>
  )
}

/** A tree drawn flat, like a woodcut: a trunk and two or three clumps, not a lollipop. */
function Tree({ x, y, s = 1, tone = 0 }: { x: number; y: number; s?: number; tone?: number }) {
  const greens = ['#6f9455', '#7ea362', '#5f854b', '#8aac6c']
  const a = greens[tone % greens.length]!
  const b = greens[(tone + 1) % greens.length]!
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-1.4" y="1" width="2.8" height="7" rx="1.2" fill="#7d5b3d" />
      <ellipse cx="-3.4" cy="-2.2" rx="6.4" ry="6.8" fill={a} />
      <ellipse cx="3.2" cy="-3.6" rx="5.6" ry="6.2" fill={b} />
      <ellipse cx="0.4" cy="-6.4" rx="4.6" ry="4.4" fill={a} opacity=".95" />
      <ellipse cx="-2.4" cy="-3.4" rx="3.2" ry="3.4" fill="#ffffff" opacity=".07" />
    </g>
  )
}

function Lantern({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="7" fill="#ffd98f" opacity=".18" />
      <rect x="-1" y="-3" width="2" height="6" fill="#6b5136" />
      <rect x="-2.6" y="-6" width="5.2" height="3.4" rx="1" fill="#f3c777" />
      <rect x="-2.6" y="-8.4" width="5.2" height="2" rx="1" fill="#8a5f3d" />
    </g>
  )
}

function Cottage({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="14" rx="18" ry="3" fill="#6b5136" opacity=".18" />
      <rect x="-12" y="-2" width="24" height="15" rx="1.5" fill="#f0e3c8" stroke="#b08c60" stroke-width="1" />
      <path d="M-15 -1 0 -13 15 -1z" fill="#a8563c" stroke="#7e3d2a" stroke-width="1" />
      <rect x="-6" y="3" width="6" height="6" rx="1" fill="#ffcb7d" stroke="#c08a4a" stroke-width=".8" />
      <rect x="2" y="3" width="6" height="9" rx="1" fill="#8f5f3d" />
      <rect x="7" y="-8" width="3" height="6" fill="#8a5a45" />
      <path d="M7 -8c1-2 3-1 3-3" stroke="#d8d2c6" stroke-width="1.2" fill="none" opacity=".7" />
    </g>
  )
}

function MapArt() {
  const trees: [number, number, number, number][] = [
    [16, 96, 0.9, 0], [30, 108, 0.75, 1], [12, 120, 0.8, 2], [24, 132, 0.62, 0],
    [376, 96, 0.85, 1], [362, 110, 0.7, 0], [386, 124, 0.72, 2], [352, 86, 0.6, 3],
    [96, 108, 0.7, 2], [112, 96, 0.6, 0], [304, 104, 0.66, 1], [318, 92, 0.58, 2],
    [28, 190, 0.8, 1], [18, 208, 0.66, 0], [40, 196, 0.6, 3],
    [366, 198, 0.8, 2], [380, 214, 0.66, 1], [352, 212, 0.6, 0],
    [104, 250, 0.72, 3], [120, 262, 0.6, 1], [88, 268, 0.66, 0],
    [300, 250, 0.7, 0], [316, 262, 0.6, 2], [286, 266, 0.58, 1],
    [148, 168, 0.55, 2], [252, 170, 0.55, 0],
    [160, 118, 0.5, 1], [240, 116, 0.5, 3],
    [214, 40, 0.55, 0], [186, 42, 0.5, 2],
  ]
  return (
    <svg class="worldmap-art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="li-paper" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f7ecd6" />
          <stop offset="1" stop-color="#eddfc2" />
        </linearGradient>
        <linearGradient id="li-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#232a4c" />
          <stop offset="0.55" stop-color="#333c63" />
          <stop offset="1" stop-color="#4b5578" />
        </linearGradient>
        <linearGradient id="li-hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#5a6688" />
          <stop offset="1" stop-color="#75809c" />
        </linearGradient>
        <linearGradient id="li-water" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#a8ccd0" />
          <stop offset="1" stop-color="#7faebc" />
        </linearGradient>
        <linearGradient id="li-meadow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#dfe6bd" />
          <stop offset="1" stop-color="#cfdcae" />
        </linearGradient>
        <radialGradient id="li-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color="#ffe6ae" stop-opacity=".55" />
          <stop offset="1" stop-color="#ffe6ae" stop-opacity="0" />
        </radialGradient>
        <filter id="li-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" result="n" />
          <feColorMatrix in="n" type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.055" />
          </feComponentTransfer>
        </filter>
        <filter id="li-soft">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>

      <rect width="400" height="300" fill="url(#li-paper)" />
      {/* fields, in bands, with the hedgerows drawn as dotted lines */}
      <path d="M0 84h400v216H0z" fill="url(#li-meadow)" />
      <path d="M0 128c46-14 96-8 140 4s96 16 140 4 78-16 120-8v46c-44 10-92 2-136-6s-92-10-136 0-84 14-128 4z" fill="#d7e2b6" opacity=".7" />
      <path d="M0 214c52-12 104-4 154 6s106 12 152 2 66-10 94-4v82H0z" fill="#c9d7a4" opacity=".55" />

      {/* the hill: night on top, the trail down, the observatory */}
      <path d="M0 0h400v70c-30 8-52 16-72 26-22 11-46 16-72 12-16-2-28-8-46-8-26 0-40 12-68 16-32 5-66-2-88-12C28 95 12 92 0 92z" fill="url(#li-sky)" />
      <circle cx="330" cy="34" r="26" fill="url(#li-glow)" />
      <circle cx="330" cy="34" r="13" fill="#fff2cf" />
      <circle cx="334" cy="31" r="11" fill="#2c3557" opacity=".22" />
      {[[36, 18], [66, 34], [92, 12], [122, 28], [150, 44], [178, 20], [206, 36], [238, 14], [262, 40], [286, 24], [308, 52], [356, 46], [382, 20], [46, 52], [136, 58], [218, 58]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 2.6}l.9 1.8 1.8.9-1.8.9-.9 1.8-.9-1.8-1.8-.9 1.8-.9z`} fill="#ffe9b0" opacity={0.5 + (i % 4) * 0.12} />
      ))}
      <path d="M0 92c60 6 96 2 132-10 40-13 66-22 96-14 34 9 50 28 84 30 34 2 60-8 88-14v36c-30 8-62 14-96 10-40-5-62-26-88-30-30-5-52 10-90 18-40 8-82 6-126 0z" fill="url(#li-hill)" />
      {/* the trail: a pale zigzag from the hill top to the plaza */}
      <path d="M200 62c-6 6-14 10-14 18s10 12 10 20-8 12-8 20" stroke="#e7d9bb" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-dasharray="1 6" opacity=".9" />
      <g transform="translate(200 58)">
        <rect x="-9" y="-2" width="18" height="9" rx="2" fill="#efe3c9" stroke="#9d7c55" stroke-width=".8" />
        <path d="M-11 -2 0 -10 11 -2z" fill="#8f5a44" />
        <circle cx="0" cy="2.6" r="2.2" fill="#ffd58f" />
      </g>
      <g transform="translate(232 44)">
        <rect x="-1" y="-7" width="2" height="10" fill="#6f5a45" />
        <path d="M-5 -7 0 -12 5 -7" stroke="#6f5a45" stroke-width="1.4" fill="none" />
      </g>

      {/* the stream: from the pond down past the temple to the bottom edge */}
      <path d="M66 168c6 26 20 34 30 50s6 34 18 50 22 22 26 32h-30c-6-12-14-18-18-32s-2-30-12-44-22-24-26-40z" fill="#a9c9c6" opacity=".75" />
      <path d="M70 172c6 24 20 32 28 46s6 32 16 46" stroke="#dff0ea" stroke-width="1.8" fill="none" opacity=".8" />

      {/* the pond in the lantern garden */}
      <ellipse cx="56" cy="150" rx="41" ry="23" fill="url(#li-water)" stroke="#7ea4a2" stroke-width="1.2" />
      <ellipse cx="46" cy="144" rx="20" ry="9" fill="#ffffff" opacity=".18" />
      <path d="M24 156c8-5 18-5 26 0M62 142c7-4 15-4 22 0" stroke="#e8f5ef" stroke-width="1.4" fill="none" opacity=".8" />
      {[[36, 148], [58, 158], [74, 144]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <ellipse rx="4.4" ry="2.6" fill="#6f9a6b" />
          <circle cx="1.6" cy="-1.6" r="1.6" fill="#f6d7de" />
        </g>
      ))}
      {[[26, 150], [34, 138], [30, 162]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y}c-2-5-1-9 1-13 1 5 2 9 1 13z`} fill="#5d8055" />
      ))}

      {/* the plaza: cobbles, a fountain, two stalls */}
      <circle cx="200" cy="150" r="35" fill="#e8dcc0" stroke="#c2a67c" stroke-width="1.2" />
      <circle cx="200" cy="150" r="29" fill="none" stroke="#cbb18a" stroke-width=".8" stroke-dasharray="2 3" />
      {Array.from({ length: 16 }).map((_, i) => {
        const a = (i / 16) * Math.PI * 2
        return <circle key={i} cx={200 + Math.cos(a) * 22} cy={150 + Math.sin(a) * 22} r="1.4" fill="#bfa47c" opacity=".7" />
      })}
      <circle cx="200" cy="150" r="10" fill="#b9d3d2" stroke="#8aa9a6" stroke-width="1" />
      <circle cx="200" cy="150" r="4" fill="#eef5ef" />
      <path d="M200 146c-3-6-7-8-7-12M200 146c3-6 7-8 7-12" stroke="#dff0ea" stroke-width="1.4" fill="none" opacity=".9" />
      {/* stalls */}
      <g transform="translate(174 128)">
        <path d="M-8 0h16l-2 7H-6z" fill="#c9703f" />
        <path d="M-9 0h18l-1-3H-8z" fill="#f0d9b2" />
        <rect x="-6" y="7" width="12" height="2" fill="#8a6a4b" />
      </g>
      <g transform="translate(226 172)">
        <path d="M-8 0h16l-2 7H-6z" fill="#7f9a72" />
        <path d="M-9 0h18l-1-3H-8z" fill="#f0d9b2" />
        <rect x="-6" y="7" width="12" height="2" fill="#8a6a4b" />
      </g>

      {/* the lawn: mown stripes, a deck and bunting */}
      <ellipse cx="344" cy="150" rx="46" ry="34" fill="#d3e0ac" stroke="#b7c78f" stroke-width="1" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M306 ${132 + i * 11}c24-6 48-6 72 0`} stroke="#c3d29b" stroke-width="2.4" fill="none" opacity=".8" />
      ))}
      <g transform="translate(338 160)">
        <rect x="-13" y="0" width="26" height="9" rx="1.4" fill="#c39a6a" stroke="#8f6c46" stroke-width=".8" />
        {[0, 1, 2, 3].map((i) => (
          <line key={i} x1={-12 + i * 7} y1="0" x2={-12 + i * 7} y2="9" stroke="#a87f54" stroke-width=".8" />
        ))}
        <line x1="-13" y1="-8" x2="13" y2="-8" stroke="#8f6c46" stroke-width="1" />
        <line x1="-13" y1="-8" x2="-13" y2="0" stroke="#8f6c46" stroke-width="1" />
        <line x1="13" y1="-8" x2="13" y2="0" stroke="#8f6c46" stroke-width="1" />
        {[-9, -3, 3, 9].map((x, i) => (
          <path key={i} d={`M${x - 2.4} -8 l2.4 4 2.4-4z`} fill={i % 2 ? '#d98a6a' : '#e9c46a'} />
        ))}
      </g>

      {/* the little temple: a hall with a bell and pines */}
      <g transform="translate(56 228)">
        <ellipse cx="0" cy="16" rx="22" ry="4" fill="#6b5136" opacity=".16" />
        <rect x="-11" y="1" width="22" height="12" rx="1" fill="#efe1c6" stroke="#a8875f" stroke-width=".9" />
        <path d="M-15 1 0 -9 15 1z" fill="#7c5a45" stroke="#5f4334" stroke-width=".9" />
        <path d="M-15 1c5 1 10 1 15 0s10-1 15 0" stroke="#5f4334" stroke-width="1.4" fill="none" />
        <rect x="-3" y="5" width="6" height="8" fill="#8f5f3d" />
        <circle cx="0" cy="-2" r="2.4" fill="#e9c46a" stroke="#a8875f" stroke-width=".7" />
        <path d="M-17 13h34" stroke="#b99a70" stroke-width="2" />
      </g>
      <Tree x={32} y={224} s={0.8} tone={2} />
      <Tree x={80} y={236} s={0.72} tone={0} />

      {/* the yard: a gate and a flower bed */}
      <g transform="translate(200 222)">
        <path d="M-15 6V-6a15 15 0 0130 0v12" fill="none" stroke="#9a7952" stroke-width="2.4" />
        <path d="M-15 0h30" stroke="#b08c60" stroke-width="1.6" />
        <circle cx="-11" cy="-2" r="2" fill="#e29a9a" />
        <circle cx="11" cy="-2" r="2" fill="#e9c46a" />
      </g>

      {/* the cottage at the bottom */}
      <Cottage x={200} y={280} s={1.25} />
      <path d="M200 292v-6" stroke="#c9a97c" stroke-width="6" />
      <g transform="translate(186 294)">
        <path d="M-6 0h12M-6 0v-4h12v4" stroke="#d8c3a0" stroke-width="1" fill="none" />
      </g>
      <g transform="translate(214 292)">
        <rect x="-1" y="-6" width="2" height="6" fill="#8a6a4b" />
        <rect x="-4" y="-10" width="8" height="5" rx="1" fill="#b8503f" />
      </g>

      {/* roads */}
      <path d="M200 268c0-14 2-22 2-34 0-14-2-22 0-34" stroke="#e2cda8" stroke-width="9" fill="none" stroke-linecap="round" />
      <path d="M200 268c0-14 2-22 2-34 0-14-2-22 0-34" stroke="#c8a87c" stroke-width=".9" stroke-dasharray="3 6" fill="none" />
      <path d="M74 150c26-4 54-2 78 0M248 150c26-4 46-2 62 0" stroke="#e2cda8" stroke-width="8" fill="none" stroke-linecap="round" />
      <path d="M74 150c26-4 54-2 78 0M248 150c26-4 46-2 62 0" stroke="#c8a87c" stroke-width=".9" stroke-dasharray="3 6" fill="none" />
      <path d="M116 186c-14 10-28 22-42 30" stroke="#e2cda8" stroke-width="6" fill="none" stroke-linecap="round" />
      <path d="M116 186c-14 10-28 22-42 30" stroke="#c8a87c" stroke-width=".8" stroke-dasharray="3 6" fill="none" />
      <path d="M252 182c16 8 28 18 40 26" stroke="#e2cda8" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8" />

      {/* hedgerows and rocks to fill the quiet corners */}
      <path d="M0 112c18 4 34 2 52-2M348 116c16 4 34 2 52-2" stroke="#9db07a" stroke-width="2.2" stroke-dasharray="1 4" fill="none" />
      <path d="M0 244c16 2 30 0 44-4M356 246c14 2 30 0 44-6" stroke="#9db07a" stroke-width="2.2" stroke-dasharray="1 4" fill="none" />
      {[[126, 236], [130, 242], [268, 238], [264, 244], [150, 96], [248, 96]].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx={3 + (i % 2)} ry={1.6 + (i % 2) * 0.6} fill="#b9b099" opacity=".75" />
      ))}

      {/* lanterns in the garden and along the temple path */}
      {[[34, 128], [46, 124], [58, 122], [72, 126], [80, 138], [78, 158], [66, 168], [50, 170]].map(([x, y], i) => (
        <Lantern key={i} x={x} y={y} />
      ))}
      <Lantern x={96} y={210} />
      <Lantern x={104} y={226} />

      {trees.map(([x, y, s, tone], i) => (
        <Tree key={i} x={x} y={y} s={s} tone={tone} />
      ))}

      {/* a windmill on the far hill, a couple of roofs in the distance */}
      <g transform="translate(352 244)">
        <rect x="-2" y="-12" width="4" height="16" fill="#e6d6b8" stroke="#a8875f" stroke-width=".7" />
        <path d="M-9 -12 0 -18 9 -12z" fill="#8f5a44" />
        {[0, 60, 120, 180].map((a, i) => (
          <line key={i} x1="0" y1="-12" x2={Math.cos((a * Math.PI) / 180) * 9} y2={-12 + Math.sin((a * Math.PI) / 180) * 9} stroke="#a8875f" stroke-width="1.2" />
        ))}
      </g>
      <g transform="translate(96 84)">
        <rect x="-8" y="-4" width="16" height="9" rx="1" fill="#e8dcc2" stroke="#a8875f" stroke-width=".7" />
        <path d="M-10 -4 0 -11 10 -4z" fill="#9d6448" />
      </g>

      {/* compass and scale */}
      <g transform="translate(368 272)" opacity=".82">
        <circle r="15" fill="#f6ecd8" stroke="#a98c62" stroke-width="1" />
        <path d="M0-12 2.6 0 0 12-2.6 0z" fill="#8a6242" />
        <path d="M-12 0 0-2.6 12 0 0 2.6z" fill="#c9a97c" />
        <text y="-17" text-anchor="middle" font-size="6" fill="#8a6242" font-family="Georgia,serif">N</text>
      </g>
      <g transform="translate(20 286)" opacity=".7">
        <path d="M0 0h34" stroke="#8a6242" stroke-width="1" />
        <path d="M0 -2v4M34 -2v4" stroke="#8a6242" stroke-width="1" />
        <text x="17" y="-4" text-anchor="middle" font-size="5.4" fill="#8a6242" font-family="Georgia,serif">100 m</text>
      </g>

      <rect width="400" height="300" filter="url(#li-grain)" opacity=".9" />
      <rect x="1.5" y="1.5" width="397" height="297" fill="none" stroke="#b08c60" stroke-width="3" opacity=".55" />
      <rect x="5" y="5" width="390" height="290" fill="none" stroke="#c9ad84" stroke-width=".7" opacity=".6" />
    </svg>
  )
}
