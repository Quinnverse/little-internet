import { useState } from 'preact/hooks'
import {
  JOURNEY_STEPS,
  OPTIONAL_STEPS,
  firstDayComplete,
  nextStep,
  progressInfo,
  status,
  type JourneyStep,
  type Onboarding,
} from '../../core/onboarding.ts'
import { getLang } from '../i18n.ts'
import { Icon, type IconName } from './icons.tsx'

const COPY = {
  en: {
    dayOne: 'Moving in',
    sub: 'Boo walks you through it. One step at a time — pause, skip or replay whenever you like.',
    pausedSub: 'Paused. The home is yours; the guide will wait.',
    hide: 'Hide this guide',
    pause: 'Pause',
    resume: 'Resume',
    replay: 'Show again',
    skip: 'Not now',
    next: 'Boo would show you this next',
    now: 'Right now',
    optional: 'Whenever you like',
    done: 'All done — this home is yours now ✦',
    of: '{done}/{total}',
    steps: {
      arrive: 'The door opens',
      key: 'Take the key to your home',
      name: 'Your name and your character',
      house: 'Choose a cabin or a villa',
      enter: 'Walk around your home',
      boo: 'Say hello to Boo',
      place: 'Place or move one thing',
      write: 'Write your first record',
      computer: 'Use the computer to open your website',
      web: 'Decorate the website once',
      mail: 'Meet the mailbox, friends and gifts',
      camera: 'Try the camera and drawing in the air',
    } as Record<JourneyStep, string>,
    hint: {
      arrive: 'Replay the opening',
      key: '—',
      name: 'Open settings to change it',
      house: 'Change the house in decorating',
      enter: 'Tap the floor to walk',
      boo: 'Tap Boo',
      place: 'Open decorating',
      write: 'Open the diary',
      computer: 'Tap the computer',
      web: 'Open the website studio',
      mail: 'Open letters',
      camera: 'Turn the camera on',
    } as Record<JourneyStep, string>,
  },
  zh: {
    dayOne: '搬进来',
    sub: 'Boo 带你走一遍。一次一步——随时可以暂停、跳过或再看一遍。',
    pausedSub: '已暂停。家是你的，引导会等着你。',
    hide: '收起引导',
    pause: '暂停',
    resume: '继续',
    replay: '再看一遍',
    skip: '待会儿再说',
    next: 'Boo 接下来想带你看这个',
    now: '现在',
    optional: '随时都可以试',
    done: '都做到了——这个家现在真正属于你了 ✦',
    of: '{done}/{total}',
    steps: {
      arrive: '门开了',
      key: '领取这个家的钥匙',
      name: '你的名字和形象',
      house: '选择木屋或别墅',
      enter: '在家里四处走走',
      boo: '和 Boo 打个招呼',
      place: '摆放或挪动一件东西',
      write: '写下第一条记录',
      computer: '用电脑打开你的网站',
      web: '装修一次网页',
      mail: '认识信箱、好友和礼物',
      camera: '试试摄像头和空中绘画',
    } as Record<JourneyStep, string>,
    hint: {
      arrive: '重看开场',
      key: '—',
      name: '在设置里修改',
      house: '在家园装修里更换',
      enter: '点地板就能走',
      boo: '点一下 Boo',
      place: '打开家园装修',
      write: '打开发日记',
      computer: '点一下电脑',
      web: '打开网站工坊',
      mail: '打开信箱',
      camera: '打开摄像头',
    } as Record<JourneyStep, string>,
  },
}

const STEP_ICON: Record<JourneyStep, IconName> = {
  arrive: 'door',
  key: 'lock',
  name: 'pen',
  house: 'home',
  enter: 'home',
  boo: 'ghost',
  place: 'sofa',
  write: 'book',
  computer: 'computer',
  web: 'palette',
  mail: 'mail',
  camera: 'eye',
}

const fmt = (s: string, o: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''))

/**
 * The first-run journey card. It never blocks the scene and never chains popups:
 * one card, twelve steps, a single highlighted "next" step the owner can act on.
 */
