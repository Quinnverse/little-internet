// Assemble the film from recorded segments, cards, narration, music and subtitles.
//
//   node scripts/final-cut/compose.mjs [--target 175] [--maxspeed 3] [--out <dir>]
//
// Inputs (under FILM_WORK, default .film-work):
//   segments/<name>.mp4 + .json     from the segment scripts (a-home, b1-edit, b2-publish, c-own)
//   audio/<id>.wav                  narration (scripts/final-cut/tts.py)
//   footage/real-hand.mp4           OPTIONAL: your real-hand clip; replaces the mouse-drawn star in a-home
//   footage/kiro-ide.mp4            OPTIONAL: your Kiro IDE screen recording; appended after the Kiro card
// What it does:
//   - drops the loading spans a real-time segment marked as cuts
//   - speeds up only the silent stretches (no narration under them) until the film is about `target` seconds
//   - places each narration line where its segment says it starts, ducks a generated music bed under it
//   - burns nothing new into the picture (captions were drawn by the recorder and the cards); writes an .srt too
// Missing segments are skipped with a warning. Nothing is invented to fill a gap.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { WORK, FFMPEG, FPS, lineText, ROOT } from './rec.mjs'
import { makeCards } from './cards.mjs'

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : d }
const TARGET = Number(arg('target', 175))
const MAXSPEED = Number(arg('maxspeed', 3))
const OUT = resolve(arg('out', resolve(WORK, 'out')))
mkdirSync(OUT, { recursive: true })
const DURS = JSON.parse(readFileSync(resolve(ROOT, 'scripts/final-cut/durations.json'), 'utf8'))
const AUDIO = resolve(WORK, 'audio')
const SEGS = ['a-home', 'b1-edit', 'b2-publish', 'c-own']
const warn = []
const sh = (args) => { const r = spawnSync(FFMPEG, args, { stdio: ['ignore', 'inherit', 'inherit'] }); if (r.status !== 0) throw new Error('ffmpeg failed: ' + args.slice(0, 6).join(' ')) }
const probe = (file) => { const r = spawnSync(FFMPEG, ['-i', file], { encoding: 'utf8' }); const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(r.stderr); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0 }

// ---------------------------------------------------------------- pieces
/** A piece of a source video: [a,b) seconds at `speed`. `cues` are narration starts (source seconds). */
const timeline = []   // { src, a, b, speed, label }
const cueList = []    // { id, srcKey, t }   resolved to output seconds later
let inputs = []       // ffmpeg inputs in order
const inputIndex = new Map()
const addInput = (file, loop = 0) => { const k = file + '|' + loop; if (!inputIndex.has(k)) { inputIndex.set(k, inputs.length); inputs.push({ file, loop }) } return inputIndex.get(k) }

const hasHand = existsSync(resolve(WORK, 'footage/real-hand.mp4'))
const hasKiroClip = existsSync(resolve(WORK, 'footage/kiro-ide.mp4'))

const cards = await makeCards()
const cardLen = { title: Math.max(9.6, DURS.n00 + 1.8), kiro: DURS.n09 + 1.6, end: DURS.n10 + 2.6 }

function loadSegment(name) {
  const json = resolve(WORK, 'segments', name + '.json'), mp4 = resolve(WORK, 'segments', name + '.mp4')
  if (!existsSync(json) || !existsSync(mp4)) { warn.push(`segment ${name} is missing: the film will not contain it`); return null }
  const m = JSON.parse(readFileSync(json, 'utf8'))
  m.file = mp4; m.len = Math.min(m.seconds, probe(mp4) || m.seconds)
  return m
}

