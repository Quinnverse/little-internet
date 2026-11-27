import { useEffect, useRef, useState } from 'preact/hooks'

type AudioRig = { ctx: AudioContext; master: GainNode; osc: OscillatorNode[]; timer: number }

const ALBUMS = [
  { id: 'rain', title: 'Rainy Window', artist: 'Side A · 03:42', color: '#7fa6a0', label: '#f4c9d6' },
  { id: 'summer', title: 'Long Summer', artist: 'Side B · 04:18', color: '#d9a05b', label: '#fff0b8' },
  { id: 'night', title: 'Quiet Night', artist: 'Side A · 05:06', color: '#6c5f9e', label: '#d8d3ff' },
  { id: 'home', title: 'Coming Home', artist: 'Side B · 03:56', color: '#b4716a', label: '#ffe2cf' },
] as const

const CHORDS = [
  [220, 277.18, 329.63],
  [196, 246.94, 293.66],
  [174.61, 220, 261.63],
  [164.81, 207.65, 246.94],
]

/** A small suitcase record player that actually makes a soft, warm sound. */
export function RecordScene() {
  const zh = typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')
  const [album, setAlbum] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolume] = useState(0.35)
  const rig = useRef<AudioRig | null>(null)
  const current = ALBUMS[album]!

  const stop = () => {
    const r = rig.current
    if (!r) return
    window.clearInterval(r.timer)
    r.master.gain.cancelScheduledValues(r.ctx.currentTime)
    r.master.gain.setTargetAtTime(0, r.ctx.currentTime, 0.18)
    window.setTimeout(() => void r.ctx.close().catch(() => undefined), 700)
    rig.current = null
  }

  const start = async () => {
    if (rig.current) return
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return setPlaying(false)
    const ctx = new AC()
    await ctx.resume()
    const master = ctx.createGain()
    master.gain.value = 0
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1600
    filter.Q.value = 0.6
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.28
    const feedback = ctx.createGain()
    feedback.gain.value = 0.22
    filter.connect(master)
    filter.connect(delay)
    delay.connect(feedback)
    feedback.connect(delay)
    delay.connect(master)
    master.connect(ctx.destination)

    const osc = [0, 1, 2].map((i) => {
      const o = ctx.createOscillator()
      o.type = i === 0 ? 'sine' : 'triangle'
      o.frequency.value = CHORDS[0]![i]!
      const g = ctx.createGain()
      g.gain.value = i === 0 ? 0.16 : 0.085
      o.connect(g)
      g.connect(filter)
      o.start()
      return o
    })
    master.gain.setTargetAtTime(volume, ctx.currentTime, 0.4)
    let chord = 0
    const timer = window.setInterval(() => {
      chord = (chord + 1) % CHORDS.length
      osc.forEach((o, i) => o.frequency.setTargetAtTime(CHORDS[chord]![i]!, ctx.currentTime, 0.8))
    }, 4200)
    rig.current = { ctx, master, osc, timer }
    setPlaying(true)
  }

  useEffect(() => {
    const r = rig.current
    if (r) r.master.gain.setTargetAtTime(volume, r.ctx.currentTime, 0.1)
  }, [volume])

  useEffect(() => () => stop(), [])

  const toggle = () => {
    if (playing) {
      stop()
      setPlaying(false)
    } else void start()
  }

  return (
    <div class="record-scene">
      <div class="record-wall" aria-hidden="true" />
      <div class="record-collage" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => (
          <span key={i} class={`record-pin pin-${i}`}>
            <i />
            <b>{['春', '你', '晴', '晚', '家', '猫'][i % 6]}</b>
          </span>
        ))}
      </div>

      <div class="record-shelf" aria-hidden="true">
        <span class="record-tree" />
        <span class="record-shelf-board" />
      </div>

      <div class="record-player-wrap">
        <div class={`record-player${playing ? ' is-playing' : ''}`}>
          <div class="record-lid">
            <span>CROSLEY</span>
          </div>
          <div class="record-deck">
            <div class="record-platter">
              <div class="record-vinyl" style={{ background: current.color }}>
                <div class="record-grooves" />
                <div class="record-label" style={{ background: current.label }}>{current.title.slice(0, 1)}</div>
                <div class="record-hole" />
              </div>
            </div>
            <div class="record-tonearm"><span /></div>
            <div class="record-controls">
              <span class="record-light" />
              <button type="button" onClick={toggle} aria-label={playing ? (zh ? '暂停' : 'Pause') : (zh ? '播放' : 'Play')}>
                {playing ? '❚❚' : '▶'}
              </button>
              <span class="record-knob" />
            </div>
          </div>
          <div class="record-case" />
        </div>
        <div class="record-now">
          <strong>{current.title}</strong>
          <span>{current.artist}</span>
          <label>
            <span>{zh ? '音量' : 'Volume'}</span>
            <input type="range" min="0" max="1" step="0.01" value={volume} onInput={(e) => setVolume(Number(e.currentTarget.value))} />
          </label>
        </div>
      </div>

      <div class="record-crate" aria-hidden="true">
        {ALBUMS.map((a, i) => <span key={a.id} class={`record-sleeve s${i}`} style={{ background: a.color }} />)}
      </div>
      <div class="record-picker" role="group" aria-label={zh ? '唱片' : 'Records'}>
        {ALBUMS.map((a, i) => (
          <button
            type="button"
            key={a.id}
            class={album === i ? 'on' : ''}
            onClick={() => { setAlbum(i); if (!playing) void start().then(() => setPlaying(true)) }}
          >
            <i style={{ background: a.color }} />
            {a.title}
          </button>
        ))}
      </div>
    </div>
  )
}
