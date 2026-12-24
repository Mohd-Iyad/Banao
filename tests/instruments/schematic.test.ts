import { describe, expect, test } from 'vitest'
import { drawSchematic } from '../../src/instruments/schematic/layout'
import { LESSONS } from '../../src/lessons/data'
import { withTasks } from '../../src/lessons/data/helpers'
import { emptyProject, type Project } from '../../src/model/types'
import { PARTS } from '../../src/parts'
import { overlaps, randomCircuit, wrong } from './drawing'
import { isBread } from '../../src/parts/boards'

const good = (p: Project) => { const d = drawSchematic(p, PARTS); expect(wrong(p, d)).toEqual([]); expect(overlaps(d)).toEqual([]); return d }

describe('lesson circuits', () => {
  for (const l of LESSONS) {
    const all: [string, Project][] = [['start', l.start]]
    for (const s of l.steps) {
      if (s.kind === 'build') all.push(['built', withTasks(l.start, s.tasks)])
      if (s.kind === 'fix') { if (s.broken.project) all.push(['broken', s.broken.project]); if (s.answer.project) all.push(['fixed', s.answer.project]) }
      if (s.kind === 'challenge' && s.answer.project) all.push(['answer', s.answer.project])
    }
    for (const [name, p] of all) test(`${l.id}, ${name}`, () => { good(p) })
  }
})
describe('random circuits', () => { for (let k = 0; k < 10; k++) test(`${k * 10} to ${k * 10 + 9}`, () => { for (let i = 0; i < 10; i++) good(randomCircuit(k * 10 + i)) }) })

test('every kind of part by itself, and an empty table', () => {
  for (const type of Object.keys(PARTS)) if (!isBread(type)) good({ ...emptyProject(), parts: [{ id: 'x', type, at: [0, 0] }] })
  expect(drawSchematic(emptyProject(), PARTS).symbols).toEqual([])
})
test('5V joined to GND is shown as one connection, and two batteries keep their own names', () => {
  const parts = [{ id: 'uno', type: 'uno' }, { id: 'a', type: 'battery9v' }, { id: 'b', type: 'battery9v' }, { id: 'm', type: 'motor' }, { id: 'n', type: 'motor' }], w = (id: string, from: string, to: string) => ({ id, from, to, color: 'red' as const, bends: [] })
  const d = good({ ...emptyProject(), parts, wires: [w('1', 'uno:5V', 'uno:GND.2'), w('2', 'a:+', 'm:+'), w('3', 'a:-', 'm:-'), w('4', 'b:+', 'n:+'), w('5', 'b:-', 'n:-')] }), text = (k: string) => new Set(d.flags.filter(f => f.kind === k).map(f => f.text))
  expect(text('power')).toEqual(new Set(['9V', '9V 2'])); expect(text('ground')).toEqual(new Set(['', 'GND 2', 'GND 3']))
})
test('a full project of 200 parts is drawn in good time', () => { const p = randomCircuit(7, 200), t = performance.now(); drawSchematic({ ...p, parts: p.parts.slice(0, 200) }, PARTS); expect(performance.now() - t).toBeLessThan(6000) })