/** Split [0,len] into keep-intervals (minus cuts), then into 1x and silent parts. Returns pieces with a `silent` flag. */
function pieces(seg, replace) {
  let keep = [[0, seg.len]]
  for (const [ca, cb] of seg.cuts ?? []) keep = keep.flatMap(([a, b]) => { if (cb <= a || ca >= b) return [[a, b]]; const r = []; if (ca > a) r.push([a, ca]); if (cb < b) r.push([cb, b]); return r })
  const win = seg.cues.map((c) => { const t = c.frame / FPS; return [t - 0.2, t + c.dur + 0.3] })
  const out = []
  for (const [a, b] of keep) {
    let cur = a
    for (const [wa, wb] of win.filter(([x, y]) => y > a && x < b).sort((p, q) => p[0] - q[0])) {
      const s = Math.max(cur, a), e = Math.min(wa, b)
      if (e - s > 0) out.push({ a: s, b: e, silent: e - s >= 1.2 })
      out.push({ a: Math.max(wa, a, cur), b: Math.min(wb, b), silent: false })
      cur = Math.min(wb, b)
    }
    if (b - cur > 0) out.push({ a: cur, b, silent: b - cur >= 1.2 })
  }
  // real-hand clip: swap [star hill + 1.0, firework + 1.9) for the clip
  if (replace) {
    const m = (l) => (seg.marks.find((x) => x.label === l)?.frame ?? 0) / FPS
    const from = m('star hill') + 1.0, to = m('firework') + 1.9
    const res = []
    for (const p of out) {
      if (p.b <= from || p.a >= to) res.push(p)
      else { if (p.a < from) res.push({ ...p, b: from }); if (p.b > to) res.push({ ...p, a: to }) }
    }
    res.push({ clip: true, a: from, b: from })
    return res.sort((p, q) => p.a - q.a || (p.clip ? -1 : 1))
  }
  return out
}

const plan = [] // flat list of { kind:'card'|'seg'|'clip', ... }
plan.push({ kind: 'card', name: 'title', len: cardLen.title, cues: [{ id: 'n00', at: 0.5 }] })
for (const name of SEGS) {
  const seg = loadSegment(name)
  if (!seg) continue
  const useHand = name === 'a-home' && hasHand
  const ps = pieces(seg, useHand).map((p) => ({ ...p, src: seg.file, name }))
  plan.push({ kind: 'seg', name, seg, pieces: ps, useHand })
}
plan.push({ kind: 'card', name: 'kiro', len: cardLen.kiro, cues: [{ id: 'n09', at: 0.6 }] })
if (hasKiroClip) plan.push({ kind: 'clip', name: 'kiro-ide', file: resolve(WORK, 'footage/kiro-ide.mp4'), len: Math.min(14, probe(resolve(WORK, 'footage/kiro-ide.mp4'))) })
plan.push({ kind: 'card', name: 'end', len: cardLen.end, cues: [{ id: 'n10', at: 0.5 }] })

// ---------------------------------------------------------------- speed: only silent stretches, until the target
let fixed = 0, silent = 0
for (const e of plan) {
  if (e.kind === 'card' || e.kind === 'clip') fixed += e.len
  else for (const p of e.pieces) { const d = p.clip ? Math.min(probe(resolve(WORK, 'footage/real-hand.mp4')), 20) : p.b - p.a; if (p.silent) silent += d; else fixed += d }
}
let speed = silent > 0 ? Math.min(MAXSPEED, Math.max(1, silent / Math.max(0.5, TARGET - fixed))) : 1
console.log(`fixed ${fixed.toFixed(1)}s + silent ${silent.toFixed(1)}s (x${speed.toFixed(2)}) -> target ${TARGET}s`)

