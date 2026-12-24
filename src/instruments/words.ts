// What the panel of the word generator does to its table and to the circuit that runs
import { startRun } from '../app/actions'
import { edit, nets, project, readOnly, run } from '../app/store'
import { setProp } from '../editor/ops'
import { partOf, ref } from '../model/types'
import { DATA, ROWS, rowsOf, rowsText } from '../parts/wordgen'
import { sim } from '../sim/client'

export const tableOf = (id: string) => rowsOf(partOf(project.value, id)?.props?.rows)
/** Saves the table. A circuit that runs gets the changed rows at once. */
export function setTable(id: string, rows: number[], key = '') {
  if (readOnly.peek() !== null) return edit(p => ({ ...p }))
  const was = tableOf(id), next = rows.slice(0, ROWS.most); if (!next.length || rowsText(was) === rowsText(next)) return
  edit(p => setProp(p, id, 'rows', rowsText(next)), key)
  if (run.peek() !== 'running') return
  if (next.length !== was.length) sim.control(id, 'rows', next.length)
  next.forEach((n, i) => { if (n !== was[i]) sim.control(id, `row${i}`, n) })
}
export function setSpeed(id: string, hz: number) {
  const v = Math.min(ROWS.fast, Math.max(ROWS.slow, +hz.toPrecision(3))); edit(p => setProp(p, id, 'hz', v), `prop.hz.${id}`)
  if (run.peek() === 'running') sim.control(id, 'hz', v)
}
/** The numbers of the data wires that go somewhere */
export const wired = (id: string) => DATA.filter(i => { const n = nets.value; return (n.groups[n.of(ref(id, `D${i}`))]?.length ?? 0) > 1 }).reverse()

export type Fill = 'up' | 'down' | 'all' | 'random' | 'clear'
/** `on`: the wires in use, lowest first. All patterns need 2 rows for one wire, 4 for two, and so on, up to 64. */
export function filled(how: Fill, rows: number, on: number[], chance = Math.random): number[] {
  const wires = (on.length ? on : [0, 1, 2, 3]).slice(0, 6)
  if (how === 'all') return Array.from({ length: 2 ** wires.length }, (_, n) => wires.reduce((sum, w, i) => sum | (n >> i & 1) << w, 0))
  return Array.from({ length: rows }, (_, i) => how === 'up' ? i : how === 'down' ? rows - 1 - i : how === 'random' ? Math.floor(chance() * 256) : 0)
}

export type Order = 'step' | 'play' | 'repeat' | 'stop' | 'home'
/** The buttons also work while the circuit is stopped: they start it. */
export async function order(id: string, what: Order) {
  if (run.peek() !== 'running') { if (what === 'stop' || what === 'home') return; edit(p => setProp(p, id, 'repeat', what === 'repeat' ? 'yes' : what === 'play' ? 'once' : 'no')); await startRun(); if (what === 'step' && run.peek() === 'running') sim.control(id, 'step', true); return }
  sim.control(id, what, true)
}
