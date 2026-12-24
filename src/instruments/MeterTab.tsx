import { isBread } from '../parts/boards'
import { useEffect } from 'preact/hooks'
import { startRun, stopRun } from '../app/actions'
import { frame, project, run, selected } from '../app/store'
import { partName } from '../editor/words'
import { PARTS } from '../parts'
import { beep } from './beep'
import * as m from './meter'
import { said, typed } from './names'
import { PointField } from './PointField'
import { pick } from './probe'

const RANGES: [m.Range, string, string][] = [['volts', 'Volts', 'How hard electricity is pushed'], ['amps', 'Amps', 'How much electricity flows'], ['ohms', 'Ohms', 'How much a part slows electricity down'], ['beep', 'Beep test', 'Are two points joined? It beeps if they are'], ['logic', 'Logic', 'Is a point HIGH or LOW? It needs only one tip']]

export function Meter() {
  const range = m.range.value, r = m.reading.value, gap = range === 'amps' && m.gap.value, tips = range !== 'amps' || gap, swap = () => { const a = m.red.value, b = m.black.value; m.red.value = b; m.setBlack(a) }
  const list = project.value.parts.filter(p => !isBread(p.type) && PARTS[p.type] && (run.value !== 'running' || !frame.value || p.id in frame.value.amps))
  useEffect(() => { if (m.beeping.value) beep() }, [m.beeping.value])
  // The part that was already chosen on the circuit is the one people mean
  useEffect(() => { const s = selected.value[0]; if (range === 'amps' && !gap && list.some(p => p.id === s)) m.through.value = s }, [selected.value, range, gap])
  const todo = r.is === 'none' ? r.todo : undefined
  return <div class="in-meter">
    <div class="in-set">
      <div class="seg" role="group" aria-label="What to measure">{RANGES.map(([id, name, about]) => <button type="button" key={id} title={about} aria-pressed={range === id} onClick={() => m.choose(id)}>{name}</button>)}</div>
      {range === 'amps' && <div class="in-row"><div class="seg small" role="group" aria-label="Where to measure amps">
        <button type="button" aria-pressed={!gap} title="Easy: no need to change the wiring" onClick={() => m.choose('amps', false)}>Through a part</button>
        <button type="button" aria-pressed={gap} title="Like a real meter: it takes the place of a wire" onClick={() => m.choose('amps', true)}>In place of a wire</button></div></div>}
      {tips ? <>
        <PointField want="red" value={m.red.value} hint={!gap && m.firstPoint.value ? `like ${typed(m.firstPoint.value)}` : undefined} set={x => m.setTip('red', x)} />
        {range === 'logic' ? <small>One tip is enough. Banao compares it with the GND of your circuit.</small> : <><PointField want="black" value={m.black.value} set={x => m.setTip('black', x)} />
        <button type="button" class="link in-swap" onClick={swap}>Swap the tips</button></>}</>
        : <label class="in-part">Part <select value={m.through.value ?? ''} onChange={e => { const id = e.currentTarget.value; m.through.value = id || null; if (id) selected.value = [id] }}><option value="">Choose a part</option>{list.map(p => <option key={p.id} value={p.id}>{partName(project.value, PARTS, p.id)}</option>)}</select></label>}
    </div>
    <div class="in-read">
      <output class={r.is === 'value' ? 'in-big' : 'in-big words'} aria-live={range === 'logic' ? 'polite' : 'off'}>{r.text}</output>
      {r.is === 'value' && range === 'logic' && m.red.value ? <p class="in-where">At <b>{said(m.red.value)}</b></p> : r.is === 'value' && tips && m.red.value && m.black.value && <p class="in-where">{range === 'beep' || range === 'ohms' || range === 'volts' ? 'Between' : 'From'} <b>{said(m.red.value)}</b> {range === 'amps' ? 'to' : 'and'} <b>{said(m.black.value)}</b></p>}
      <p>{r.note}</p>
      {todo === 'run' && <button type="button" class="btn small" onClick={() => void startRun()}>Run the circuit</button>}
      {todo === 'stop' && <button type="button" class="btn small" onClick={stopRun}>Stop the circuit</button>}
      {todo === 'fuse' && <button type="button" class="btn small" onClick={() => { m.fuseBlown.value = false }}>New fuse</button>}
      {todo === 'red' && !gap && m.firstPoint.value && <button type="button" class="btn small main" onClick={() => m.setTip('red', m.firstPoint.value!)}>Try {said(m.firstPoint.value).replace(/^Pin/, 'pin')}</button>}
      {(todo === 'red' || todo === 'black') && <button type="button" class="btn small" onClick={() => pick(todo, x => m.setTip(todo, x))}>Pick a point</button>}
    </div>
  </div>
}
