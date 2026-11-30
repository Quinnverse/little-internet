import type { ComponentChildren } from 'preact'
import type { SiteDesign, SitePage } from '../../../core/design.ts'
import * as D from '../../../core/designOps.ts'
import { ts, type SiteKey } from '../../i18nSite.ts'
import '../../../styles/atelier-free.css'

type Apply = (op: D.DesignOp, key?: string) => boolean

const Svg = (props: { children: ComponentChildren }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{props.children}</svg>
)

const ICONS: Record<string, ComponentChildren> = {
  alignLeft: <><path d="M4 3v18" /><rect x="7" y="6" width="13" height="4" /><rect x="7" y="14" width="8" height="4" /></>,
  alignCenter: <><path d="M12 3v18" /><rect x="5" y="6" width="14" height="4" /><rect x="8" y="14" width="8" height="4" /></>,
  alignRight: <><path d="M20 3v18" /><rect x="4" y="6" width="13" height="4" /><rect x="9" y="14" width="8" height="4" /></>,
  alignTop: <><path d="M3 4h18" /><rect x="6" y="7" width="4" height="13" /><rect x="14" y="7" width="4" height="8" /></>,
  alignMiddle: <><path d="M3 12h18" /><rect x="6" y="5" width="4" height="14" /><rect x="14" y="8" width="4" height="8" /></>,
  alignBottom: <><path d="M3 20h18" /><rect x="6" y="4" width="4" height="13" /><rect x="14" y="9" width="4" height="8" /></>,
  distH: <><path d="M4 3v18M20 3v18" /><rect x="9.5" y="7" width="5" height="10" /></>,
  distV: <><path d="M3 4h18M3 20h18" /><rect x="7" y="9.5" width="10" height="5" /></>,
  front: <><rect x="4" y="4" width="10" height="10" fill="none" /><rect x="10" y="10" width="10" height="10" fill="currentColor" /></>,
  forward: <><rect x="4" y="4" width="10" height="10" /><path d="M13 20v-6M10.5 16.5 13 14l2.5 2.5" /></>,
  backward: <><rect x="10" y="10" width="10" height="10" /><path d="M7 4v6M4.5 7.5 7 10l2.5-2.5" /></>,
  back: <><rect x="4" y="4" width="10" height="10" fill="currentColor" /><rect x="10" y="10" width="10" height="10" /></>,
  group: <><rect x="3" y="3" width="8" height="8" /><rect x="13" y="13" width="8" height="8" /><path d="M3 15h6v6H3zM15 3h6v6h-6z" strokeDasharray="2 2" /></>,
  ungroup: <><rect x="3" y="3" width="8" height="8" /><rect x="13" y="13" width="8" height="8" /></>,
  snap: <><path d="M12 3v18M3 12h18" strokeDasharray="3 2" /><circle cx="12" cy="12" r="3" /></>,
  rotate: <><path d="M20 12a8 8 0 1 1-2.5-5.8" /><path d="M20 4v5h-5" /></>,
  several: <><rect x="3" y="5" width="11" height="11" /><rect x="10" y="9" width="11" height="11" /><path d="m13 14 2.5 2.5L19 12" /></>,
}

