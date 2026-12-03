import type { NightSky } from '../room3d/nightsky.ts'
import { ChargeVoice, burstVoices, chargedVoices, launchVoices, playVoices, prefersReducedMotion } from './sound.ts'
import { SIZE_DEFAULT, StrokeCollector, clamp01, isPattern, type PatternId, type Stroke } from './patterns.ts'

/**
 * What the owner has chosen for the next firework (shape and size) and what they have drawn for the 'custom' shape, plus
 * the one place that turns "let one go" into a rocket, a burst and their sounds. The night window and Star Hill both use it,
 * so the camera, the mouse and the keyboard all fire exactly the same fireworks.
 */
const KEY = 'li-star-pattern'

export type Launch = { x: number; y: number; tx: number; ty: number; power: number; size?: number }

export class StarMagic {
  pattern: PatternId = 'peony'
  size = SIZE_DEFAULT
  /** The size came from the distance between two hands (shown by the slider and the picker). */
  sizeFromHands = false
  readonly strokes = new StrokeCollector()
  /** Width over height of the sky on screen, so a drawn circle stays a circle. */
  aspect: () => number = () => 1.6
  /** Called when something the interface shows has changed. */
  onChange: (() => void) | null = null
  private charge = new ChargeVoice()
  private lastSizeNote = 0
  /** The "fully charged" cue plays once per hold. */
  private pinged = false

  constructor() {
    try {
      const v = localStorage.getItem(KEY)
      if (isPattern(v)) this.pattern = v
    } catch { /* storage is optional */ }
  }

  setPattern(p: PatternId): void {
    this.pattern = p
    try { localStorage.setItem(KEY, p) } catch { /* the choice still holds for this visit */ }
    this.onChange?.()
  }

  setSize(size: number, fromHands = false): void {
    const s = clamp01(size)
    if (Math.abs(s - this.size) < 0.015 && fromHands === this.sizeFromHands) return
    this.size = s
    this.sizeFromHands = fromHands
    const now = performance.now()
    if (!fromHands || now - this.lastSizeNote > 120) { this.lastSizeNote = now; this.onChange?.() }
  }

  get customReady(): boolean { return this.strokes.ready }

  clearShape(sky?: NightSky | null): void {
    this.strokes.clear()
    sky?.clear()
    this.onChange?.()
  }

  // --- drawing: the sparks follow the pointer or finger, and the strokes are remembered for the custom shape.
  draw(sky: NightSky, x: number, y: number): void {
    sky.setGuide(this.pattern === 'custom')
    sky.draw(x, y)
    this.strokes.add(x, y, this.aspect())
  }

  lift(sky: NightSky): void {
    sky.lift()
    const before = this.strokes.count
    this.strokes.lift()
    if (this.pattern === 'custom' && this.strokes.count !== before) this.onChange?.()
  }

  // --- the fist and the two hands
  gather(sky: NightSky, x: number, y: number, level: number): void {
    sky.gather(x, y, level)
    this.charge.set(level)
    if (level >= 0.98 && !this.pinged) { this.pinged = true; playVoices(chargedVoices(prefersReducedMotion())) }
    else if (level < 0.5) this.pinged = false
  }

  orb(sky: NightSky, x: number, y: number, radius: number, size: number): void {
    sky.orb(x, y, radius)
    this.setSize(size, true)
  }

  /** Light let go: a rocket, then the firework of the chosen shape and size. `size` from the hands wins over the slider. */
  launch(sky: NightSky, c: Launch): void {
    this.charge.stop()
    this.pinged = false
    const size = c.size ?? this.size
    if (c.size !== undefined) this.setSize(c.size, true)
    const opts = this.take(size)
    const reduced = prefersReducedMotion()
    sky.launch(c.x, c.y, c.tx, c.ty, c.power, opts)
    playVoices(launchVoices(c.power, reduced))
    window.setTimeout(() => playVoices(burstVoices(opts.pattern, size, reduced)), reduced ? 260 : 560)
  }

  /** A firework straight away at a point (a double click, a button). */
  letGo(sky: NightSky, x: number, y: number, power = 0.8): void {
    const opts = this.take(this.size)
    sky.burst(x, y, undefined, power, opts)
    playVoices(burstVoices(opts.pattern, this.size, prefersReducedMotion()))
  }

  /** The options the sky needs for the next firework; uses up the drawn shape if this one is made from it. */
  private take(size: number): { pattern: PatternId; size: number; strokes?: Stroke[] } {
    if (this.pattern === 'custom' && this.strokes.ready) {
      const strokes = this.strokes.strokes()
      this.strokes.clear()
      this.onChange?.()
      return { pattern: 'custom', size, strokes }
    }
    return { pattern: this.pattern === 'custom' ? 'peony' : this.pattern, size }
  }

  stopCharge(): void { this.charge.stop(); this.pinged = false }
  dispose(): void { this.charge.stop(); this.onChange = null }
}
