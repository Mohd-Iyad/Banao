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
/** The circuit of a lesson with every build task done */
export const finishedCircuit = (l: Lesson): Project => l.steps.reduce((p, s) => s.kind === 'build' ? s.tasks.reduce((q, t) => withTask(l, q, t), p) : p, l.start)
