// growth: the Little garden sheet, the quiet "it grew" line on return, and the demo-time chip.
import '../styles/growth.css'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { autoSlot } from '../core/room.ts'
import type { Project } from '../core/schema.ts'
import { addDecor, collectFind, growthHomeId, plantSeed, removePlant, setPostObject, touchGrowthSeen } from '../editor/commands.ts'
import { randomId } from '../editor/ids.ts'
import { tgr } from '../editor/i18nGrowth.ts'
import { useLang } from '../editor/i18n.ts'
import { GhostIcon, Sheet, run, type Ctx } from '../editor/ui/common.tsx'
import { Icon, type IconName } from '../editor/ui/icons.tsx'
import { findById, todaysFind } from './finds.ts'
import { ageMs, ageWords, demoClock, returnLine, shownStage, SPECIES, speciesOf, STAGE_COUNT, STAGE_NOUN, type Plant, type Stage } from './growth.ts'
import { noteFor } from './notes.ts'
import { PlantArt } from './PlantArt.tsx'
import { capturePreviousSeen, markReturnShown, previousSeen, sessionReturnLine } from './session.ts'

/** Re-renders when the demo clock moves. */
function useDemoTick(): number {
  const [n, setN] = useState(0)
  useEffect(() => demoClock.subscribe(() => setN((v) => v + 1)), [])
  return n
}

/**
 * The stage and species to draw in the 3D room for the first plant, or undefined when there is no plant. Follows the demo clock
 * when it is on, and re-checks every few minutes so a long session stays true.
 */
export function usePlantStage(project: Project): { stage: Stage; species: string } | undefined {
  useDemoTick()
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((v) => v + 1), 5 * 60_000)
    return () => window.clearInterval(id)
  }, [])
  const g = project.privateHome?.growth
  const plant = g?.plants[0]
  if (!plant) return undefined
  return { stage: shownStage(plant, demoClock.now(), demoClock.active ? undefined : g?.lastSeen), species: plant.species }
}

const dayWord = (n: number) => (n === 1 ? tgr('demo.plus', { n }) : tgr('demo.plusN', { n }))

function PlantView(props: { ctx: Ctx; plant: Plant; big: boolean; lang: 'en' | 'zh'; lastSeen: string | undefined }) {
  const { ctx, plant, lang } = props
  const now = demoClock.now()
  const stage = shownStage(plant, now, demoClock.active ? undefined : props.lastSeen)
  const sp = speciesOf(plant.species)
  const stageName = STAGE_NOUN[stage][lang]
  const stageCap = stageName.charAt(0).toUpperCase() + stageName.slice(1)
  const age = ageWords(ageMs(plant, now), lang)
  const line = demoClock.active ? tgr('plant.demoLine', { stage: stageCap, age }) : tgr('plant.line', { stage: stageCap, age })
  const title = plant.name?.trim() || sp[lang]
  const remove = () => {
    if (window.confirm(tgr('plant.removeConfirm'))) run(ctx, removePlant(plant.id))
  }
  const dots = (
    <ul class="gp-stages" aria-hidden="true">
      {Array.from({ length: STAGE_COUNT }, (_, i) => <li key={i} class={i <= stage ? 'on' : ''} />)}
    </ul>
  )
  if (props.big) {
    return (
      <div class="gp-hero" data-testid="gp-plant" data-stage={stage}>
        <PlantArt stage={stage} species={plant.species} size={150} label={`${title}: ${stageName}`} />
        <h3>{title}</h3>
        <p class="gp-age" data-testid="gp-age">{line}</p>
        {dots}
        <p class="gp-note">{tgr('plant.grows')}</p>
        <button type="button" class="btn gp-remove" onClick={remove}>{tgr('plant.remove')}</button>
      </div>
    )
  }
  return (
    <div class="gp-plant-card" data-testid="gp-plant" data-stage={stage}>
      <PlantArt stage={stage} species={plant.species} size={64} label={`${title}: ${stageName}`} />
      <div>
        <b>{title}</b>
        <p>{line}</p>
      </div>
      <button type="button" class="btn gp-remove" onClick={remove}>{tgr('plant.remove')}</button>
    </div>
  )
}

