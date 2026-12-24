// The logic probe: what it says about real circuits, and how the meter shows it
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('../../src/sim/client', () => ({ sim: { ammeter() {}, probe() {}, scope() {}, control() {}, measure: async () => ({ ok: false, why: '' }) } }))
import { frame, instrumentsOpen, nets, openProject, project, run as state } from '../../src/app/store'
import * as m from '../../src/instruments/meter'
import { probes } from '../../src/instruments/probe'
import { startSteady } from '../../src/instruments/steady'
import { tab } from '../../src/instruments/tabs'
import { sim } from '../../src/sim/client'
import type { Frame, ProbeResult } from '../../src/sim/protocol'
import type { World } from '../../src/sim/world'
import type { Project, Ref } from '../../src/model/types'
import { circuit, createWorld, run } from '../sim/kit'

const SUPPLY = { 's.on': true, 's.volts': 5, 's.limit': 2 }
const ask = (w: World, at: Ref, seconds = .5) => { w.probeAt(at); let f: Frame; for (let i = 0; i < seconds * 30; i++) { run(w, 1 / 30); f = w.frame() } return f!.probe! }
/** A point between two resistors on a supply */
const divider = (volts: number, up: number, down: number) => createWorld(circuit({ s: 'supply', a: ['resistor', { ohms: up }], b: ['resistor', { ohms: down }] }, ['s:+ - a:1', 'a:2 - b:1', 'b:2 - s:-']), null, { controls: { ...SUPPLY, 's.volts': volts } })
const gen = (hz: number, more: Record<string, number> = {}) => createWorld(circuit({ s: 'supply', g: 'siggen', r: ['resistor', { ohms: 1000 }] }, ['s:+ - r:1', 'r:2 - s:-', 's:- - g:-']), null, { controls: { ...SUPPLY, 'g.on': true, 'g.shape': 1, 'g.hz': hz, 'g.height': 5, 'g.middle': 2.5, ...more } })

describe('in the simulation', () => {
  it('the limits are 0.3 and 0.7 of the supply', () => {
    for (const volts of [3.3, 5, 9]) { const at = (share: number) => ask(divider(volts, 1000 * (1 - share), 1000 * share), 'b:1').is; expect([.28, .32, .5, .68, .72].map(at), `${volts} V`).toEqual(['low', 'between', 'between', 'between', 'high']) }
    expect(ask(divider(5, 710, 290), 'b:1')).toMatchObject({ is: 'low', hz: null }); expect(ask(divider(5, 100, 900), 'b:1').supply).toBeCloseTo(5, 1)
  })
  it('a wire that nothing holds is not LOW', () => {
    const w = createWorld(circuit({ s: 'supply', b: 'button', r: ['resistor', { ohms: 1e4 }], g: 'hc08' }, ['s:+ - g:VCC', 's:- - g:GND', 's:+ - b:1a', 'b:2a - g:1A', 's:- - g:1B', 'g:1Y - r:1', 'r:2 - s:-']), null, { controls: SUPPLY })
    expect(ask(w, 'g:1A').is).toBe('loose'); w.control('b', 'down', true); expect(ask(w, 'g:1A').is).toBe('high'); expect(ask(w, 'g:1Y').is).toBe('low'); expect(ask(w, 'g:VCC').is).toBe('high'); expect(ask(w, 'g:GND').is).toBe('low'); expect(ask(w, 'g:2Y').is).toBe('loose')
  })
  it('pins of a board with nothing on them', () => { const w = createWorld(circuit({ u: 'uno' }, []), null); run(w, .2); expect(ask(w, 'u:7').is).toBe('loose'); expect(ask(w, 'u:5V').is).toBe('high'); expect(ask(w, 'u:GND.1').is).toBe('low') })
  for (const hz of [2, 50, 1000, 10_000]) it(`${hz} times a second is Changing, never an average`, () => { const p = ask(gen(hz), 'g:+', 2); expect(p.is).toBe('changing'); expect(Math.abs(p.hz! / hz - 1)).toBeLessThan(.03) })
  it('short pulses are never missed, and an uneven signal still changes', () => { const w = createWorld(circuit({ s: 'supply', g: ['wordgen', { rows: '01' + '00'.repeat(63), hz: 1000 }], r: ['resistor', { ohms: 1e4 }] }, ['s:+ - g:VCC', 's:- - g:GND', 'g:D0 - r:1', 'r:2 - s:-']), null, { controls: SUPPLY }); const p = ask(w, 'g:D0', 1); expect(p.is).toBe('changing'); expect(p.hz).toBeCloseTo(15.6, 0) })
  it('a slow light says HIGH and LOW in turn', () => { const w = gen(1), seen = new Set<string>(); w.probeAt('g:+'); for (let i = 0; i < 90; i++) { run(w, 1 / 30); seen.add(w.frame().probe!.is) } expect([...seen].sort()).toEqual(['high', 'low']) })
  it('a signal that stops says so at once', () => { const w = gen(100); expect(ask(w, 'g:+').is).toBe('changing'); w.control('g', 'height', 0); w.control('g', 'middle', 5); expect(ask(w, 'g:+', .2).is).toBe('high') })
  it('says when there is no power, and goes away', () => { const w = createWorld(circuit({ s: 'supply', r: 'resistor' }, ['s:+ - r:1', 'r:2 - s:-']), null, { controls: { ...SUPPLY, 's.on': false } }); expect(ask(w, 's:+').is).toBe('dead'); w.probeAt(null); expect(w.frame().probe).toBeUndefined() })
  it('stays on its point when an ammeter goes in', () => { const w = divider(5, 100, 900); expect(ask(w, 'b:1').is).toBe('high'); w.ammeter(['s:+', 'a:1']); expect(ask(w, 'b:1').is).toBe('high') })
})

