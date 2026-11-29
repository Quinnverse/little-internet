/**
 * Pure geometry for the free-canvas editor: snapping to the page and to other widgets, rotation,
 * and resizing a (possibly rotated) box. Everything is in canvas pixels, y down, angles in degrees
 * clockwise (the same as CSS rotate()). No DOM here, so it is unit-tested.
 */

export type Rect = { x: number; y: number; w: number; h: number }
export type Point = { x: number; y: number }
/** A guide line to draw while snapping: a vertical line at x (axis 'x') or a horizontal one at y (axis 'y'), from `from` to `to`. */
export type Guide = { axis: 'x' | 'y'; at: number; from: number; to: number }

const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

export function rotatePoint(p: Point, angle: number): Point {
  const c = Math.cos(rad(angle))
  const s = Math.sin(rad(angle))
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

export const centerOf = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })

/** Smallest rectangle containing all of them. */
export function unionRect(rects: readonly Rect[]): Rect | undefined {
  if (!rects.length) return undefined
  const x1 = Math.min(...rects.map((r) => r.x))
  const y1 = Math.min(...rects.map((r) => r.y))
  const x2 = Math.max(...rects.map((r) => r.x + r.w))
  const y2 = Math.max(...rects.map((r) => r.y + r.h))
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}

const xLines = (r: Rect) => [r.x, r.x + r.w / 2, r.x + r.w]
const yLines = (r: Rect) => [r.y, r.y + r.h / 2, r.y + r.h]

type Target = { at: number; rect?: Rect }

/** The target line closest to one of the candidate lines, within the threshold. */
function nearest(candidates: number[], targets: Target[], threshold: number): { delta: number; target: Target } | undefined {
  let best: { delta: number; target: Target } | undefined
  for (const c of candidates)
    for (const t of targets) {
      const delta = t.at - c
      if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, target: t }
    }
  return best
}

function targetsFor(others: readonly Rect[], canvas: { w: number; h: number }) {
  const xs: Target[] = [{ at: 0 }, { at: canvas.w / 2 }, { at: canvas.w }]
  const ys: Target[] = [{ at: 0 }, { at: canvas.h / 2 }, { at: canvas.h }]
  for (const r of others) {
    for (const at of xLines(r)) xs.push({ at, rect: r })
    for (const at of yLines(r)) ys.push({ at, rect: r })
  }
  return { xs, ys }
}

function guideFor(axis: 'x' | 'y', at: number, moved: Rect, target: Target, canvas: { w: number; h: number }): Guide {
  const lo = axis === 'x' ? [moved.y, target.rect?.y ?? 0] : [moved.x, target.rect?.x ?? 0]
  const hi = axis === 'x' ? [moved.y + moved.h, target.rect ? target.rect.y + target.rect.h : canvas.h] : [moved.x + moved.w, target.rect ? target.rect.x + target.rect.w : canvas.w]
  // A guide against the page itself runs the whole length of the page.
  return target.rect ? { axis, at, from: Math.min(...lo), to: Math.max(...hi) } : { axis, at, from: 0, to: axis === 'x' ? canvas.h : canvas.w }
}

/**
 * Snaps a box that is being moved: its left/centre/right to the page's left/centre/right and to the
 * same lines of other widgets, and its top/middle/bottom likewise. Returns the correction to add to
 * the move and the guide lines to show. `threshold` is in canvas pixels.
 */
export function snapMove(moving: Rect, others: readonly Rect[], canvas: { w: number; h: number }, threshold: number): { dx: number; dy: number; guides: Guide[] } {
  const { xs, ys } = targetsFor(others, canvas)
  const sx = nearest(xLines(moving), xs, threshold)
  const sy = nearest(yLines(moving), ys, threshold)
  const dx = sx?.delta ?? 0
  const dy = sy?.delta ?? 0
  const moved = { ...moving, x: moving.x + dx, y: moving.y + dy }
  const guides: Guide[] = []
  if (sx) guides.push(guideFor('x', sx.target.at, moved, sx.target, canvas))
  if (sy) guides.push(guideFor('y', sy.target.at, moved, sy.target, canvas))
  return { dx, dy, guides }
}

export type Edges = { left?: boolean; right?: boolean; top?: boolean; bottom?: boolean }

