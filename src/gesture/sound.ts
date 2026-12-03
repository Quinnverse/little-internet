import { soundContext, soundMuted } from '../editor/ui/sfx.ts'
import { sizeScale, type PatternId } from './patterns.ts'

/**
 * The sounds of the star magic. Synthesised in the browser like the rest of sfx.ts: no files, nothing before a real
 * gesture, silent when the mute switch is on. What each firework sounds like is decided here as plain data (`burstVoices`),
 * so it can be tested without an audio device; `playVoices` is the only part that touches Web Audio.
 *
 * With reduced motion the low thump and the sharp crackle are left out and everything is softer: no sudden pressure.
 */

export type Voice =
  | { kind: 'thump'; at: number; peak: number; from: number; to: number }
  | { kind: 'noise'; at: number; dur: number; peak: number; filter: BiquadFilterType; f0: number; f1: number; q: number }
  | { kind: 'tone'; at: number; dur: number; peak: number; freq: number; freqEnd?: number; type: OscillatorType }

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))

export const prefersReducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** One soft rising two-note "ready" when a fist has gathered all it can. Short and quiet; softer with reduced motion. */
export function chargedVoices(reduced = false): Voice[] {
  const g = reduced ? 0.5 : 1
  return [
    { kind: 'tone', at: 0, dur: 0.32, peak: 0.016 * g, freq: 880, freqEnd: 1320, type: 'sine' },
    { kind: 'tone', at: 0.07, dur: 0.42, peak: 0.011 * g, freq: 1320, freqEnd: 1760, type: 'sine' },
  ]
}

/** The rising whoosh of the light leaving the hand. Heavier charges sound lower and longer. */
export function launchVoices(power: number, reduced = false): Voice[] {
  const p = clamp01(power)
  const g = reduced ? 0.5 : 1
  const dur = reduced ? 0.3 : 0.55
  return [
    { kind: 'noise', at: 0, dur: dur + 0.1, peak: (0.03 + 0.04 * p) * g, filter: 'bandpass', f0: 380 - 120 * p, f1: 2400 + 800 * (1 - p), q: 2.2 },
    { kind: 'tone', at: 0, dur, peak: (0.012 + 0.01 * p) * g, freq: 260 + 120 * (1 - p), freqEnd: 900 + 600 * (1 - p), type: 'sine' },
  ]
}

/** What a firework of this pattern and size sounds like when it opens. */
export function burstVoices(pattern: PatternId, size: number, reduced = false): Voice[] {
  const loud = (0.5 + 0.6 * clamp01(size)) * (reduced ? 0.5 : 1)
  const low = 1 / sizeScale(size) // bigger firework, lower thump
  const out: Voice[] = []
  const thump = (peak: number) => { if (!reduced) out.push({ kind: 'thump', at: 0, peak: peak * loud, from: 150 * low, to: 46 }) }
  const crackle = (at: number, dur: number, peak: number, f = 2600) => { if (!reduced) out.push({ kind: 'noise', at, dur, peak: peak * loud, filter: 'highpass', f0: f, f1: f, q: 0.7 }) }
  const bell = (at: number, freq: number, peak: number, dur = 0.9) => out.push({ kind: 'tone', at, dur, peak: peak * loud, freq, type: 'sine' })
  switch (pattern) {
    case 'ring':
      thump(0.04)
      bell(0.02, 880, 0.02); bell(0.02, 1318, 0.01, 0.7); bell(0.18, 1175, 0.012, 0.8)
      crackle(0.25, 0.4, 0.012)
      break
    case 'spiral':
      thump(0.045)
      out.push({ kind: 'tone', at: 0, dur: 0.9, peak: 0.016 * loud, freq: 500, freqEnd: 1900, type: 'triangle' })
      out.push({ kind: 'noise', at: 0, dur: 0.9, peak: 0.016 * loud, filter: 'bandpass', f0: 700, f1: 3200, q: 3 })
      break
    case 'heart':
      thump(0.035)
      bell(0.02, 523, 0.02, 1.3); bell(0.02, 659, 0.016, 1.3); bell(0.02, 784, 0.014, 1.3)
      break
    case 'star':
      thump(0.03)
      for (let i = 0; i < 5; i++) bell(0.03 + i * 0.07, 1046 * 2 ** ((i * 2) / 12), 0.012, 0.5)
      crackle(0.1, 0.5, 0.012, 3600)
      break
    case 'willow':
      thump(0.05)
      out.push({ kind: 'noise', at: 0.05, dur: 1.6, peak: 0.018 * loud, filter: 'bandpass', f0: 3200, f1: 1400, q: 1.1 })
      crackle(0.5, 0.9, 0.012, 4200)
      break
    case 'custom':
      thump(0.03)
      bell(0.02, 698, 0.018, 1.1); bell(0.1, 1047, 0.012, 1.0)
      crackle(0.2, 0.6, 0.01)
      break
    default: // peony
      thump(0.07)
      crackle(0, 0.45, 0.03)
      crackle(0.5, 0.7, 0.012, 3800)
  }
  return out
}

