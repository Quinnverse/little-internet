/**
 * A small measurement log for the camera pipeline (download, engine start, tracker build, first inference,
 * per-frame cost, release, reuse). It exists so changes to gesture performance can be judged with numbers.
 *
 * It is on only in dev and in `--mode e2e` builds, where it is read through `window.__liPerf`. In a production
 * build `PERF_ENABLED` is the constant `false`, every function below returns at its first line, the minifier
 * removes the calls, and nothing is recorded, stored or printed. Nothing here ever touches a frame or a landmark:
 * only durations, counts and byte sizes.
 */
export const PERF_ENABLED: boolean = import.meta.env.DEV || import.meta.env.MODE === 'e2e'

export type PerfEvent = { name: string; t: number; detail?: Record<string, unknown> }
export type SeriesSummary = { n: number; min: number; p50: number; p95: number; max: number; mean: number }

const MAX_EVENTS = 5000
const MAX_SAMPLES = 20000
const events: PerfEvent[] = []
const series = new Map<string, number[]>()
const counters = new Map<string, number>()

/** Linear-interpolated percentile of an unsorted list. `p` is 0..100. Empty list gives NaN. */
export function percentile(values: readonly number[], p: number): number {
  if (!values.length) return Number.NaN
  const s = [...values].sort((a, b) => a - b)
  const at = (Math.min(100, Math.max(0, p)) / 100) * (s.length - 1)
  const lo = Math.floor(at)
  const hi = Math.ceil(at)
  return s[lo]! + (s[hi]! - s[lo]!) * (at - lo)
}

export function summarize(values: readonly number[]): SeriesSummary {
  const n = values.length
  if (!n) return { n: 0, min: Number.NaN, p50: Number.NaN, p95: Number.NaN, max: Number.NaN, mean: Number.NaN }
  let sum = 0
  let min = Infinity
  let max = -Infinity
  for (const v of values) {
    sum += v
    if (v < min) min = v
    if (v > max) max = v
  }
  return { n, min, p50: percentile(values, 50), p95: percentile(values, 95), max, mean: sum / n }
}

/** One named moment, stamped with `performance.now()`. */
export function perfEvent(name: string, detail?: Record<string, unknown>): void {
  if (!PERF_ENABLED) return
  if (events.length >= MAX_EVENTS) events.shift()
  events.push(detail ? { name, t: performance.now(), detail } : { name, t: performance.now() })
}

/** One measured value (milliseconds unless the name says otherwise) added to a named series. */
export function perfSample(name: string, value: number): void {
  if (!PERF_ENABLED) return
  let s = series.get(name)
  if (!s) series.set(name, (s = []))
  if (s.length >= MAX_SAMPLES) s.shift()
  s.push(value)
}

export function perfCount(name: string, by = 1): void {
  if (!PERF_ENABLED) return
  counters.set(name, (counters.get(name) ?? 0) + by)
}

export function perfReset(): void {
  events.length = 0
  series.clear()
  counters.clear()
}

/** What `window.__liPerf.snapshot()` returns. Plain data, safe to JSON-serialise. */
export function perfSnapshot() {
  return {
    now: performance.now(),
    events: events.map((e) => ({ ...e })),
    series: Object.fromEntries([...series].map(([k, v]) => [k, summarize(v)])),
    raw: Object.fromEntries([...series].map(([k, v]) => [k, [...v]])),
    counters: Object.fromEntries(counters),
  }
}

/** True once an event with this name has been recorded (cheap, for scripts that poll). */
export const perfHas = (name: string): boolean => PERF_ENABLED && events.some((e) => e.name === name)

if (PERF_ENABLED && typeof window !== 'undefined') {
  ;(window as unknown as { __liPerf?: unknown }).__liPerf = { snapshot: perfSnapshot, reset: perfReset, has: perfHas, event: perfEvent, sample: perfSample, count: perfCount }
}
