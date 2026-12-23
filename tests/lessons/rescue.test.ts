// Ways out for a student whose wire is wrong or missing
import { describe, expect, test } from 'vitest'
import { finishedCircuit, putBack, withTask, wrongWire } from '../../src/lessons/build'
import { LESSONS } from '../../src/lessons/data'

const first = LESSONS.find(l => l.steps.some(s => s.kind === 'build' && s.tasks[0].wire))!, at = first.steps.findIndex(s => s.kind === 'build'), st = first.steps[at]
if (st.kind !== 'build') throw Error('no build step')
const [a, b] = st.tasks[0].wire!, wire = (id: string, from: string, to: string) => ({ id, from, to, color: 'red' as const, bends: [] })
test('a wire to the wrong hole is found, a right one is not', () => {
  const p = first.start; expect(wrongWire(first, p, st, 0)).toBeNull()
  expect(wrongWire(first, { ...p, wires: [...p.wires, wire('bad', a, 'bb1:a30')] }, st, 0)?.id).toBe('bad')
  expect(wrongWire(first, { ...p, wires: [...p.wires, wire('ok', b, a)] }, st, 0)).toBeNull()
  expect(wrongWire(first, withTask(first, p, st.tasks[0]), st, st.tasks[1]?.wire ? 1 : -1)).toBeNull()
})
describe('nothing is called missing while a lesson goes as planned, and all of it can come back', () => {
  for (const l of LESSONS) test(l.id, () => {
    const whole = finishedCircuit(l), passed = l.steps.map(() => true)
    l.steps.forEach((s, i) => { if (s.kind === 'predict' && i === 0) expect(putBack(l, l.start, i, l.steps.map(() => false), [], () => true)).toBeNull(); expect(putBack(l, whole, i, passed, s.kind === 'build' ? s.tasks.map(() => true) : [], () => true)).toBeNull() })
    const i = l.steps.findIndex(s => s.kind === 'run'); if (i < 0 || l.steps.some(s => s.kind === 'fix' && s.unseen)) return
    const back = putBack(l, { ...whole, parts: [], wires: [] }, i, passed, [], () => false)!, ends = (p: typeof whole) => p.wires.map(w => [w.from, w.to].sort().join()).sort(), built = l.steps.some((s, j) => s.kind === 'build' && j > i)
    if (!built) { expect(ends(back)).toEqual(ends(whole)); expect(back.parts.length).toBe(whole.parts.length) }
  })
})
