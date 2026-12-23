// What can be done with the selection. The bar, the right-click menu and the keyboard all use this list.
import { edit, project, selected } from '../app/store'
import { say } from '../app/bridge'
import type { ComponentChildren } from 'preact'
import { type Part, splitRef } from '../model/types'
import { PARTS } from '../parts'
import type { PropDef } from '../parts/def'
import { COLORS } from './colors'
import { duplicate, rotate } from './ops'
import { defOf } from './shape'
import { deleteSelected, mayEdit, popover, readOnly, tell } from './state'
import { list, partName, showValue } from './words'

const icon = (d: string) => <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
const ICON = {
  rotate: icon('M15.5 6.5A6.5 6.5 0 1 0 16.5 11M16 2.8v4h-4'), copy: icon('M7 7h9.5v9.5H7zM4 13H3.5V3.5H13V4'),
  delete: icon('M3.5 5.5h13M8 5.5V3.5h4v2M5.5 5.5l.7 11h7.6l.7-11M8.5 8.5v5M11.5 8.5v5'), help: icon('M7.2 7.4a2.9 2.9 0 1 1 4 2.7c-.8.4-1.2.9-1.2 1.9M10 15.2v.1'), value: icon('M4 6h12M4 14h12M8 4v4M12.5 12v4'),
}
export interface Action { id: string; label: string; short: string; keys: string; icon: ComponentChildren; do(at: Element | { x: number; y: number }): void }

export const chosenParts = () => { const ids = selected.value; return project.value.parts.filter(x => ids.includes(x.id)) }
export const chosenWires = () => { const ids = selected.value; return project.value.wires.filter(x => ids.includes(x.id)) }
/** What can be set on the selection: only when all of it is the same kind of part */
export const chosenProps = (parts: Part[]): PropDef[] => parts.length && parts.every(x => x.type === parts[0].type) ? defOf(PARTS, parts[0])?.props ?? [] : []
export const propText = (d: PropDef, part: Part) => { const v = part.props?.[d.id] ?? d.default; return d.kind === 'number' ? showValue(Number(v), d.unit) : d.choices.find(c => c.value === v)?.name ?? String(v) }

const swatch = (d: PropDef, part: Part) => { const v = String(part.props?.[d.id] ?? d.default); return d.kind === 'choice' && COLORS.some(c => c.id === v) ? <i class="ed-swatch" style={{ background: `var(--w-${v})` }} /> : null }
export function rotateChosen(at: Element | { x: number; y: number }) {
  if (!mayEdit(at)) return
  const ids = selected.peek(); let p = project.peek(), why = '', turned = 0
  // What is plugged into a selected breadboard turns with it
  const parts = p.parts.filter(x => ids.includes(x.id) && !Object.values(x.leads ?? {}).some(h => ids.includes(splitRef(h)[0])))
  for (const x of parts) { const r = rotate(p, PARTS, x.id); if (r.ok) { p = r.project; turned++ } else why = r.why }
  if (turned) { edit(() => p); tell(turned === 1 ? `${partName(p, PARTS, parts[0].id)} turned` : `${turned} parts turned`) } else if (why) say(why, at)
}
export function duplicateChosen(at: Element | { x: number; y: number }) {
  if (!mayEdit(at)) return
  const ids = project.peek().parts.filter(x => selected.peek().includes(x.id)).map(x => x.id); if (!ids.length) return
  const r = duplicate(project.peek(), PARTS, ids); if (!r.ok) return say(r.why, at)
  edit(() => r.project); selected.value = r.ids; tell(`${list(r.ids.map(id => partName(r.project, PARTS, id)))} added`)
}
export function actions(): Action[] {
  const parts = chosenParts(), props = chosenProps(parts), wires = chosenWires(), can = !readOnly.value, out: Action[] = []
  if (parts.length && can) out.push({ id: 'rotate', label: 'Rotate', short: 'Rotate', keys: 'R', icon: ICON.rotate, do: rotateChosen })
  if (props.length && can) out.push({ id: 'value', label: props[0].name, short: propText(props[0], parts[0]), keys: '', icon: swatch(props[0], parts[0]) ?? ICON.value, do: at => { if (mayEdit(at)) popover.value = popover.peek() === 'value' ? null : 'value' } })
  if (wires.length && !parts.length && can) out.push({ id: 'color', label: 'Wire colour', short: 'Colour', keys: '', icon: <i class="ed-swatch" style={{ background: `var(--w-${wires[0].color})` }} />, do: at => { if (mayEdit(at)) popover.value = popover.peek() === 'color' ? null : 'color' } })
  if (parts.length && can) out.push({ id: 'copy', label: 'Duplicate', short: 'Duplicate', keys: 'Ctrl+D', icon: ICON.copy, do: duplicateChosen })
  if (can && parts.length + wires.length) out.push({ id: 'delete', label: 'Delete', short: 'Delete', keys: 'Delete', icon: ICON.delete, do: at => { if (mayEdit(at)) deleteSelected() } })
  if (parts.length === 1 && defOf(PARTS, parts[0])) out.push({ id: 'help', label: 'What is this?', short: 'What is this?', keys: '', icon: ICON.help, do: () => { popover.value = popover.peek() === 'help' ? null : 'help' } })
  return out
}
