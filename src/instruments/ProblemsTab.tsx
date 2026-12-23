import { useState } from 'preact/hooks'
import { searching } from '../app/store'
import { inCode, type Problem, showMe, wiring } from './problems'

function Row({ p, secret }: { p: Problem; secret: boolean }) {
  const [open, setOpen] = useState(false), hidden = secret && p.kind === 'wiring'
  return <li class={p.bad ? 'bad' : ''}><b>{p.title}</b>
    <span class="in-acts">{p.why && !hidden && <button type="button" class="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>Why?</button>}{p.point && <button type="button" class="btn small" onClick={() => showMe(p)}>Show me</button>}</span>
    {open && !hidden && <p>{p.why}</p>}</li>
}
export function Problems({ hideCauses }: { hideCauses: boolean }) {
  const groups: [string, Problem[]][] = [['Wiring', wiring.value], ['Code', inCode.value]]
  if (!wiring.value.length && !inCode.value.length) return <p class="in-empty">{searching.value ? 'Warnings are hidden while you look for the fault, because they could give the answer away. Need help? Click Give me a hint, above the circuit.' : hideCauses ? 'Nothing to show yet. If something does not work as it should, a hint can help.' : 'No problems. Wiring mistakes show up here when the circuit runs, and code mistakes when you click Run.'}</p>
  return <div class="in-problems">{groups.map(([name, list]) => list.length > 0 && <section key={name}><h3>{name}</h3><ul>{list.map(p => <Row key={p.key} p={p} secret={hideCauses} />)}</ul></section>)}
    {hideCauses && wiring.value.length > 0 && <p class="in-note">You are the detective here. Find out why, or ask for a hint{searching.value ? ' above the circuit' : ' in the lesson'}.</p>}</div>
}
