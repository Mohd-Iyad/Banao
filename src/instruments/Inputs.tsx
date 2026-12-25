import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { project, selected, view } from '../app/store'
import { controlValue, setControl } from '../editor/state'
import { partName } from '../editor/words'
import { type ControlDef, type PartDef, range, ranged } from '../parts/def'
import { PARTS } from '../parts'
import { operated, withControls } from './panel'

export const inWords = (c: Extract<ControlDef, { kind: 'slider' }>, v: number) => c.names ? c.names[v] : v <= c.min ? c.low : v >= c.max ? c.high : c.unit ? `${c.log ? +v.toPrecision(3) : +v.toFixed(3)} ${c.unit}` : `${Math.round((v - c.min) / (c.max - c.min) * 100)}%`

function Hold({ on, set, label, style, guide, children }: { on: boolean; set: (on: boolean) => void; label: string; style?: Record<string, number>; guide?: string; children?: ComponentChildren }) {
  const up = () => set(false)
  return <button type="button" class={`btn${on ? ' in-on' : ''}`} style={style} data-guide={guide} aria-pressed={on} aria-label={label} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); set(true) }} onPointerUp={up} onPointerCancel={up}
    onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); set(true) } }} onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') up() }} onBlur={up}>{children}</button>
}

function Control({ id, name, c, side }: { id: string; name: string; c: ControlDef; side?: boolean }) {
  const v = controlValue(id, c), key = `${side ? 'side' : 'in'}-${id}-${c.id}`, guide = side ? `control:${id}.${c.id}` : undefined, [stay, setStay] = useState(false), set = (x: number | boolean) => setControl(id, c, x)
  if (c.kind === 'slider') return <div class="in-control" data-guide={guide}><label for={key}>{c.name}</label><output for={key}>{inWords(c, v as number)}</output>
    <input id={key} type="range" {...range(c, v as number)} aria-valuetext={inWords(c, v as number)} onInput={e => set(ranged(c, +e.currentTarget.value))} /><small><span>{c.low}</span><span>{c.high}</span></small></div>
  if (c.kind === 'switch') return <div class="in-control in-switch" data-guide={guide}><button type="button" role="switch" aria-checked={!!v} aria-label={`${name}, ${c.name}`} onClick={() => set(!v)}><em /></button><span>{c.name}: <b>{v ? c.on : c.off}</b></span></div>
  return <div class="in-control in-press" data-guide={guide}><Hold on={!!v} set={x => { if (x || !stay) set(x) }} label={`${name}: ${c.say?.toLowerCase() ?? 'hold to press'}`}>{c.say ?? (v ? 'Pressed' : 'Hold to press')}</Hold>
    <label><input type="checkbox" checked={stay} onChange={e => { setStay(e.currentTarget.checked); set(e.currentTarget.checked) }} /> Keep pressed</label></div>
}

/** Many buttons, side by side as they are on the part */
function Keys({ id, name, def, side }: { id: string; name: string; def: PartDef; side?: boolean }) {
  const keys = def.controls.filter(c => c.kind === 'press').map(c => ({ c, at: def.grab!.find(g => g.control === c.id)!.at })), lines = (i: 0 | 1) => [...new Set(keys.map(k => k.at[i]))].sort((a, b) => a - b), xs = lines(0), ys = lines(1)
  return <>{def.type === 'esp32' && <p class="in-note">Hold a button to put a finger on that pin.</p>}<div class={`in-keys${keys.length > 3 ? '' : ' in-few'}`} role="group" aria-label={`Buttons of ${name}`}>{keys.map(({ c, at }) => <Hold key={c.id} on={!!controlValue(id, c)} set={v => setControl(id, c, v)} label={`${name}, ${c.name}: hold to press`} guide={side ? `control:${id}.${c.id}` : undefined} style={{ gridColumn: xs.indexOf(at[0]) + 1, gridRow: ys.indexOf(at[1]) + 1 }}>{c.short}</Hold>)}</div></>
}

/** All sliders, switches and buttons of one part. `side`: in the side panel, where a lesson can point at them. */
export function Controls({ id, name, def, side }: { id: string; name: string; def: PartDef; side?: boolean }) {
  return def.controls.length > 3 && def.controls.some(c => c.kind === 'press') || def.controls.length > 1 && def.controls.every(c => c.kind === 'press' && c.short) ? <Keys {...{ id, name, def, side }} /> : <>{def.controls.map(c => <Control key={c.id} {...{ id, name, c, side }} />)}</>
}

/** Every knob, button and switch of the circuit in one place. The same values as on the parts themselves. */
export function Inputs() {
  const p = project.value, parts = withControls(p).filter(x => x.type !== 'supply' && x.type !== 'siggen')
  if (!parts.length) return <p class="in-empty">This circuit has no knobs, buttons or sensors. Add one and it shows up here.</p>
  return <div class="in-cards">{parts.map(x => { const name = partName(p, PARTS, x.id); return <section key={x.id} class={selected.value.includes(x.id) ? 'sel' : ''}>
    <h3><button type="button" class="link" title="Show this part on the circuit" onClick={() => { view.value = '2d'; selected.value = [x.id] }}>{name}</button></h3>
    <Controls id={x.id} name={name} def={operated(p, x)!} /></section> })}</div>
}
