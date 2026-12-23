// The side panel while the circuit runs: every knob, button, switch and sensor, beside the circuit and never over it
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { nudge } from '../app/bridge'
import { project, selected } from '../app/store'
import { partName } from '../editor/words'
import { PARTS } from '../parts'
import { Control } from './Inputs'
import { atCard, closed, withControls } from './panel'
import './instruments.css'

/** `want`: the control that the lesson points at, like "ldr1.light" */
export function SensorPanel({ want }: { want?: string | null }) {
  const p = project.value, ids = selected.value, el = useRef<HTMLDivElement>(null)
  const see = (q: string) => { el.current?.querySelector(q)?.scrollIntoView({ block: 'nearest' }); nudge() }
  useLayoutEffect(() => { if (ids.length === 1) see(`[data-card="${CSS.escape(ids[0])}"]`) }, [ids])
  useLayoutEffect(() => { if (want) see(`[data-guide="control:${CSS.escape(want)}"]`) }, [want])
  useEffect(() => () => { atCard.value = null }, [])
  const on = (id: string) => () => { atCard.value = id }, off = () => { atCard.value = null }
  const hide = () => { closed.value = true; requestAnimationFrame(() => document.querySelector<HTMLElement>('.sensors-show')?.focus()) }
  return <section class="sensors" data-guide="sensors" aria-labelledby="sensors-name">
    <header><h2 id="sensors-name">Sensors and controls</h2><button type="button" class="btn small" aria-label="Hide sensors and controls" onClick={hide}>Hide</button></header>
    <div class="sensors-list" ref={el} onScroll={nudge}>{withControls(p).map(x => { const name = partName(p, PARTS, x.id); return <section key={x.id} data-card={x.id} class={ids.includes(x.id) ? 'sel' : ''} aria-label={name} onPointerEnter={on(x.id)} onPointerLeave={off} onFocusIn={on(x.id)} onFocusOut={off}>
      <h3>{name}</h3>{PARTS[x.type].controls.map(c => <Control key={c.id} id={x.id} name={name} c={c} side />)}</section> })}</div>
  </section>
}