function PlantForm(props: { ctx: Ctx; lang: 'en' | 'zh'; first: boolean }) {
  const { ctx, lang } = props
  const [species, setSpecies] = useState<string>(SPECIES[0]!.id)
  const [name, setName] = useState('')
  const go = () => {
    if (run(ctx, plantSeed(randomId(), species, new Date().toISOString(), name))) setName('')
  }
  return (
    <form class="gp-plant-form" onSubmit={(e) => { e.preventDefault(); go() }}>
      <h3>{props.first ? tgr('plant.form') : tgr('plant.formAnother')}</h3>
      <div class="gp-species" role="group" aria-label={tgr('plant.kind')}>
        {SPECIES.map((s) => (
          <button type="button" key={s.id} class={`chip ${species === s.id ? 'selected' : ''}`} aria-pressed={species === s.id} data-testid={`gp-species-${s.id}`} onClick={() => setSpecies(s.id)}>
            <i class="gp-dot" style={`background:${s.bloom}`} />
            {s[lang]}
          </button>
        ))}
      </div>
      <label>
        {tgr('plant.name')}
        <input maxLength={40} value={name} onInput={(e) => setName(e.currentTarget.value)} data-testid="gp-name" />
      </label>
      <button class="btn primary" type="submit" data-testid="gp-plant-go">{tgr('plant.go')}</button>
    </form>
  )
}

function FindCard(props: { ctx: Ctx; lang: 'en' | 'zh' }) {
  const { ctx, lang } = props
  const zh = lang === 'zh'
  const p = ctx.project
  const g = p.privateHome?.growth
  const { date, item, collected } = todaysFind(g?.finds ?? [], growthHomeId(p), Date.now())
  const post = collected ? p.posts.find((x) => x.id === collected.postId) : undefined
  const placed = post ? p.room.memory.find((m) => m.postId === post.id) : undefined
  const hasSlot = !!autoSlot(p.room, item.kind)
  const keep = () => run(ctx, collectFind(date, item.id, randomId(), new Date().toISOString()), tgr('find.kept'))
  const place = () => post && run(ctx, setPostObject(post.id, findById(collected!.itemId)?.kind ?? item.kind, 'm' + randomId()), tgr('find.placedNow'))
  const unplace = () => post && run(ctx, setPostObject(post.id, null, ''))
  return (
    <section class="gp-find-card" data-testid="gp-find" aria-label={tgr('find.title')}>
      <h3>{tgr('find.title')}</h3>
      <div class="gp-find-row">
        <span class="gp-find-icon" aria-hidden="true"><Icon name={item.kind as IconName} size={26} /></span>
        <div>
          <p><b data-testid="gp-find-name">{zh ? item.zh : item.en}</b></p>
          <p class="gp-flavour">{zh ? item.flavourZh : item.flavourEn}</p>
        </div>
      </div>
      <div class="gp-find-actions">
        {!collected && <button type="button" class="btn primary" data-testid="gp-find-keep" onClick={keep}>{tgr('find.keep')}</button>}
        {collected && !post && <p class="gp-note">{tgr('find.gone')}</p>}
        {post && placed && (<><span class="gp-note" data-testid="gp-find-placed">{tgr('find.placed')}</span><button type="button" class="btn" onClick={unplace}>{tgr('find.unplace')}</button></>)}
        {post && !placed && hasSlot && <button type="button" class="btn primary" data-testid="gp-find-place" onClick={place}>{tgr('find.place')}</button>}
        {post && !placed && !hasSlot && <p class="gp-note" data-testid="gp-find-noslot">{tgr('find.noSlot')}</p>}
      </div>
      <p class="gp-note">{tgr('find.note')}</p>
    </section>
  )
}

function DemoTime() {
  useDemoTick()
  const n = demoClock.offsetDays
  return (
    <details class="gp-demo" data-testid="gp-demo">
      <summary>{tgr('demo.summary')}</summary>
      <div class="gp-demo-body">
        <p>{tgr('demo.explain')}</p>
        <p>{tgr('find.realClock')}</p>
        <div class="gp-demo-row">
          {[1, 3, 7].map((d) => <button type="button" key={d} class="btn" data-testid={`gp-demo-${d}`} onClick={() => demoClock.advanceDays(d)}>{dayWord(d)}</button>)}
          <button type="button" class="btn" data-testid="gp-demo-reset" disabled={!demoClock.active} onClick={() => demoClock.reset()}>{tgr('demo.reset')}</button>
        </div>
        <p class={demoClock.active ? 'gp-demo-on' : ''} data-testid="gp-demo-status">{demoClock.active ? tgr('demo.on', { n }) : tgr('demo.off')}</p>
      </div>
    </details>
  )
}