/** Snaps the edges that are being dragged during a resize (only for an unrotated box). */
export function snapEdges(r: Rect, edges: Edges, others: readonly Rect[], canvas: { w: number; h: number }, threshold: number): { rect: Rect; guides: Guide[] } {
  const { xs, ys } = targetsFor(others, canvas)
  let { x, y, w, h } = r
  const guides: Guide[] = []
  const pick = (v: number, list: Target[]) => nearest([v], list, threshold)
  if (edges.left) {
    const s = pick(x, xs)
    if (s) {
      w += x - (x + s.delta)
      x += s.delta
      guides.push(guideFor('x', s.target.at, { x, y, w, h }, s.target, canvas))
    }
  }
  if (edges.right) {
    const s = pick(x + w, xs)
    if (s) {
      w += s.delta
      guides.push(guideFor('x', s.target.at, { x, y, w, h }, s.target, canvas))
    }
  }
  if (edges.top) {
    const s = pick(y, ys)
    if (s) {
      h += y - (y + s.delta)
      y += s.delta
      guides.push(guideFor('y', s.target.at, { x, y, w, h }, s.target, canvas))
    }
  }
  if (edges.bottom) {
    const s = pick(y + h, ys)
    if (s) {
      h += s.delta
      guides.push(guideFor('y', s.target.at, { x, y, w, h }, s.target, canvas))
    }
  }
  return { rect: { x, y, w, h }, guides }
}

/** Wraps an angle into (-180, 180]. */
export function wrapAngle(a: number): number {
  let r = ((((a + 180) % 360) + 360) % 360) - 180
  if (r === -180) r = 180
  return r
}

/** Rounds an angle to the nearest multiple of `step` degrees (15 for the snap modifier). */
export function snapAngle(a: number, step: number): number {
  return wrapAngle(Math.round(a / step) * step)
}

/** Pulls an angle to 0, 90, 180 or -90 when it is within `tolerance` degrees (a light magnet while rotating freely). */
export function magnetAngle(a: number, tolerance = 3): number {
  for (const t of [0, 90, 180, -90, -180]) if (Math.abs(a - t) <= tolerance) return wrapAngle(t)
  return a
}

/** Angle of a pointer around a centre, 0 when straight above, clockwise positive: where the rotate handle would be. */
export function angleAround(center: Point, p: Point): number {
  return deg(Math.atan2(p.x - center.x, -(p.y - center.y)))
}

export type Handle = 'nw' | 'ne' | 'se' | 'sw'

/**
 * Resizes a box by dragging a corner handle by `delta` (pointer movement in canvas pixels). The
 * opposite corner stays where it is on screen, also when the box is rotated about its centre.
 * `aspect` keeps the proportions.
 */
export function resizeRotated(r: Rect, angle: number, handle: Handle, delta: Point, o: { minW: number; minH: number; maxW?: number; maxH?: number; aspect?: boolean }): Rect {
  const sx = handle.endsWith('e') ? 1 : -1
  const sy = handle.startsWith('s') ? 1 : -1
  const local = rotatePoint(delta, -angle)
  let w = Math.min(o.maxW ?? Infinity, Math.max(o.minW, r.w + sx * local.x))
  let h = Math.min(o.maxH ?? Infinity, Math.max(o.minH, r.h + sy * local.y))
  if (o.aspect && r.w > 0 && r.h > 0) {
    const f = Math.max(w / r.w, h / r.h, o.minW / r.w, o.minH / r.h)
    w = Math.min(o.maxW ?? Infinity, r.w * f)
    h = Math.min(o.maxH ?? Infinity, r.h * f)
  }
  const c0 = centerOf(r)
  const away = { x: (-sx * r.w) / 2, y: (-sy * r.h) / 2 }
  const anchor = { x: c0.x + rotatePoint(away, angle).x, y: c0.y + rotatePoint(away, angle).y }
  const away1 = rotatePoint({ x: (-sx * w) / 2, y: (-sy * h) / 2 }, angle)
  const c1 = { x: anchor.x - away1.x, y: anchor.y - away1.y }
  return { x: c1.x - w / 2, y: c1.y - h / 2, w, h }
}

/** Converts a canvas-pixel box to the design's units: x and width in % of the canvas width, y and height in px. */
export function toDesignBox(r: Rect, canvasW: number): { x: number; y: number; w: number; h: number } {
  return { x: (r.x / canvasW) * 100, y: r.y, w: (r.w / canvasW) * 100, h: r.h }
}

/** The reverse: a design box (x, w in %) to canvas pixels. */
export function fromDesignBox(b: { x: number; y: number; w: number; h: number }, canvasW: number): Rect {
  return { x: (b.x / 100) * canvasW, y: b.y, w: (b.w / 100) * canvasW, h: b.h }
}
