import { useSignalEffect } from '@preact/signals'
import { useRef, useState } from 'preact/hooks'
import { frame, project, run, selected, view } from '../app/store'
import { mayEdit, pickUp, size, toWorld } from '../editor/state'
import { partName } from '../editor/words'
import { PARTS } from '../parts'
import { range, ranged } from '../parts/def'
import { DATA, ROWS } from '../parts/wordgen'
import type { Slider } from './Supply'
import { calm } from '../parts/live'
import { type Fill, filled, order, setSpeed, setTable, tableOf, wired } from './words'
import './wordgen.css'

const HZ: Slider = { id: 'hz', name: 'Speed', kind: 'slider', default: 2, min: ROWS.slow, max: ROWS.fast, step: .1, unit: '', low: '', high: '', log: true }
const FILLS: [Fill, string, string][] = [['up', 'Count up', '0, 1, 2, 3 and so on'], ['down', 'Count down', 'From the highest number to 0'], ['all', 'All patterns', 'Every way to put 0 and 1 on the wires you use, up to 64 rows'], ['random', 'Random', 'Any numbers'], ['clear', 'All 0', 'Makes every row 0']]

function Table({ id }: { id: string }) {
  const rows = tableOf(id), box = useRef<HTMLDivElement>(null), body = useRef<HTMLTableSectionElement>(null), [at, setAt] = useState<[number, number]>([0, 0])
  const row = Math.min(at[0], rows.length - 1), bit = at[1]
  /** Only the class of two rows changes, so a fast generator costs almost nothing */
  useSignalEffect(() => {
    const s = run.value !== 'stopped' ? frame.value?.parts[id] : undefined, n = Number(s?.step ?? 0), b = body.current; project.value; if (!b) return
    const old = b.querySelector('.now'), now = n > 0 ? b.children[n - 1] as HTMLElement | undefined : undefined; if (old === now) return
    old?.classList.remove('now'); old?.removeAttribute('aria-current'); if (!now) return
    now.classList.add('now'); now.setAttribute('aria-current', 'step')
    const v = box.current!, top = now.offsetTop - 30, hz = Number(project.peek().parts.find(p => p.id === id)?.props?.hz ?? 2)
    if (hz <= 10 && !v.contains(document.activeElement) && (top < v.scrollTop || now.offsetTop + now.offsetHeight > v.scrollTop + v.clientHeight)) v.scrollTo({ top, behavior: calm() ? 'auto' : 'smooth' })
  })
  const flip = (r: number, i: number) => { setAt([r, i]); setTable(id, rows.map((n, k) => k === r ? n ^ 1 << DATA[i] : n)) }
  const keys = (e: KeyboardEvent) => {
    const by = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Home: [0, -8], End: [0, 8], PageUp: [-8, 0], PageDown: [8, 0] } as Record<string, [number, number]>)[e.key], put = e.key === '0' || e.key === '1' ? +e.key : null
    if (!by && put === null) return
    e.preventDefault(); if (put !== null && (rows[row] >> DATA[bit] & 1) !== put) flip(row, bit)
    const [dr, db] = by ?? [0, 1], r = Math.max(0, Math.min(rows.length - 1, row + dr)), b = Math.max(0, Math.min(7, bit + db)); setAt([r, b])
    ;(body.current?.children[r].children[b + 1].firstElementChild as HTMLElement | null)?.focus()
  }
  return <div class="wg-table" ref={box}><table role="grid" aria-label="Rows of the word generator" aria-rowcount={rows.length + 1}>
    <thead><tr><th scope="col">Step</th>{DATA.map(i => <th scope="col" key={i} title={`Worth ${2 ** i}`}>D{i}</th>)}<th scope="col">Number</th></tr></thead>
    <tbody ref={body} onKeyDown={keys}>{rows.map((n, r) => <tr key={r}><th scope="row">{r + 1}</th>{DATA.map((d, i) => { const v = n >> d & 1; return <td key={d} role="gridcell"><button type="button" class={v ? 'one' : ''} tabIndex={r === row && i === bit ? 0 : -1} aria-label={`Step ${r + 1}, D${d}: ${v}`} onClick={() => flip(r, i)}>{v}</button></td> })}<td role="gridcell">{n}</td></tr>)}</tbody>
  </table></div>
}