/** The hum of a fist gathering light: pitch and loudness climb with the charge. */
export function chargeParams(level: number, reduced = false): { freq: number; gain: number } {
  const l = clamp01(level)
  return { freq: 180 + 520 * l * l, gain: (0.004 + 0.016 * l) * (reduced ? 0.5 : 1) }
}

function noiseBuf(c: AudioContext, seconds: number): AudioBufferSourceNode {
  const frames = Math.max(1, Math.floor(c.sampleRate * seconds))
  const buffer = c.createBuffer(1, frames, c.sampleRate)
  const d = buffer.getChannelData(0)
  for (let i = 0; i < frames; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buffer
  return src
}

export function playVoices(voices: readonly Voice[]): void {
  if (soundMuted()) return
  const c = soundContext()
  if (!c) return
  const now = c.currentTime
  for (const v of voices) {
    const at = now + v.at
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, at)
    if (v.kind === 'thump') {
      const o = c.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(v.from, at)
      o.frequency.exponentialRampToValueAtTime(v.to, at + 0.14)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v.peak), at + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.28)
      o.connect(g).connect(c.destination)
      o.start(at); o.stop(at + 0.3)
    } else if (v.kind === 'noise') {
      const n = noiseBuf(c, v.dur + 0.05)
      const f = c.createBiquadFilter()
      f.type = v.filter
      f.Q.value = v.q
      f.frequency.setValueAtTime(v.f0, at)
      if (v.f1 !== v.f0) f.frequency.exponentialRampToValueAtTime(v.f1, at + v.dur)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v.peak), at + Math.min(0.06, v.dur * 0.3))
      g.gain.exponentialRampToValueAtTime(0.0001, at + v.dur)
      n.connect(f).connect(g).connect(c.destination)
      n.start(at); n.stop(at + v.dur + 0.05)
    } else {
      const o = c.createOscillator()
      o.type = v.type
      o.frequency.setValueAtTime(v.freq, at)
      if (v.freqEnd) o.frequency.exponentialRampToValueAtTime(v.freqEnd, at + v.dur)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v.peak), at + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, at + v.dur)
      o.connect(g).connect(c.destination)
      o.start(at); o.stop(at + v.dur + 0.05)
    }
  }
}

/** One quiet voice for the whole time a fist is gathering. It stops by itself if the updates stop (the hand left). */
export class ChargeVoice {
  private node: { osc: OscillatorNode; gain: GainNode } | null = null
  private last = 0
  private watch = 0

  set(level: number): void {
    if (soundMuted()) return this.stop()
    const c = soundContext()
    if (!c) return
    const { freq, gain } = chargeParams(level, prefersReducedMotion())
    if (!this.node) {
      const osc = c.createOscillator(), g = c.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      g.gain.value = 0.0001
      osc.connect(g).connect(c.destination)
      osc.start()
      this.node = { osc, gain: g }
      this.watch = window.setInterval(() => { if (performance.now() - this.last > 220) this.stop() }, 120)
    }
    this.last = performance.now()
    this.node.osc.frequency.setTargetAtTime(freq, c.currentTime, 0.05)
    this.node.gain.gain.setTargetAtTime(gain, c.currentTime, 0.05)
  }

  stop(): void {
    window.clearInterval(this.watch)
    const n = this.node
    this.node = null
    if (!n) return
    try {
      const c = n.osc.context
      n.gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.04)
      n.osc.stop(c.currentTime + 0.2)
    } catch { /* already stopped */ }
  }
}