export function GrowthSheet(props: { ctx: Ctx; close: () => void }) {
  const { ctx } = props
  const lang = useLang() === 'zh' ? 'zh' : 'en'
  useDemoTick()
  const g = ctx.project.privateHome?.growth
  const plants = g?.plants ?? []
  const note = noteFor(
    { plants, finds: g?.finds ?? [], lastSeen: previousSeen() ?? g?.lastSeen, homeId: growthHomeId(ctx.project) },
    demoClock.now(),
    lang,
    { demo: demoClock.active },
  )
  return (
    <Sheet title={tgr('garden.title')} onClose={props.close}>
      <div class="gp-sheet" data-testid="gp-sheet">
        {plants.length === 0 && <p class="gp-note">{tgr('plant.empty')}</p>}
        {plants[0] && <PlantView ctx={ctx} plant={plants[0]} big lang={lang} lastSeen={g?.lastSeen} />}
        {plants.length > 1 && (
          <div class="gp-plants">
            {plants.slice(1).map((pl) => <PlantView key={pl.id} ctx={ctx} plant={pl} big={false} lang={lang} lastSeen={g?.lastSeen} />)}
          </div>
        )}
        {plants.length > 0 && !ctx.project.room.decor.some((d) => d.kind === 'plant') && (
          <div class="gp-find-actions">
            <button type="button" class="btn" data-testid="gp-put-in-room" onClick={() => run(ctx, addDecor('d' + randomId(), 'plant'))}>{tgr('plant.putInRoom')}</button>
            <p class="gp-note">{tgr('plant.putInRoomNote')}</p>
          </div>
        )}
        <DemoTime />
        <div class="gp-boo" data-testid="gp-boo">
          <GhostIcon color={ctx.project.ghost.color} size={30} />
          <div>
            <p class="gp-note">{tgr('boo.says')}</p>
            <p data-testid="gp-boo-note">{note}</p>
          </div>
        </div>
        <FindCard ctx={ctx} lang={lang} />
        {plants.length === 0 ? <PlantForm ctx={ctx} lang={lang} first /> : (
          <details class="gp-demo"><summary>{tgr('plant.formAnother')}</summary><PlantForm ctx={ctx} lang={lang} first={false} /></details>
        )}
        <p class="gp-note">{tgr('garden.private')}</p>
      </div>
    </Sheet>
  )
}

/**
 * Lives on the home. On opening, it says at most one true line (a plant reached a new stage since the last visit), then records
 * the visit on the real clock. It never asks for anything, is dismissed by a tap, and shows nothing when nothing changed.
 * It also shows a small chip while the demo clock is on, so the room is never mistaken for real time.
 */
export function GrowthHome(props: { ctx: Ctx; hidden: boolean }) {
  const { ctx } = props
  const zh = useLang() === 'zh'
  useDemoTick()
  const line = useMemo(() => {
    const g = ctx.project.privateHome?.growth
    capturePreviousSeen(g?.lastSeen)
    return sessionReturnLine(() => (g ? returnLine(g.plants, g.lastSeen, Date.now()) : null))
    // Once per opening of the home, before the visit is recorded below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [shown, setShown] = useState(false)
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (ctx.project.privateHome?.growth) ctx.apply(touchGrowthSeen(new Date().toISOString()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!line) return
    const a = window.setTimeout(() => { setShown(true); markReturnShown() }, 4500)
    const b = window.setTimeout(() => setGone(true), 4500 + 14000)
    return () => { window.clearTimeout(a); window.clearTimeout(b) }
  }, [line])
  return (
    <>
      {line && shown && !gone && !props.hidden && (
        <div class="gp-return" role="status" aria-live="polite" data-testid="gp-return" onClick={() => setGone(true)}>
          <p>{zh ? line.zh : line.en}</p>
        </div>
      )}
      {demoClock.active && (
        <div class="gp-demo-chip" role="status" data-testid="gp-demo-chip">
          {tgr('demo.chip', { n: demoClock.offsetDays })}
          <button type="button" onClick={() => demoClock.reset()}>{tgr('demo.chipReset')}</button>
        </div>
      )}
    </>
  )
}