function Btn(props: { icon: string; label: SiteKey; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  const label = ts(props.label)
  return (
    <button type="button" class="af-btn" title={label} aria-label={label} disabled={props.disabled} aria-pressed={props.pressed} onClick={props.onClick}>
      <Svg>{ICONS[props.icon]}</Svg>
    </button>
  )
}

/**
 * The arrange toolbar above the preview: free canvas on/off, and for a free page: align, spread evenly,
 * stacking order, group, multi-select toggle (for touch), snapping and 15° turning.
 * Every button is one DesignOp, so one undo step.
 */
export function FreeToolbar(props: {
  d: SiteDesign
  page: SitePage
  selection: string[]
  apply: Apply
  phone: boolean
  several: boolean
  setSeveral: (v: boolean) => void
  snap: boolean
  setSnap: (v: boolean) => void
  rotateSnap: boolean
  setRotateSnap: (v: boolean) => void
  newGroup: () => string
  /** What the preview can measure of the grid as drawn now (used when switching to a free canvas). */
  measure: () => D.MeasuredGrid | undefined
  onFreeOn: () => void
  toast: (msg: string) => void
}) {
  const { page, selection: ids, apply } = props
  const free = page.free === true
  const on = free && !props.phone
  const n = ids.length
  const grouped = ids.some((id) => props.d.widgets.find((w) => w.id === id)?.layout.group)
  const run = (op: D.DesignOp, key?: string) => void apply(op, key)

  return (
    <div>
      <div class="af-bar" role="toolbar" aria-label={ts('fs.toolbar')}>
        <button
          type="button"
          class="af-mode"
          aria-pressed={free}
          onClick={() => {
            if (apply(D.setPageFree(page.id, !free, free ? undefined : props.measure()))) {
              props.toast(ts(free ? 'fs.switchOff' : 'fs.switchOn'))
              if (!free) props.onFreeOn()
            }
          }}
        >
          {free ? ts('fs.free') : ts('fs.grid')}
        </button>
        {on && (
          <>
            <span class="af-group" role="group" aria-label={ts('fs.several')}>
              <Btn icon="several" label="fs.several" pressed={props.several} onClick={() => props.setSeveral(!props.several)} />
              <Btn icon="snap" label="fs.snap" pressed={props.snap} onClick={() => props.setSnap(!props.snap)} />
              <Btn icon="rotate" label="fs.rotSnap" pressed={props.rotateSnap} onClick={() => props.setRotateSnap(!props.rotateSnap)} />
            </span>
            <span class="af-group" role="group">
              <Btn icon="alignLeft" label="fs.alignLeft" disabled={!n} onClick={() => run(D.alignWidgets(ids, 'left'))} />
              <Btn icon="alignCenter" label="fs.alignCenter" disabled={!n} onClick={() => run(D.alignWidgets(ids, 'centerX'))} />
              <Btn icon="alignRight" label="fs.alignRight" disabled={!n} onClick={() => run(D.alignWidgets(ids, 'right'))} />
              <Btn icon="alignTop" label="fs.alignTop" disabled={!n} onClick={() => run(D.alignWidgets(ids, 'top'))} />
              <Btn icon="alignMiddle" label="fs.alignMiddle" disabled={!n} onClick={() => run(D.alignWidgets(ids, 'middleY'))} />
              <Btn icon="alignBottom" label="fs.alignBottom" disabled={!n} onClick={() => run(D.alignWidgets(ids, 'bottom'))} />
            </span>
            <span class="af-group" role="group">
              <Btn icon="distH" label="fs.distH" disabled={n < 3} onClick={() => run(D.distributeWidgets(ids, 'horizontal'))} />
              <Btn icon="distV" label="fs.distV" disabled={n < 3} onClick={() => run(D.distributeWidgets(ids, 'vertical'))} />
            </span>
            <span class="af-group" role="group">
              <Btn icon="front" label="fs.front" disabled={!n} onClick={() => run(D.bringToFront(ids))} />
              <Btn icon="forward" label="fs.forward" disabled={!n} onClick={() => run(D.bringForward(ids))} />
              <Btn icon="backward" label="fs.backward" disabled={!n} onClick={() => run(D.sendBackward(ids))} />
              <Btn icon="back" label="fs.back" disabled={!n} onClick={() => run(D.sendToBack(ids))} />
            </span>
            <span class="af-group" role="group">
              <Btn icon="group" label="fs.group" disabled={n < 2} onClick={() => run(D.setGroup(ids, props.newGroup()))} />
              <Btn icon="ungroup" label="fs.ungroup" disabled={!grouped} onClick={() => run(D.setGroup(D.withGroupMates(props.d, ids), null))} />
            </span>
          </>
        )}
      </div>
      {n > 1 && on && <p class="af-note muted small" role="status">{ts('fs.selectedN', { n })}</p>}
      {free && <p class="af-note muted small">{props.phone ? ts('fs.phoneView') : `${ts('fs.hint')} ${ts('fs.phoneNote')}`}</p>}
      {!free && !props.phone && <p class="af-note muted small">{ts('fs.gridMove')}</p>}
      {props.several && on && <p class="af-note muted small" role="status">{ts('fs.severalHint')}</p>}
    </div>
  )
}
