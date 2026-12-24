// The switch of the Digital lab, and the window that asks before digital parts are deleted
import { useState } from 'preact/hooks'
import { stopRun } from '../app/actions'
import { readOnly, run } from '../app/store'
import { PARTS } from '../parts'
import { saveCopy } from '../save/actions'
import { Dialog } from '../save/Dialog'
import { clearLab, labAsks, labOn, labParts, labWanted } from './lab'
import { cancel, tell } from './state'

const off = () => { cancel(); clearLab(); tell('The Digital lab is off') }
function flip() {
  if (!labOn.peek()) { labWanted.value = true; tell('The Digital lab is on'); return }
  cancel()
  if (!labParts.peek().parts.length) return off()
  if (run.peek() !== 'stopped') stopRun()
  labAsks.value = true
}
export function LabSwitch() {
  const on = labOn.value, shut = on && readOnly.value !== null && labParts.value.parts.length > 0
  return <>
    <button type="button" class="ed-lab" role="switch" aria-checked={on} aria-disabled={shut} title={shut ? 'This project can be looked at but not changed' : undefined} onClick={() => { if (!shut) flip() }}>
      <span><b>Digital lab</b><small>{on ? 'On. The digital parts are below.' : 'Adds flip-flops, counters and more'}</small></span><i aria-hidden="true" /></button>
    {labAsks.value && <Ask />}
  </>
}
const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`
function Ask() {
  const { parts, wires } = labParts.value, [note, setNote] = useState(''), close = () => { labAsks.value = false }
  const names = new Map<string, number>(); for (const x of parts) names.set(PARTS[x.type].name, (names.get(PARTS[x.type].name) ?? 0) + 1)
  const save = () => { try { setNote(`Saved as ${saveCopy()} in your downloads.`) } catch (e) { console.error(e); setNote('The copy could not be saved, so nothing was deleted.') } }
  return <Dialog title="Turn off the Digital lab?" close={close} wide><div class="ed-off">
    <p class="save-lead">{wires ? `These digital parts and ${wires === 1 ? 'the wire' : `the ${wires} wires`} on them` : 'These digital parts'} will be deleted from this circuit:</p>
    <ul class="ed-gone">{[...names].map(([n, c]) => <li key={n}><b>{n}</b>{c > 1 && ` (${c})`}</li>)}</ul>
    <p><b>This cannot be undone.</b> Everything else stays on the table.</p>
    <p role="status" class="ed-kept">{note}</p>
    <div class="save-row"><button type="button" class="save-btn main" autofocus onClick={close}>Keep my digital parts</button><button type="button" class="save-btn" onClick={save}>Save a copy first</button><button type="button" class="save-btn danger" onClick={off}>Delete {many(parts.length, 'part')} and turn off</button></div>
  </div></Dialog>
}
