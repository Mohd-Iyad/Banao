import { useState } from 'preact/hooks'
import { startRun } from '../app/actions'
import { project, run, selected, view } from '../app/store'
import { controlValue, setControl } from '../editor/state'
import { partName, readValue } from '../editor/words'
import { type ControlDef, range, ranged } from '../parts/def'
import { PARTS } from '../parts'
import { show } from './format'
import { slow } from './steady'

export type Slider = Extract<ControlDef, { kind: 'slider' }>
const [VOLTS, LIMIT, ON] = ['volts', 'limit', 'on'].map(id => PARTS.supply.controls.find(c => c.id === id)!) as [Slider, Slider, Extract<ControlDef, { kind: 'switch' }>]

export function Number_({ id, c, name, tip }: { id: string; c: Slider; name: string; tip: string }) {
  const v = controlValue(id, c) as number, [text, setText] = useState<string | null>(null), key = `sup-${id}-${c.id}`
  const use = () => { const n = text === null ? null : readValue(text, c.unit); if (n !== null) setControl(id, c, n); setText(null) }
  return <div class="in-num" title={tip}><label for={key}>{name}</label>
    <span class="in-field"><input id={key} inputMode="decimal" value={text ?? String(+v.toFixed(2))} onFocus={e => { setText(e.currentTarget.value); e.currentTarget.select() }} onInput={e => setText(e.currentTarget.value)} onBlur={use} onKeyDown={e => { if (e.key === 'Enter') { use(); e.currentTarget.blur() } if (e.key === 'Escape') setText(null) }} /><b>{c.unit}</b></span>
    <input type="range" aria-label={name} {...range(c, v)} aria-valuetext={`${v} ${c.unit}`} onInput={e => setControl(id, c, ranged(c, +e.currentTarget.value))} /><small>{tip}</small></div>
}

function One({ id }: { id: string }) {
  const on = !!controlValue(id, ON), s = slow.value?.parts[id], live = run.value === 'running' && s, limiting = !!s?.limiting
  const [light, says] = !on ? ['Output is off', 'Nothing comes out until you switch it on.'] : !live ? ['Ready', 'Click Run to start the circuit.'] : s.broken ? ['Damaged', 'This supply burned out.']
    : limiting ? ['Holding the current', 'The circuit wants more amps than your limit, so the supply lowers the voltage.'] : ['Holding the voltage', 'The circuit gets the voltage you set and takes only the amps it needs.']
  return <section class="in-supply" aria-label={partName(project.value, PARTS, id)}>
    <div class="in-side"><h3><button type="button" class="link" title="Show this part on the circuit" onClick={() => { view.value = '2d'; selected.value = [id] }}>{partName(project.value, PARTS, id)}</button></h3>
      <div class="in-switch"><button type="button" role="switch" aria-checked={on} aria-label="Output" onClick={() => setControl(id, ON, !on)}><em /></button><span>Output: <b>{on ? 'On' : 'Off'}</b></span></div>
      {on && run.value === 'stopped' && <button type="button" class="btn small" onClick={() => void startRun()}>Run the circuit</button>}</div>
    <Number_ id={id} c={VOLTS} name="Voltage" tip="How hard it pushes" /><Number_ id={id} c={LIMIT} name="Amp limit" tip="It never gives more than this" />
    <div class="in-live"><p class="in-two"><span><output class="in-big">{live && on ? show(Number(s.volts), 'V') : '-'}</output><small>Volts now</small></span><span><output class="in-big">{live && on ? show(Number(s.amps), 'A') : '-'}</output><small>Amps now</small></span></p>
      <p class={`in-light${live && on ? limiting ? ' limit' : ' fine' : ''}`}><i aria-hidden="true" /><b>{light}</b></p><p>{says}</p></div>
  </section>
}
export function Supply() {
  const all = project.value.parts.filter(p => p.type === 'supply')
  return all.length ? <div class="in-supplies">{all.map(p => <One key={p.id} id={p.id} />)}</div> : <div class="in-empty"><p>There is no power supply in this circuit. Find <b>Power supply</b> in the parts list and put it on the table.</p></div>
}
