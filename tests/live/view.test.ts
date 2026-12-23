import { expect, it } from 'vitest'
import type { Student } from '../../server/classes'
import { rows } from '../../src/live/view'

const now = 1_000_000_000, ids = ['a', 'b'], s = (name: string, more: Partial<Student> = {}): Student => ({ id: name, name, lesson: 'a', step: 1, of: 8, stay: 10, done: [], help: false, seen: now, ...more })
it('puts those who need the organiser first, and does not call a closed page stuck', () => {
  const r = rows([s('Fine'), s('Done', { done: ids, seen: now - 9e6 }), s('Gone', { seen: now - 400_000, help: true }), s('Slow', { stay: 299, seen: now - 5000 }), s('Hand', { help: true }), s('Slower', { stay: 900 }), s('Ticked', { done: ['a'] })], ids, now)
  expect(r.map(x => `${x.name} ${x.state} ${x.minutes} ${x.ticks}`)).toEqual(['Hand help 0 0', 'Slower stuck 15 0', 'Slow stuck 5 0', 'Fine working 0 0', 'Ticked choosing 0 1', 'Gone away 6 0', 'Done done 2 2'])
})
it('counts only lessons that are still in the plan', () => { expect(rows([s('A', { done: ['a', 'x', 'y'] })], ids, now)[0]).toMatchObject({ ticks: 1, state: 'choosing' }) })
