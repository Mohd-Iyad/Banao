// The list of what is wrong, and how to point at it. Symptom first; the cause only when asked for.
import { computed } from '@preact/signals'
import { lineText } from '../app/lineText'
import { faults, problems, selected, view } from '../app/store'
import { pointed } from '../lessons/state'
import type { Point } from '../lessons/types'

export interface Problem { key: string; kind: 'wiring' | 'code'; bad: boolean; title: string; why: string; point: Point | null; select?: string }
export const wiring = computed<Problem[]>(() => faults.value.map(f => {
  const { ref, part, wire } = f.at
  return { key: f.id, kind: 'wiring', bad: f.level === 'part', title: f.symptom, why: f.explain, select: part ?? wire, point: ref ? { at: { ref }, say: 'Here' } : part ? { at: { part }, say: 'This part' } : wire ? { at: { wire }, say: 'This wire' } : null }
}))
export const inCode = computed<Problem[]>(() => problems.value.map((p, i) => { const line = lineText(p.line); return { key: `c${i}`, kind: 'code', bad: !p.soft, title: p.title, why: p.help, point: line ? { at: { line }, say: 'Look at this line' } : null } }))
export const summary = computed(() => {
  const n = (k: number, one: string) => k ? `${k} ${one}${k > 1 ? 's' : ''}` : '', soft = inCode.value.filter(p => !p.bad).length
  return [n(inCode.value.length - soft, 'code problem'), n(soft, 'code warning'), n(wiring.value.length, 'wiring problem')].filter(Boolean).join(', ') || 'No problems'
})
export function showMe(p: Problem) { if (p.kind === 'wiring') { view.value = '2d'; if (p.select) selected.value = [p.select] } pointed.value = p.point }
