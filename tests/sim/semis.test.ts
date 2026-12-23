import { describe, expect, it } from 'vitest'
import type { CircuitEngine } from '../../src/sim/circuit/types'
import { after, circuit, createWorld, kinds, program, volts } from './kit'

const SUPPLY = { 's.on': true, 's.volts': 5, 's.limit': 1 }

describe('more parts', () => {
  it('RGB LED mixes colours, each with its own resistor', () => {
    const p = circuit({ uno: 'uno', a: 'resistor', b: 'resistor', c: 'resistor', l: 'rgbled', p: 'potentiometer' }, ['uno:9 - a:1', 'uno:10 - b:1', 'uno:11 - c:1', 'a:2 - l:R', 'b:2 - l:G', 'c:2 - l:B', 'l:K - uno:GND.1', 'uno:5V - p:VCC', 'p:GND - uno:GND.2', 'p:SIG - uno:A0'])
    const w = createWorld(p, program('rgb'), { controls: { 'p.turn': 1 } }), full = after(w, 0.5)
    expect(full.parts.l.r).toBeGreaterThan(0.7); expect(full.parts.l.g).toBeLessThan(0.05); expect(full.parts.l.b).toBeGreaterThan(0.1); expect(kinds(full)).toEqual([])
    w.control('p', 'turn', 0); const none = after(w, 0.5); expect(none.parts.l.r).toBeLessThan(0.05); expect(none.parts.l.g).toBeGreaterThan(0.3); expect(kinds(none)).toEqual([])
  })
  it('NPN on the low side and PNP on the high side switch an LED', () => {
    const npn = circuit({ uno: 'uno', q: 'npn', rb: ['resistor', { ohms: 1000 }], r: 'resistor', l: 'led' }, ['uno:9 - rb:1', 'rb:2 - q:B', 'q:E - uno:GND.1', 'uno:5V - r:1', 'r:2 - l:A', 'l:K - q:C'])
    const a = createWorld(npn, program('on9')), on = after(a, 0.5); expect(on.parts.l.bright).toBeGreaterThan(0.7); expect(volts(a, on, 'q:C')).toBeLessThan(0.3); expect(kinds(on)).toEqual([])
    const pnp = circuit({ uno: 'uno', q: 'pnp', rb: ['resistor', { ohms: 1000 }], r: 'resistor', l: 'led' }, ['uno:9 - rb:1', 'rb:2 - q:B', 'q:E - uno:5V', 'q:C - r:1', 'r:2 - l:A', 'l:K - uno:GND.1'])
    const off = after(createWorld(pnp, program('on9')), 0.5); expect(off.parts.l.bright).toBeLessThan(0.01); expect(kinds(off)).toEqual([])
  })
  it('op-amp follows its input, and stops 1.5 V under its supply', () => {
    const p = circuit({ s: 'supply', k: 'potentiometer', o: 'opamp', r: ['resistor', { ohms: 10000 }] }, ['s:+ - k:VCC', 's:- - k:GND', 'k:SIG - o:1IN+', 'o:1OUT - o:1IN-', 's:+ - o:V+', 's:- - o:V-', 'o:1OUT - r:1', 'r:2 - s:-'])
    const w = createWorld(p, null, { controls: { ...SUPPLY, 'k.turn': 0.4 } }), f = after(w, 0.2); expect(volts(w, f, 'o:1OUT') - volts(w, f, 's:-')).toBeCloseTo(2, 1)
    w.control('k', 'turn', 1); const g = after(w, 0.2); expect(volts(w, g, 'o:1OUT') - volts(w, g, 's:-')).toBeCloseTo(3.5, 1); expect(kinds(g)).toEqual([])
  })
  it('an electrolytic capacitor is fine the right way round, and is damaged backwards', () => {
    const wires = (a: string, b: string) => ['s:+ - r:1', `r:2 - ${a}`, `${b} - s:-`]
    expect(kinds(after(createWorld(circuit({ s: 'supply', r: ['resistor', { ohms: 100 }], c: 'ecap' }, wires('c:+', 'c:-')), null, { controls: { ...SUPPLY, 's.volts': 9 } }), 2))).toEqual([])
    expect(kinds(after(createWorld(circuit({ s: 'supply', r: ['resistor', { ohms: 100 }], c: 'ecap' }, wires('c:-', 'c:+')), null, { controls: { ...SUPPLY, 's.volts': 9 } }), 2)).length).toBeGreaterThan(0)
  })
  it('the 3.3 V pin reads 3.3 V', () => { const p = circuit({ uno: 'uno', r: ['resistor', { ohms: 1000 }] }, ['uno:3V3 - r:1', 'r:2 - uno:GND.1']), w = createWorld(p, null), f = after(w, 0.2); expect(volts(w, f, 'uno:3V3')).toBeCloseTo(3.3, 1); expect(kinds(f)).toEqual([]) })
  it('pauses with one fault and no numbers when the circuit cannot be worked out', () => {
    const w = createWorld(circuit({ s: 'supply', r: 'resistor' }, ['s:+ - r:1', 'r:2 - s:-']), null, { controls: SUPPLY }); after(w, 0.1)
    const { engine } = (w as unknown as { circuit: { engine: CircuitEngine } }).circuit; engine.solve = () => false; engine.step = () => false; w.control('s', 'volts', 7); const f = after(w, 0.2)
    expect(kinds(f)).toEqual(['cannot-solve']); expect(f.volts).toEqual([]); expect(w.stuck).toBe(true)
  })
})
