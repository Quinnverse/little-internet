import { canvasBlob } from './creations.ts'
import type { Stroke } from './patterns.ts'

/** Develop a print from the player's paths, even after the live sparks have faded. */
export function starlightPrint(strokes: readonly Stroke[]): Promise<Blob | null> {
  const points = strokes.flat()
  if (!points.length) return Promise.resolve(null)
  const paper = document.createElement('canvas')
  paper.width = 960
  paper.height = 720
  const g = paper.getContext('2d')
  if (!g) return Promise.resolve(null)
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const left = Math.min(...xs), right = Math.max(...xs)
  const bottom = Math.min(...ys), top = Math.max(...ys)
  const scale = Math.min(820 / Math.max(right - left, 0.15), 580 / Math.max(top - bottom, 0.15))
  const wash = g.createLinearGradient(0, 0, paper.width, paper.height)
  wash.addColorStop(0, '#10192d')
  wash.addColorStop(0.6, '#24273f')
  wash.addColorStop(1, '#473546')
  g.fillStyle = wash
  g.fillRect(0, 0, paper.width, paper.height)
  g.lineCap = g.lineJoin = 'round'
  const ink = new Path2D()
  for (const stroke of strokes) {
    stroke.forEach((point, i) => {
      const x = 480 + (point.x - (left + right) / 2) * scale
      const y = 360 - (point.y - (bottom + top) / 2) * scale
      if (i === 0) ink.moveTo(x, y)
      else ink.lineTo(x, y)
    })
  }
  g.shadowColor = '#ffa24e'
  g.shadowBlur = 17
  g.strokeStyle = '#edb168'
  g.lineWidth = 5
  g.stroke(ink)
  g.shadowBlur = 0
  g.strokeStyle = '#fff5cc'
  g.lineWidth = 2
  g.stroke(ink)
  return canvasBlob(paper)
}
