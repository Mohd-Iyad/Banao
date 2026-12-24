// The table of the word generator, and what its panel sends to a circuit that runs
import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.hoisted(() => { Object.assign(globalThis, { document: { baseURI: 'http://localhost/', addEventListener() {} } }) })
import { openProject, project, run, screen } from '../../src/app/store'
import { filled, order, setSpeed, setTable, tableOf, wired } from '../../src/instruments/words'
import { partOf } from '../../src/model/types'
import { ROWS } from '../../src/parts/wordgen'
import { sim } from '../../src/sim/client'
import { circuit } from '../sim/kit'

const props = () => partOf(project.value, 'w')!.props!
let sent: unknown[][] = []
beforeEach(() => { sent = []; vi.spyOn(sim, 'control').mockImplementation((...a) => { sent.push(a) }); screen.value = 'bench'; run.value = 'stopped'; openProject(circuit({ s: 'supply', w: 'wordgen', l: 'led', m: 'led' }, ['s:+ - w:VCC', 's:- - w:GND', 'w:D2 - l:A', 'w:D0 - m:A'])) })

describe('table', () => {
  it('is saved in the circuit', () => { setTable('w', [1, 2, 255]); expect(tableOf('w')).toEqual([1, 2, 255]); expect(sent).toEqual([]) })
  it('never gets empty, or longer than it may be', () => { const was = tableOf('w'); setTable('w', []); expect(tableOf('w')).toEqual(was); setTable('w', Array(99).fill(7)); expect(tableOf('w')).toHaveLength(ROWS.most) })
  it('sends only what changed to a running circuit', () => {
    setTable('w', [1, 2, 3]); run.value = 'running'; setTable('w', [1, 9, 3]); expect(sent).toEqual([['w', 'row1', 9]])
    sent = []; setTable('w', [1, 9, 3, 4]); expect(sent).toEqual([['w', 'rows', 4], ['w', 'row3', 4]])
  })
  it('keeps the speed inside its limits', () => { setSpeed('w', 1e9); expect(props().hz).toBe(ROWS.fast); setSpeed('w', 0); expect(props().hz).toBe(ROWS.slow); run.value = 'running'; setSpeed('w', 12.3456); expect(sent).toEqual([['w', 'hz', 12.3]]) })
})
describe('fill', () => {
  it('counts up and down', () => { expect(filled('up', 4, [])).toEqual([0, 1, 2, 3]); expect(filled('down', 4, [])).toEqual([3, 2, 1, 0]); expect(filled('clear', 2, [])).toEqual([0, 0]) })
  it('makes all patterns on the wires in use', () => { expect(wired('w')).toEqual([0, 2]); expect(filled('all', 9, [0, 2])).toEqual([0, 1, 4, 5]); expect(filled('all', 1, [])).toHaveLength(16); expect(filled('all', 1, [0, 1, 2, 3, 4, 5, 6, 7])).toHaveLength(64) })
  it('makes random numbers of 8 bits', () => { for (const n of filled('random', 64, [])) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThan(256) } expect(filled('random', 1, [], () => .9999)).toEqual([255]) })
})
it('gives orders to a running circuit', async () => { run.value = 'running'; for (const o of ['step', 'play', 'repeat', 'stop', 'home'] as const) await order('w', o); expect(sent.map(x => x[1])).toEqual(['step', 'play', 'repeat', 'stop', 'home']) })
it('has nothing to stop in a stopped circuit', async () => { await order('w', 'stop'); await order('w', 'home'); expect(sent).toEqual([]); expect(run.value).toBe('stopped') })
