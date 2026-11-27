import { useEffect } from 'preact/hooks'
import type { Ctx } from '../common.tsx'
import { DeskScene } from './DeskScene.tsx'
import { LetterScene } from './LetterScene.tsx'
import { MemoryScene } from './MemoryScene.tsx'
import { RecordScene } from './RecordScene.tsx'
import { SkyScene } from './SkyScene.tsx'

export type LivingScene = 'desk' | 'records' | 'letters' | 'memory' | 'sky'

const SCENES: readonly { id: LivingScene; label: string; en: string }[] = [
  { id: 'desk', label: '书桌', en: 'Desk' },
  { id: 'records', label: '唱片', en: 'Records' },
  { id: 'letters', label: '灯墙', en: 'Lights' },
  { id: 'memory', label: '照片墙', en: 'Memory' },
  { id: 'sky', label: '星空', en: 'Sky' },
]

/** A quiet place inside the home: five lived-in corners, each with its own craft and interaction. */
export function LivingSpace(props: {
  ctx: Ctx
  scene: LivingScene
  onScene: (scene: LivingScene) => void
  onClose: () => void
  onAtelier: () => void
  onWebsite: () => void
}) {
  const zh = typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')
  const now = new Date()
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const season = zh ? ['春', '夏', '秋', '冬'][Math.floor(now.getMonth() / 3)] : ['Spring', 'Summer', 'Autumn', 'Winter'][Math.floor(now.getMonth() / 3)]

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        props.onClose()
        return
      }
      const i = Number(e.key) - 1
      if (i >= 0 && i < SCENES.length) {
        e.preventDefault()
        props.onScene(SCENES[i]!.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [props.onClose, props.onScene])

  return (
    <div class="living" role="dialog" aria-label={zh ? '生活空间' : 'Living space'}>
      <div class="living-vignette" aria-hidden="true" />
      <button type="button" class="living-close" onClick={props.onClose} aria-label={zh ? '离开' : 'Leave'}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      </button>
      <div class="living-clock" aria-label={zh ? '时间与季节' : 'Time and season'}>
        <span class="living-clock-sun" aria-hidden="true" />
        <span>{time}</span>
        <i />
        <span>{season}</span>
      </div>

      <div class="living-stage" key={props.scene}>
        {props.scene === 'desk' && (
          <DeskScene ctx={props.ctx} onAtelier={props.onAtelier} onWebsite={props.onWebsite} />
        )}
        {props.scene === 'records' && <RecordScene />}
        {props.scene === 'letters' && <LetterScene />}
        {props.scene === 'memory' && <MemoryScene ctx={props.ctx} />}
        {props.scene === 'sky' && <SkyScene />}
      </div>

      <nav class="living-rail" aria-label={zh ? '房间角落' : 'Corners'}>
        {SCENES.map((s, i) => (
          <button
            type="button"
            key={s.id}
            class={`living-rail-btn${props.scene === s.id ? ' is-on' : ''}`}
            onClick={() => props.onScene(s.id)}
            aria-current={props.scene === s.id}
            title={`${i + 1} · ${zh ? s.label : s.en}`}
          >
            <span class={`living-rail-art art-${s.id}`} aria-hidden="true" />
            <strong>{zh ? s.label : s.en}</strong>
            <small>{i + 1}</small>
          </button>
        ))}
      </nav>
      <p class="living-hints">{zh ? 'Esc 离开 · 数字键切换角落' : 'Esc leave · number keys switch corners'}</p>
    </div>
  )
}