describe('in the meter', () => {
  let stops: (() => void)[] = []
  const p: Project = circuit({ u: 'uno', r: 'resistor', s: 'supply', q: 'resistor', bb: 'breadboard' }, ['u:7 - r:1', 'r:2 - u:GND.1', 's:+ - q:1', 'q:2 - s:-'])
  beforeEach(() => { openProject(p); state.value = 'stopped'; m.red.value = null; m.setBlack(null); m.range.value = 'logic'; m.gap.value = false; instrumentsOpen.value = true; tab.value = 'meter'; stops = [startSteady(), m.startMeter()] })
  afterEach(() => { stops.forEach(f => f()); vi.restoreAllMocks(); m.range.value = 'volts' })
  const send = (probe?: ProbeResult) => { state.value = 'running'; frame.value = null; frame.value = { t: 1, speed: 1, line: null, trail: [], pins: {}, parts: {}, volts: nets.value.groups.map(() => 0), wires: {}, amps: {}, serial: '', faults: [], ...(probe && { probe }) } }
  it('asks for a point, for power, and then answers in plain words', () => {
    expect(m.reading.value).toMatchObject({ todo: 'red' }); m.red.value = 'u:7'; expect(m.reading.value).toMatchObject({ todo: 'run' }); send(); expect(m.reading.value.text).toBe('One moment')
    const say = (is: ProbeResult['is'], volts = 0, hz: number | null = null) => { send({ is, volts, hz, supply: 5 }); return m.reading.value }
    expect(say('high', 4.9)).toMatchObject({ is: 'value', text: 'HIGH' }); expect(say('high', 4.9).note).toContain('3.50 V'); expect(say('low', .1)).toMatchObject({ text: 'LOW' }); expect(say('low', .1).note).toContain('1.50 V')
    expect(say('changing', 0, 490.2)).toMatchObject({ text: 'Changing', note: 'It goes HIGH about 490 times a second.' }); expect(say('changing').note).toContain('again and again'); expect(say('between', 2.5).note).toContain('2.50 V'); expect(say('loose')).toMatchObject({ is: 'none', text: 'Not connected' }); expect(say('dead').text).toBe('No power')
  })
  it('an empty row and a circuit of its own are not connected', () => { m.red.value = 'bb:a20'; send({ is: 'low', volts: 0, hz: null, supply: 5 }); expect(m.reading.value.note).toContain('empty row'); m.red.value = 's:+'; send({ is: 'loose', volts: 0, hz: null, supply: 5 }); expect(m.reading.value.note).toContain('circuit of its own') })
  it('a pin with nothing on it says what to do', () => { openProject(circuit({ s: 'supply', g: 'hc00' }, ['s:+ - g:VCC', 's:- - g:GND'])); m.red.value = 'g:1Y'; send({ is: 'loose', volts: 0, hz: null, supply: 5 }); expect(m.reading.value).toMatchObject({ text: 'Not connected', note: 'Nothing is joined to this pin yet. Put a wire from it to another part, then look again.' }) })
  it('the simulation only looks while the probe is open, and there is one tip', () => {
    const put = vi.spyOn(sim, 'probe'); m.red.value = 'u:7'; expect(put).toHaveBeenLastCalledWith('u:7'); expect(probes.value.map(x => x.want)).toEqual(['red'])
    m.choose('volts'); expect(put).toHaveBeenLastCalledWith(null); expect(probes.value.map(x => x.want)).toEqual(['red', 'black']); m.choose('logic'); instrumentsOpen.value = false; expect(put).toHaveBeenLastCalledWith(null); expect(project.value).toBe(p)
  })
  it('how often, in words', () => { expect([.4, 1, 2.04, 489.7, 9973].map(m.often)).toEqual(['every 2.5 seconds', 'once a second', '2 times a second', '490 times a second', '10,000 times a second']) })
})
