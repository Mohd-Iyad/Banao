// Does a build task for the student: adds the part, or the wire
import { addWire } from '../editor/ops'
import type { Project } from '../model/types'
import { PARTS } from '../parts'
import type { Lesson, Step } from './types'

type Task = Extract<Step, { kind: 'build' }>['tasks'][number]
export function withTask(l: Lesson, p: Project, t: Task): Project {
  let q = p
  if (t.part) {
    const { type, id, props, leads } = t.part, old = q.parts.find(x => x.id === id), part = { id, type, leads, props: { ...old?.props, ...props } }
    q = { ...q, parts: old ? q.parts.map(x => x === old ? part : x) : [...q.parts, part] }
  }
  if (t.wire) { // a wrong wire in the same place makes room
    const [a, b] = t.wire, keep = new Set(l.start.wires.map(w => w.id)), free = (r: string) => r !== a && r !== b
    const r = addWire({ ...q, wires: q.wires.filter(w => keep.has(w.id) || free(w.from) && free(w.to)) }, PARTS, a, b); if (r.ok) q = r.project
  }
  return q
}
const joins = (w: { from: string; to: string }, [a, b]: readonly [string, string]) => w.from === a && w.to === b || w.from === b && w.to === a
/** A wire that ends in the wrong place: it uses one end of the wire that is asked for now, and nobody asked for it */
export function wrongWire(l: Lesson, p: Project, st: Step, now: number): Project['wires'][number] | null {
  const t = st.kind === 'build' ? st.tasks[now]?.wire : undefined; if (!t || st.kind !== 'build') return null
  return p.wires.find(w => t.some(r => w.from === r || w.to === r) && !l.start.wires.some(x => joins(w, [x.from, x.to])) && !l.steps.some(s => s.kind === 'build' && s.tasks.some(x => x.wire && joins(w, x.wire)))) ?? null
}
/** The circuit as the lesson built it up to this step, with the code of the student. Null while nothing is missing. */
export function putBack(l: Lesson, p: Project, step: number, passed: readonly boolean[], done: readonly boolean[], ready: (t: Task) => boolean): Project | null {
  // In these the student looks for a fault, or builds something new
  if (l.steps[step].kind === 'fix' || l.steps[step].kind === 'challenge' || l.steps[step].kind === 'task' || l.steps.some(s => s.kind === 'fix' && s.unseen)) return null
  const tasks = l.steps.flatMap((s, i) => s.kind === 'build' ? s.tasks.filter((_, j) => i < step && passed[i] || i === step && done[j]) : [])
  const whole = l.start.parts.every(x => p.parts.some(y => y.id === x.id)) && l.start.wires.every(x => p.wires.some(w => joins(w, [x.from, x.to])))
    && tasks.every(ready)
  return whole ? null : { ...tasks.reduce((q, t) => withTask(l, q, t), { ...p, parts: l.start.parts, wires: l.start.wires }), code: p.code }
}
/** The circuit of a lesson with every build task done */
export const finishedCircuit = (l: Lesson): Project => l.steps.reduce((p, s) => s.kind === 'build' ? s.tasks.reduce((q, t) => withTask(l, q, t), p) : p, l.start)
