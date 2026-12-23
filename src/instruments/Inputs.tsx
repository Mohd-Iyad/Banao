import { useState } from 'preact/hooks'
import { project, selected, view } from '../app/store'
import { controlValue, setControl } from '../editor/state'
import { partName } from '../editor/words'
import type { ControlDef } from '../parts/def'
import { PARTS } from '../parts'

export const inWords = (c: Extract<ControlDef, { kind: 'slider' }>, v: number) => v <= c.min ? c.low : v >= c.max ? c.high : c.unit ? `${+v.toPrecision(3)} ${c.unit}` : `${Math.round((v - c.min) / (c.max - c.min) * 100)}%`

/** One slider, switch or button. `side`: in the side panel, where a lesson can point at it. */
export function Control({ id, name, c, side }: { id: string; name: string; c: ControlDef; side?: boolean }) {
  const v = controlValue(id, c), key = `${side ? 'side' : 'in'}-${id}-${c.id}`, guide = side ? `control:${id}.${c.id}` : undefined, [stay, setStay] = useState(false), set = (x: number | boolean) => setControl(id, c, x)
  if (c.kind === 'slider') return <div class="in-control" data-guide={guide}><label for={key}>{c.name}</label><output for={key}>{inWords(c, v as number)}</output>
    <input id={key} type="range" min={c.min} max={c.max} step={c.step} value={v as number} aria-valuetext={inWords(c, v as number)} onInput={e => set(+e.currentTarget.value)} /><small><span>{c.low}</span><span>{c.high}</span></small></div>
  if (c.kind === 'switch') return <div class="in-control in-switch" data-guide={guide}><button type="button" role="switch" aria-checked={!!v} aria-label={`${name}, ${c.name}`} onClick={() => set(!v)}><em /></button><span>{c.name}: <b>{v ? c.on : c.off}</b></span></div>
  const up = () => { if (!stay) set(false) }
  return <div class="in-control in-press" data-guide={guide}><button type="button" class={`btn${v ? ' in-on' : ''}`} aria-pressed={!!v} aria-label={`${name}: hold to press`} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); set(true) }} onPointerUp={up} onPointerCancel={up}
    onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); set(true) } }} onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') up() }} onBlur={up}>{v ? 'Pressed' : 'Hold to press'}</button>
    <label><input type="checkbox" checked={stay} onChange={e => { setStay(e.currentTarget.checked); set(e.currentTarget.checked) }} /> Keep pressed</label></div>
}

/** Every knob, button and switch of the circuit in one place. The same values as on the parts themselves. */
export function Inputs() {
  const p = project.value, parts = p.parts.filter(x => PARTS[x.type]?.controls.length && x.type !== 'supply')
  if (!parts.length) return <p class="in-empty">This circuit has no knobs, buttons or sensors. Add one and it shows up here.</p>
  return <div class="in-cards">{parts.map(x => { const name = partName(p, PARTS, x.id); return <section key={x.id} class={selected.value.includes(x.id) ? 'sel' : ''}>
    <h3><button type="button" class="link" title="Show this part on the circuit" onClick={() => { view.value = '2d'; selected.value = [x.id] }}>{name}</button></h3>
    {PARTS[x.type].controls.map(c => <Control key={c.id} id={x.id} name={name} c={c} />)}</section> })}</div>
}