// ---------------------------------------------------------------- build the video
const parts = []      // [{ label, filter }]
const resolved = []   // output start of every piece, for cue mapping
let t = 0
const norm = 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25,format=yuv420p'
const cueOut = []
let n = 0
for (const e of plan) {
  if (e.kind === 'card') {
    const i = addInput(cards[e.name], 1)
    parts.push(`[${i}:v]trim=duration=${e.len.toFixed(3)},setpts=PTS-STARTPTS,${norm},fade=t=in:st=0:d=0.6,fade=t=out:st=${(e.len - 0.6).toFixed(3)}:d=0.6[p${n}]`)
    for (const c of e.cues) cueOut.push({ id: c.id, t: t + c.at })
    t += e.len; n++
  } else if (e.kind === 'clip') {
    const i = addInput(e.file)
    parts.push(`[${i}:v]trim=0:${e.len.toFixed(3)},setpts=PTS-STARTPTS,${norm},fade=t=in:st=0:d=0.4[p${n}]`)
    t += e.len; n++
  } else {
    const handDur = hasHand ? Math.min(probe(resolve(WORK, 'footage/real-hand.mp4')), 20) : 0
    for (const p of e.pieces) {
      if (p.clip) {
        const i = addInput(resolve(WORK, 'footage/real-hand.mp4'))
        parts.push(`[${i}:v]trim=0:${handDur.toFixed(3)},setpts=PTS-STARTPTS,${norm}[p${n}]`)
        for (const c of e.seg.cues.filter((c) => c.frame / FPS >= p.a - 0.01 && c.id === 'n02')) cueOut.push({ id: c.id, t: t + 0.3 })
        t += handDur; n++; continue
      }
      const sp = p.silent ? speed : 1
      const d = (p.b - p.a) / sp
      if (d < 0.04) continue
      const i = addInput(p.src)
      parts.push(`[${i}:v]trim=${p.a.toFixed(3)}:${p.b.toFixed(3)},setpts=(PTS-STARTPTS)/${sp.toFixed(4)},${norm}[p${n}]`)
      for (const c of e.seg.cues) { const ct = c.frame / FPS; if (ct >= p.a - 1e-6 && ct < p.b - 1e-6 && !(e.useHand && cueOut.some((o) => o.id === c.id))) cueOut.push({ id: c.id, t: t + (ct - p.a) / sp }) }
      t += d; n++
    }
  }
}
const total = t
console.log(`video: ${n} pieces, ${total.toFixed(1)}s`)
// cues of the real-hand replacement that fell inside the removed span are re-added at the clip start
const filter = parts.join(';\n') + ';\n' + Array.from({ length: n }, (_, k) => `[p${k}]`).join('') + `concat=n=${n}:v=1:a=0[v]`
writeFileSync(resolve(OUT, 'filter.txt'), filter)
const videoOut = resolve(OUT, 'video-only.mp4')
const args = ['-y', '-loglevel', 'error']
for (const inp of inputs) { if (inp.loop) args.push('-loop', '1', '-t', '30'); args.push('-i', inp.file) }
args.push('-filter_complex', filter, '-map', '[v]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', videoOut)
sh(args)

// ---------------------------------------------------------------- audio: narration + generated music
cueOut.sort((a, b) => a.t - b.t)
for (let k = 1; k < cueOut.length; k++) if (cueOut[k].t < cueOut[k - 1].t + DURS[cueOut[k - 1].id] - 0.05) warn.push(`narration ${cueOut[k].id} starts before ${cueOut[k - 1].id} ends (${(cueOut[k - 1].t + DURS[cueOut[k - 1].id] - cueOut[k].t).toFixed(1)}s overlap)`)
const missingAudio = cueOut.filter((c) => !existsSync(resolve(AUDIO, c.id + '.wav')))
if (missingAudio.length) throw new Error('missing narration audio: ' + missingAudio.map((c) => c.id).join(', ') + ' (run scripts/final-cut/tts.py)')

