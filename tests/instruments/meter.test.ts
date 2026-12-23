import { afterEach, beforeEach, expect, test, vi } from 'vitest'
vi.mock('../../src/sim/client', () => ({ sim: { ammeter() {}, scope() {}, control() {}, measure: async () => ({ ok: false, why: '' }) } }))
import { frame, instrumentsOpen, nets, openProject, project, run, scope } from '../../src/app/store'
import * as m from '../../src/instruments/meter'
import { pick, probes, probing, watchPicking } from '../../src/instruments/probe'
import { startSteady } from '../../src/instruments/steady'
import { tab } from '../../src/instruments/tabs'
import { emptyProject, type Part, type Wire } from '../../src/model/types'
import type { Frame } from '../../src/sim/protocol'
import { sim } from '../../src/sim/client'

const wire = (id: string, from: string, to: string): Wire => ({ id, from, to, color: 'green', bends: [] })
const PARTS_: Part[] = [{ id: 'uno', type: 'uno', at: [0, 0] }, { id: 'bb1', type: 'breadboard', at: [0, 30] }, { id: 'r1', type: 'resistor', leads: { 1: 'bb1:b5', 2: 'bb1:b10' } }, { id: 'led1', type: 'led', leads: { A: 'bb1:c10', K: 'bb1:c12' } }, { id: 'bat', type: 'battery9v', at: [40, 0] }]
const WIRES = [wire('w1', 'uno:13', 'bb1:a5'), wire('w2', 'uno:GND.1', 'bb1:a12')]
let stops: (() => void)[] = []
beforeEach(() => {
  openProject({ ...emptyProject(), parts: PARTS_, wires: WIRES }); run.value = 'stopped'; m.range.value = 'volts'; m.red.value = null; m.setBlack(null); m.gap.value = false; m.through.value = null; m.fuseBlown.value = false; instrumentsOpen.value = true; tab.value = 'meter'
  stops = [startSteady(), m.startMeter(), watchPicking()]
})
afterEach(() => { stops.forEach(f => f()); vi.restoreAllMocks(); vi.useRealTimers() })
const send = (at: Record<string, number>, amps: Record<string, number> = {}, pins: Frame['pins'] = {}) => {
  const volts = nets.value.groups.map(() => 0); for (const r in at) volts[nets.value.of(r)] = at[r]
  run.value = 'running'; frame.value = { t: 1, speed: 1, line: null, trail: [], pins, parts: {}, volts, wires: {}, amps, serial: '', faults: [] }
}

