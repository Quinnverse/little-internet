// growth: the plant drawn in SVG, one picture per stage. Motion is a slow sway in CSS, switched off for prefers-reduced-motion.
import '../styles/growth.css'
import { speciesOf, type Stage } from './growth.ts'

const leafPath = (len: number) => `M0,0 q${len * 0.35},${-len * 0.3} 0,${-len} q${-len * 0.35},${len * 0.7} 0,${len} z`

function Leaf(props: { x: number; y: number; len: number; angle: number; fill: string }) {
  return <path d={leafPath(props.len)} fill={props.fill} transform={`translate(${props.x} ${props.y}) rotate(${props.angle})`} />
}

export function PlantArt(props: { stage: Stage; species?: string; size?: number; label?: string }) {
  const sp = speciesOf(props.species ?? '')
  const s = props.stage
  const size = props.size ?? 150
  const petals = sp.id === 'lavender' ? 7 : 10
  const green = ['#4f9566', '#63ab74', '#3f8458', '#74b27d']
  return (
    <svg class={`gp-art gp-stage-${s}`} width={size} height={size * 1.15} viewBox="0 0 120 138" role="img" aria-label={props.label ?? `plant, stage ${s + 1} of 5`}>
      <ellipse cx="60" cy="130" rx="38" ry="5" fill="rgba(0,0,0,.28)" />
      <g class="gp-plant" style="transform-origin: 60px 96px">
        {s === 0 && (
          <g>
            <ellipse cx="60" cy="96" rx="22" ry="6" fill="#5a4230" />
            <ellipse cx="64" cy="92" rx="5" ry="3.4" fill="#8b6b3e" transform="rotate(-15 64 92)" />
          </g>
        )}
        {s >= 1 && <path d={`M60,98 L60,${98 - [0, 14, 30, 48, 58][s]!}`} stroke="#4a8a5a" stroke-width={2 + s * 0.8} stroke-linecap="round" fill="none" />}
        {s === 1 && (
          <g>
            <Leaf x={60} y={84} len={13} angle={-62} fill={green[0]!} />
            <Leaf x={60} y={84} len={13} angle={62} fill={green[1]!} />
          </g>
        )}
        {s >= 2 &&
          Array.from({ length: [0, 0, 5, 9, 11][s]! }, (_, i) => {
            const t = i / [0, 0, 5, 9, 11][s]!
            const y = 94 - (s === 2 ? 30 : s === 3 ? 48 : 58) * (0.15 + 0.8 * t)
            const side = i % 2 ? 1 : -1
            const len = (s === 2 ? 17 : 22) * (1.05 - t * 0.4)
            return <Leaf key={i} x={60} y={y} len={len} angle={side * (68 - t * 22)} fill={green[i % 4]!} />
          })}
        {s === 4 && (
          <g transform="translate(60 33)">
            {Array.from({ length: petals }, (_, i) => (
              <ellipse key={i} cx="0" cy="-11" rx="4.6" ry="8.5" fill={sp.bloom} stroke="rgba(0,0,0,.12)" stroke-width=".6" transform={`rotate(${(i / petals) * 360})`} />
            ))}
            <circle r="6.2" fill={sp.centre} />
          </g>
        )}
      </g>
      <path d="M36,98 h48 l-5,30 h-38 z" fill="#d98a6c" />
      <rect x="32" y="93" width="56" height="9" rx="3" fill="#c97a5d" />
      <rect x="35" y="94" width="50" height="3" rx="1.5" fill="#4b3626" />
    </svg>
  )
}