// A slow ambient bed: two drifting chords, written as a WAV. Generated here, so nothing to license.
function music(seconds, file) {
  const sr = 32000, n = Math.floor(seconds * sr), buf = Buffer.alloc(n * 4)
  const chords = [[220, 261.63, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [196, 246.94, 329.63]]
  for (let i = 0; i < n; i++) {
    const tt = i / sr, ci = Math.floor(tt / 11) % chords.length, nx = (ci + 1) % chords.length, x = (tt % 11) / 11, mix = x > 0.85 ? (x - 0.85) / 0.15 : 0
    let l = 0, r = 0
    for (let k = 0; k < 3; k++) {
      const f = chords[ci][k] * (1 - mix) + chords[nx][k] * mix
      const lfo = 0.6 + 0.4 * Math.sin(2 * Math.PI * (0.07 + k * 0.021) * tt + k)
      l += Math.sin(2 * Math.PI * f * tt + 0.5 * Math.sin(2 * Math.PI * 0.11 * tt)) * lfo + 0.35 * Math.sin(2 * Math.PI * f * 2.003 * tt) * lfo * 0.5
      r += Math.sin(2 * Math.PI * f * 1.002 * tt + 1) * lfo + 0.35 * Math.sin(2 * Math.PI * f * 1.997 * tt) * lfo * 0.5
    }
    const env = Math.min(1, tt / 3) * Math.min(1, (seconds - tt) / 4)
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, (l / 4.5) * env * 0.5)) * 32767), i * 4)
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, (r / 4.5) * env * 0.5)) * 32767), i * 4 + 2)
  }
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + buf.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22)
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(buf.length, 40)
  writeFileSync(file, Buffer.concat([h, buf]))
}
const musicWav = resolve(OUT, 'music.wav'); music(total + 1, musicWav)
const aargs = ['-y', '-loglevel', 'error', '-i', musicWav]
cueOut.forEach((c) => aargs.push('-i', resolve(AUDIO, c.id + '.wav')))
const nar = cueOut.map((c, k) => `[${k + 1}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=${Math.round(c.t * 1000)}|${Math.round(c.t * 1000)}[n${k}]`).join(';')
const narMix = cueOut.length ? `${cueOut.map((_, k) => `[n${k}]`).join('')}amix=inputs=${cueOut.length}:normalize=0[nar]` : 'anullsrc=r=44100:cl=stereo[nar]'
const af = `${nar};${narMix};[nar]asplit=2[nar1][nar2];[0:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.55[mu];[mu][nar1]sidechaincompress=threshold=0.02:ratio=10:attack=30:release=500[duck];[duck][nar2]amix=inputs=2:normalize=0,alimiter=limit=0.95,atrim=0:${total.toFixed(3)},afade=t=out:st=${(total - 2).toFixed(3)}:d=2[a]`
writeFileSync(resolve(OUT, 'audio-filter.txt'), af)
aargs.push('-filter_complex', af, '-map', '[a]', '-c:a', 'aac', '-b:a', '192k', resolve(OUT, 'audio.m4a'))
sh(aargs)

const finalMp4 = resolve(OUT, 'Little-Internet-Film.mp4')
sh(['-y', '-loglevel', 'error', '-i', videoOut, '-i', resolve(OUT, 'audio.m4a'), '-c:v', 'copy', '-c:a', 'copy', '-movflags', '+faststart', '-shortest', finalMp4])

// ---------------------------------------------------------------- subtitles (English, from the narration)
const ts = (s) => { const ms = Math.round(s * 1000); const z = (v, w = 2) => String(v).padStart(w, '0'); return `${z(Math.floor(ms / 3600000))}:${z(Math.floor(ms / 60000) % 60)}:${z(Math.floor(ms / 1000) % 60)},${z(ms % 1000, 3)}` }
let srt = '', idx = 1
for (const c of cueOut) {
  const text = lineText(c.id), dur = DURS[c.id]
  const sentences = text.match(/[^.!?]+[.!?]?/g)?.map((x) => x.trim()).filter(Boolean) ?? [text]
  const chunks = []
  for (const s of sentences) { if (chunks.length && (chunks.at(-1) + ' ' + s).length < 84) chunks[chunks.length - 1] += ' ' + s; else chunks.push(s) }
  const totalChars = chunks.reduce((a, b) => a + b.length, 0); let at = c.t
  for (const ch of chunks) { const d = (ch.length / totalChars) * dur; srt += `${idx++}\n${ts(at)} --> ${ts(at + d - 0.04)}\n${ch.replace(/(.{1,42})(\s|$)/g, '$1\n').trim()}\n\n`; at += d }
}
writeFileSync(resolve(OUT, 'Little-Internet-Film.srt'), srt)
const report = { total: +total.toFixed(1), target: TARGET, speedOfSilentStretches: +speed.toFixed(2), realHandClip: hasHand, kiroIdeClip: hasKiroClip, segments: plan.filter((e) => e.kind === 'seg').map((e) => e.name), cues: cueOut.map((c) => ({ id: c.id, at: +c.t.toFixed(2) })), warnings: warn }
writeFileSync(resolve(OUT, 'compose-report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
console.log(`\nFilm: ${finalMp4}\nSubtitles: ${resolve(OUT, 'Little-Internet-Film.srt')}`)
