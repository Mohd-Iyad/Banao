// The Digital lab: a switch that adds digital parts to the list. It is on while somebody wants it, or while the circuit has one of its parts, so the two can never disagree.
import { computed, signal } from '@preact/signals'
import { type Project, splitRef } from '../model/types'
import { edit, forgetPast, mode, project, selected } from '../app/store'
import { PARTS } from '../parts'
import { isDigital } from '../parts/def'
import { remove } from './ops'

const def = (type: string) => Object.hasOwn(PARTS, type) ? PARTS[type] : undefined
/** The person's own choice. A new tab starts with it off. */
export const labWanted = signal(false)
/** The digital parts of a circuit, and how many wires go to them */
export function digitalOf(p: Project) {
  const parts = p.parts.filter(x => isDigital(def(x.type))), ids = new Set(parts.map(x => x.id))
  return { parts, wires: p.wires.filter(w => ids.has(splitRef(w.from)[0]) || ids.has(splitRef(w.to)[0])).length }
}
export const labParts = computed(() => digitalOf(project.value))
export const labOn = computed(() => mode.value === 'advanced' && (labWanted.value || labParts.value.parts.length > 0))
/** The window that asks before digital parts are deleted */
export const labAsks = signal(false)
/** Takes the digital parts away for good, and turns the lab off. Undo cannot bring them back. */
export function clearLab() {
  const ids = labParts.peek().parts.map(x => x.id)
  if (ids.length) { selected.value = []; edit(p => remove(p, PARTS, ids)); forgetPast() }
  labAsks.value = false; labWanted.value = false
}
