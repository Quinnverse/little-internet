// Pools the raw JSON written by perf-gesture.mjs and prints median [min..max] per label, scenario and metric.
//   node scripts/perf-summarize.mjs A=/path/ab/A-1,/path/ab/A-2 B=/path/ab/B-1,/path/ab/B-2 [METRICS=toOnMs,toFirstInferenceMs]
// Each LABEL=dir[,dir...] pools every perf-*.json under those directories (worker off and on are kept apart: label+off/on).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const metricsFilter = (process.env.METRICS ?? '').split(',').filter(Boolean)
const median = (a) => {
  const s = [...a].sort((x, y) => x - y)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const fmt = (x) => (Math.abs(x) >= 100 ? Math.round(x) : Math.round(x * 10) / 10)
const groups = new Map() // `${label}|${scenario}|${worker}` -> metric -> values[]
for (const arg of process.argv.slice(2)) {
  const [label, dirs] = arg.split('=')
  for (const dir of (dirs ?? '').split(',').filter(Boolean)) {
    for (const f of readdirSync(dir).filter((x) => /^perf-.*\.json$/.test(x))) {
      for (const r of JSON.parse(readFileSync(join(dir, f), 'utf8')).results) {
        if (!r.metrics) continue
        const key = `${label}|${r.scenario}|${r.worker ? 'worker ON' : 'worker OFF'}`
        const g = groups.get(key) ?? new Map()
        for (const [k, v] of Object.entries(r.metrics)) if (typeof v === 'number' && Number.isFinite(v)) g.set(k, [...(g.get(k) ?? []), v])
        groups.set(key, g)
      }
    }
  }
}
for (const [key, g] of [...groups].sort((a, b) => a[0].split('|')[1].localeCompare(b[0].split('|')[1]) || a[0].localeCompare(b[0]))) {
  const [label, scenario, worker] = key.split('|')
  console.log(`\n${scenario}  ${worker}  [${label}]`)
  for (const [k, v] of g) {
    if (metricsFilter.length && !metricsFilter.includes(k)) continue
    console.log(`  ${k.padEnd(28)} ${String(fmt(median(v))).padStart(7)}  [${fmt(Math.min(...v))}..${fmt(Math.max(...v))}]  n=${v.length}`)
  }
}