function Speed({ id }: { id: string }) {
  const hz = Number(project.value.parts.find(p => p.id === id)?.props?.hz ?? HZ.default), [text, setText] = useState<string | null>(null)
  const use = () => { const n = text === null || !text.trim() ? NaN : Number(text.replace(',', '.')); if (Number.isFinite(n)) setSpeed(id, n); setText(null) }
  return <div class="wg-row"><label for={`wg-hz-${id}`}>Speed</label>
    <input class="wg-hz" id={`wg-hz-${id}`} inputMode="decimal" value={text ?? String(hz)} onFocus={e => { setText(e.currentTarget.value); e.currentTarget.select() }} onInput={e => setText(e.currentTarget.value)} onBlur={use} onKeyDown={e => { if (e.key === 'Enter') { use(); e.currentTarget.blur() } if (e.key === 'Escape') setText(null) }} />
    <span>{hz === 1 ? 'step' : 'steps'} a second</span><input type="range" aria-label="Speed" aria-valuetext={`${hz} steps a second`} {...range(HZ, hz)} onInput={e => setSpeed(id, ranged(HZ, +e.currentTarget.value))} /></div>
}

function One({ id, all }: { id: string; all: string[] }) {
  const rows = tableOf(id), s = run.value === 'running' ? frame.value?.parts[id] : undefined, going = Number(s?.going ?? 0), dead = !!s && (!s.on || !!s.broken), name = partName(project.value, PARTS, id)
  const says = s?.broken ? 'It burned out. Click it on the circuit, then Replace part.' : dead ? 'It has no power. Connect VCC to 5V and GND to GND.' : going === 2 ? 'It plays all rows again and again.' : s && !Number(s.step) ? 'Ready. Click Step for the first row.' : 'Click a 0 or a 1 to change it. Each step puts one row on the wires D0 to D7. In the middle of the step CLK goes HIGH.'
  return <section class="wg" aria-label={name}>
    <Table id={id} />
    <div class="wg-do">
      {all.length > 1 && <div class="wg-row"><label for="wg-which">Which one</label><select id="wg-which" value={id} onChange={e => { selected.value = [e.currentTarget.value]; view.value = '2d' }}>{all.map(x => <option key={x} value={x}>{partName(project.value, PARTS, x)}</option>)}</select></div>}
      <div class="wg-row"><button type="button" class="btn main" disabled={dead} onClick={() => void order(id, 'step')}>Step</button><button type="button" class="btn" disabled={dead} onClick={() => void order(id, 'play')}>Play once</button>
        <button type="button" class="btn" disabled={dead} onClick={() => void order(id, going === 2 ? 'stop' : 'repeat')}>{going === 2 ? 'Stop' : 'Repeat'}</button><button type="button" class="btn" disabled={!s || dead || !Number(s.step)} onClick={() => void order(id, 'home')}>Back to the start</button></div>
      <Speed id={id} />
      <div class="wg-row"><span>Rows</span><button type="button" class="btn small" disabled={rows.length >= ROWS.most} onClick={() => setTable(id, [...rows, 0])}>Add a row</button><button type="button" class="btn small" disabled={rows.length < 2} onClick={() => setTable(id, rows.slice(0, -1))}>Remove the last row</button><small>{rows.length} of {ROWS.most}</small></div>
      <div class="wg-row" role="group" aria-label="Fill the table"><span>Fill with</span>{FILLS.map(([how, label, about]) => <button type="button" key={how} class="btn small" title={about} onClick={() => setTable(id, filled(how, rows.length, wired(id)))}>{label}</button>)}</div>
    </div>
    <p class="wg-says">{says}</p>
  </section>
}
/** The one that was chosen last, on the circuit or in the list */
let last = ''
export function WordGen() {
  const all = project.value.parts.filter(p => p.type === 'wordgen').map(p => p.id), picked = selected.value.find(id => all.includes(id)); if (picked) last = picked
  const add = (e: MouseEvent) => { if (!mayEdit(e.currentTarget as Element)) return; view.value = '2d'; const { w, h } = size.peek(); if (pickUp('wordgen', toWorld(w / 2, h / 2), { keys: true })) document.querySelector<HTMLElement>('.ed')?.focus({ preventScroll: true }) }
  if (!all.length) return <div class="in-empty"><p>A word generator puts rows of 0 and 1 on eight wires, so you can test your chips step by step.</p><button type="button" class="btn small" onClick={add}>Add a word generator</button></div>
  const id = all.includes(last) ? last : all[0]; return <One key={id} id={id} all={all} />
}