export function FirstDay(props: {
  onboarding: Onboarding
  /** The step the guide points at right now. */
  objective?: JourneyStep | null
  onHide: () => void
  onPause: (paused: boolean) => void
  onReplay: () => void
  onSkip: (step: JourneyStep) => void
  onGo: (step: JourneyStep) => void
}) {
  const zh = getLang() === 'zh'
  const c = zh ? COPY.zh : COPY.en
  // A phone has no room for twelve rows next to Boo's bubble: the card starts folded to one line.
  const phone = typeof window !== 'undefined' && window.innerWidth <= 640
  const [open, setOpen] = useState(!phone)
  const o = props.onboarding
  const info = progressInfo(o)
  const pct = Math.round(info.ratio * 100)
  const allDone = firstDayComplete(o)
  const next = nextStep(o)
  // On a phone the card lists what is still ahead (at most four), not the whole journey.
  const rows = phone ? JOURNEY_STEPS.filter((s) => status(o, s) !== 'done').slice(0, 4) : JOURNEY_STEPS
  const hiddenRows = phone ? JOURNEY_STEPS.filter((s) => status(o, s) !== 'done').length - rows.length : 0

  return (
    <aside class={`first-day${o.dismissed ? ' is-hidden' : ''}${o.paused ? ' is-paused' : ''}`} aria-label={c.dayOne}>
      <div class="fd-head">
        <div>
          <strong>
            {c.dayOne}
            <span class="fd-count">{fmt(c.of, { done: info.done + info.skipped, total: info.total })}</span>
          </strong>
          <p class="fd-sub">{o.paused ? c.pausedSub : c.sub}</p>
        </div>
        <button type="button" class="fd-collapse" onClick={() => setOpen((v) => !v)} aria-label={open ? c.hide : c.dayOne} aria-expanded={open}>
          <Icon name={open ? 'down' : 'up'} size={16} />
        </button>
      </div>

      {open && (
        <div class="fd-body">
          {props.objective && !o.paused && (
            <p class="fd-objective">
              <span class="fd-goal-dot" aria-hidden="true" />
              <span>
                {c.now}: {c.hint[props.objective]}
              </span>
            </p>
          )}
          <div class="fd-progress" aria-label={`${pct}%`}>
            <span class="fd-bar" style={{ width: `${pct}%` }} />
          </div>
          <ol class="fd-steps">
            {rows.map((s) => {
              const st = status(o, s)
              const optional = OPTIONAL_STEPS.includes(s)
              const isNext = !o.paused && s === next
              return (
                <li key={s} class={`${st === 'done' ? 'is-done' : st === 'skipped' ? 'is-skipped' : ''}${isNext ? ' is-next' : ''}`}>
                  <button
                    type="button"
                    class="fd-step"
                    onClick={() => props.onGo(s)}
                    aria-label={`${c.steps[s]} — ${c.hint[s]}`}
                    title={c.hint[s]}
                    disabled={st === 'done'}
                  >
                    <span class="fd-check" aria-hidden="true">
                      {st === 'done' ? <Icon name="star" size={13} /> : <Icon name={STEP_ICON[s]} size={15} />}
                    </span>
                    <span class="fd-label">
                      {c.steps[s]}
                      {optional && <span class="fd-opt">{c.optional}</span>}
                    </span>
                  </button>
                  {st === 'pending' && !optional && (
                    <button type="button" class="fd-skip" onClick={() => props.onSkip(s)} aria-label={`${c.skip}: ${c.steps[s]}`}>
                      {c.skip}
                    </button>
                  )}
                </li>
              )
            })}
          </ol>
          {phone && hiddenRows > 0 && <p class="fd-next">{zh ? `另外还有 ${hiddenRows} 步` : `${hiddenRows} more step${hiddenRows > 1 ? 's' : ''}`}</p>}
          {next && !o.paused && <p class="fd-next">{c.next}</p>}
          {allDone && <p class="fd-complete">{c.done}</p>}
          <div class="fd-foot">
            <button type="button" class="fd-act" onClick={() => props.onPause(!o.paused)}>
              <Icon name={o.paused ? 'play' : 'pause'} size={14} /> {o.paused ? c.resume : c.pause}
            </button>
            <button type="button" class="fd-act" onClick={props.onReplay}>
              <Icon name="reset" size={14} /> {c.replay}
            </button>
            <button type="button" class="fd-hide" onClick={props.onHide}>{c.hide}</button>
          </div>
        </div>
      )}
    </aside>
  )
}