test('the black tip starts on the ground in use, and the red tip has to be chosen', () => {
  expect(m.black.value).toBe('uno:GND.1'); expect(m.reading.value).toMatchObject({ is: 'none', todo: 'red' })
  m.red.value = 'bb1:a5'; expect(m.reading.value).toMatchObject({ is: 'none', todo: 'run' })
  send({ 'uno:13': 5 }); expect(m.reading.value).toMatchObject({ is: 'value', text: '5.00 V' })
  m.setBlack('uno:13'); m.red.value = 'uno:GND.1'; expect(m.reading.value).toMatchObject({ text: '-5.00 V' })
})
test('never 0.00 for a point that is not connected', () => {
  send({}); m.red.value = 'bb1:a20'; expect(m.reading.value).toMatchObject({ is: 'none', text: 'Not connected' })
  m.red.value = 'bat:+'; expect(m.reading.value).toMatchObject({ is: 'none', text: 'Not connected' })
  m.red.value = 'uno:A0'; send({}, {}, { A0: { mode: 'input', high: false, duty: 0 } }); expect(m.reading.value).toMatchObject({ text: 'Not connected' })
  m.red.value = 'uno:13'; expect(m.reading.value).toMatchObject({ is: 'value', text: '0 V' })
})
test('a circuit that cannot be solved gives no number', async () => {
  const { faults } = await import('../../src/app/store'); m.red.value = 'uno:13'; send({ 'uno:13': 5 })
  faults.value = [{ id: 'x', kind: 'cannot-solve', level: 'part', symptom: '', explain: '', at: {} }]; expect(m.reading.value).toMatchObject({ is: 'none', text: 'No reading' }); faults.value = []
})
test('amps through a part', () => {
  m.range.value = 'amps'; expect(m.reading.value).toMatchObject({ text: 'Choose a part' }); m.through.value = 'led1'; send({}, { led1: -0.0132 }); expect(m.reading.value).toMatchObject({ text: '13.2 mA' })
})
test('amps in a gap: the meter goes in, comes out, and more than 10 A blows the fuse', () => {
  const put = vi.spyOn(sim, 'ammeter'); m.range.value = 'amps'; m.gap.value = true; m.red.value = 'uno:13'; m.setBlack('bb1:e5')
  send({}); expect(put).toHaveBeenLastCalledWith(null); expect(m.reading.value).toMatchObject({ text: 'Already joined' })
  m.setBlack('bb1:a5'); expect(put).toHaveBeenLastCalledWith(['uno:13', 'bb1:a5'])
  m.setBlack('bb1:a10'); expect(put).toHaveBeenLastCalledWith(['uno:13', 'bb1:a10']); send({}, { meter: 0.02 }); expect(m.reading.value).toMatchObject({ text: '20.0 mA' })
  send({}, { meter: -12 }); expect(m.fuseBlown.value).toBe(true); expect(put).toHaveBeenLastCalledWith(null); expect(m.reading.value).toMatchObject({ is: 'none', todo: 'fuse' })
  send({}, {}); m.fuseBlown.value = false; expect(put).toHaveBeenLastCalledWith(['uno:13', 'bb1:a10'])
})
test('changing to amps in place of a wire never makes a short circuit by itself, and one end of a wire is enough', () => {
  const put = vi.spyOn(sim, 'ammeter'); m.red.value = 'uno:13'; send({ 'uno:13': 5 }); m.choose('amps', true); expect(m.ammeterIn.value).toBe(false); expect(m.black.value).toBeNull(); expect(m.reading.value).toMatchObject({ text: 'Choose a wire' })
  m.setTip('red', 'bb1:a5'); expect(m.black.value).toBe('uno:13'); expect(put).toHaveBeenLastCalledWith(['bb1:a5', 'uno:13']); expect(put.mock.calls.every(([b]) => !b || !b.includes('uno:GND.1'))).toBe(true)
  m.choose('volts'); expect(put).toHaveBeenLastCalledWith(null); m.setTip('black', 'uno:GND.1'); m.choose('amps'); expect(m.ammeterIn.value).toBe(false)
})
test('ohms only while stopped, and an old answer is never shown for new points', async () => {
  let answer: (o: number) => void = () => {}; vi.spyOn(sim, 'measure').mockImplementation(() => new Promise(r => { answer = ohms => r({ ok: true, ohms }) }))
  m.range.value = 'ohms'; m.red.value = 'bb1:a5'; m.setBlack('bb1:a10'); expect(m.reading.value).toMatchObject({ text: 'One moment' }); const first = answer
  m.red.value = 'bb1:a6'; first(220); await Promise.resolve(); await Promise.resolve(); expect(m.reading.value).toMatchObject({ text: 'One moment' })
  answer(Infinity); await Promise.resolve(); await Promise.resolve(); expect(m.reading.value).toMatchObject({ text: 'No path' })
  m.range.value = 'beep'; answer(0.02); await Promise.resolve(); await Promise.resolve(); expect(m.beeping.value).toBe(true)
  run.value = 'running'; expect(m.reading.value).toMatchObject({ is: 'none', todo: 'stop' })
})
test('readings are averages and change at most 5 times a second', () => {
  stops.forEach(f => f()); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); vi.advanceTimersByTime(1000); stops = [startSteady()]
  m.red.value = 'uno:13'; let changes = 0, last = ''; const seen: string[] = []
  frame.value = null; for (let i = 0; i < 60; i++) { send({ 'uno:13': 2 + i % 2 * 0.02 }); const r = m.reading.value.text; if (r !== last) { changes++; last = r; seen.push(r) } vi.advanceTimersByTime(33) }
  expect(changes).toBeLessThanOrEqual(11); expect(seen.slice(1).every(s => s === '2.01 V')).toBe(true)
})
test('picking a point', () => {
  pick('red', r => { m.red.value = r }); expect(probing.value?.want).toBe('red'); probing.value!.done('uno:13'); expect(probing.value).toBeNull(); expect(m.red.value).toBe('uno:13')
  pick('red', () => {}); pick('black', () => {}); expect(probing.value?.want).toBe('black'); pick('black', () => {}); expect(probing.value).toBeNull()
  pick('red', () => {}); instrumentsOpen.value = false; expect(probing.value).toBeNull()
})
test('tips are shown for the open instrument only, and never on a pin that is gone', () => {
  m.red.value = 'uno:13'; expect(probes.value.map(p => p.want)).toEqual(['red', 'black']); tab.value = 'inputs'; expect(probes.value).toEqual([])
  scope.value = { ...scope.value, a: 'uno:13', ground: 'uno:GND.1' }; tab.value = 'scope'; expect(probes.value.map(p => p.want)).toEqual(['a', 'ground'])
  m.range.value = 'amps'; m.gap.value = true; m.setBlack('bb1:a10'); instrumentsOpen.value = false; expect(probes.value.map(p => p.want)).toEqual(['red', 'black'])
  m.gap.value = false; tab.value = 'meter'; m.range.value = 'volts'; instrumentsOpen.value = true; m.red.value = 'led1:A'; expect(probes.value.length).toBe(2); project.value = { ...project.value, parts: PARTS_.filter(p => p.id !== 'led1') }; expect(probes.value.map(p => p.want)).toEqual(['black'])
})
test('the first point offered for the red tip is a pin in use, never the ground', () => {
  expect(m.firstPoint.value).toBe('uno:13')
  project.value = { ...project.value, wires: [wire('w2', 'uno:GND.1', 'bb1:a12'), wire('w3', 'uno:5V', 'bb1:a5'), wire('w4', 'bat:+', 'bb1:a6')] }; expect(m.firstPoint.value).toBe('bat:+')
  project.value = { ...project.value, wires: [] }; expect(m.firstPoint.value).toBe('uno:5V')
  project.value = { ...project.value, parts: [] }; expect(m.firstPoint.value).toBeNull()
})
