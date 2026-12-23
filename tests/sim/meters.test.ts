import { describe, expect, it } from 'vitest'
import { check } from '../../src/sim/check'
import { measure } from '../../src/sim/ohms'
import type { ScopeSettings } from '../../src/sim/protocol'
import { COLUMNS, Scope } from '../../src/sim/scope'
import { after, circuit, createWorld, program, run } from './kit'

const lamp = circuit({ uno: 'uno', r1: ['resistor', { ohms: 330 }], led1: 'led' }, ['uno:9 - r1:1', 'r1:2 - led1:A', 'led1:K - uno:GND.1'])
const scope = (o: Partial<ScopeSettings> = {}): ScopeSettings => ({ on: true, a: 'uno:9', b: null, ground: null, secPerDiv: 0.001, coupling: ['dc', 'dc'], trigger: { channel: 0, level: 2.5, edge: 'rise', mode: 'auto' }, ...o })

describe('meter', () => {
  it('measures ohms with the power off', () => {
    const p = circuit({ uno: 'uno', a: ['resistor', { ohms: 1000 }], b: ['resistor', { ohms: 2200 }], k: 'button', l: 'led' }, ['a:2 - b:1', 'uno:9 - a:1', 'b:2 - uno:GND.1', 'k:1a - uno:5V'])
    const ohms = (a: string, b: string, c = {}) => { const r = measure(p, { kind: 'ohms', a, b }, c); return r.ok ? r.ohms : r.why }
    expect(ohms('a:1', 'a:2')).toBeCloseTo(1000, 0); expect(ohms('uno:9', 'uno:GND.1')).toBeCloseTo(3200, 0); expect(ohms('a:2', 'b:1')).toBe(0)
    expect(ohms('k:1a', 'k:2a')).toBe(Infinity); expect(ohms('k:1a', 'k:2a', { 'k.down': true })).toBeLessThan(1); expect(ohms('l:A', 'l:K')).toBe(Infinity); expect(ohms('l:A', 'nothing:x')).toMatch(/probes/)
  })
  it('refuses a battery', () => { expect(measure(circuit({ b: 'battery9v' }, []), { kind: 'ohms', a: 'b:+', b: 'b:-' }).ok).toBe(false) })
  it('measures current in place of a wire', () => {
    const w = createWorld(lamp, program('on9')); w.ammeter(['led1:K', 'uno:GND.1']); let f = after(w, 0.2); expect(f.amps.meter).toBeCloseTo(f.amps.led1, 5); expect(f.amps.meter).toBeGreaterThan(0.007)
    w.ammeter(null); f = after(w, 0.2); expect(f.amps.meter).toBeUndefined(); expect(f.wires.w3).toBeCloseTo(f.amps.led1, 5)
  })
  it('measures current in place of the only wire of a pin', () => {
    const wire = lamp.wires.find(w => w.from === 'uno:9' || w.to === 'uno:9')!
    const w = createWorld(lamp, program('on9')); w.ammeter([wire.from, wire.to]); const f = after(w, 0.2)
    expect(f.amps.led1).toBeGreaterThan(0.007); expect(Math.abs(f.amps.meter)).toBeCloseTo(f.amps.led1, 5)
  })
})
describe('oscilloscope', () => {
  it('shows a steady PWM wave that starts at the trigger', () => {
    const w = createWorld(lamp, program('dim9')); w.watchWith(scope()); run(w, 0.1); const t = w.frame().scope!
    expect(t.triggered).toBe(true); expect(t.hi[0][20]).toBeLessThan(0.1); expect(t.lo[0][52]).toBeGreaterThan(4.7)
    let on = 0; for (let i = 50; i < 152; i++) if (t.lo[0][i] > 2.5) on++; expect(on).toBeGreaterThan(22); expect(on).toBeLessThan(28)
  })
  it('works on a pin with nothing on it, and never loses a narrow spike', () => {
    const w = createWorld(circuit({ uno: 'uno' }, []), program('sonar')); w.watchWith(scope({ secPerDiv: 0.02 })); run(w, 0.5); expect(Math.max(...w.frame().scope!.hi[0].filter(x => x === x))).toBeGreaterThan(4.9)
  })
  it('holds one picture in single mode, and waits in normal mode', () => {
    const w = createWorld(lamp, program('dim9')); w.watchWith(scope({ trigger: { channel: 0, level: 2.5, edge: 'fall', mode: 'single' } })); run(w, 0.1); const a = w.frame().scope!; run(w, 0.05); const b = w.frame().scope!
    expect(a.held).toBe(true); expect([...b.lo[0]]).toEqual([...a.lo[0]]); w.watchWith(scope({ trigger: { channel: 0, level: 9, edge: 'rise', mode: 'normal' } })); run(w, 0.1); expect(w.frame().scope!.triggered).toBe(false)
  })
  it('does not mark a trigger that happened before the screen was ready', () => {
    const s = new Scope(scope()), col = 0.001 * 10 / COLUMNS
    s.add(0, 0, 0); s.add(10 * col, 0, 0); s.add(0, 5, 0) // rises in column 10, then stays high
    s.add(900 * col, 5, 0); expect(s.trace().triggered).toBe(false)
  })
  it('takes away the average in AC mode', () => { const w = createWorld(lamp, program('dim9')); w.watchWith(scope({ coupling: ['ac', 'dc'], trigger: { channel: 0, level: 0, edge: 'rise', mode: 'auto' } })); run(w, 0.2); const t = w.frame().scope!; expect(Math.min(...t.lo[0])).toBeLessThan(-0.8); expect(Math.max(...t.hi[0])).toBeLessThan(4.2) })
})
describe('hidden check', () => {
  const b = circuit({ uno: 'uno', b: 'button', r1: ['resistor', { ohms: 10000 }], r2: 'resistor', led1: 'led' }, ['uno:5V - b:1a', 'b:2a - uno:2', 'b:2b - r1:1', 'r1:2 - uno:GND.2', 'uno:9 - r2:1', 'r2:2 - led1:A', 'led1:K - uno:GND.1'])
  it('presses, waits and looks', () => {
    const steps = [{ wait: 0.2 }, { expect: { part: 'led1', key: 'bright', below: 0.02 }, else: 'on too early' }, { set: { 'b.down': true } }, { wait: 0.2 }, { expect: { all: [{ part: 'led1', key: 'bright', above: 0.6 }, { ref: 'uno:9', above: 4 }, { said: '^1' }] }, else: 'stays off' }]
    expect(check(b, program('copy'), steps)).toEqual({ ok: true }); expect(check(b, program('blink9'), steps)).toEqual({ ok: false, message: 'on too early' }); expect(check(b, program('empty'), steps)).toEqual({ ok: false, message: 'stays off' })
  })
  it('counts blinks', () => {
    const go = (atLeast: number, atMost: number) => check(lamp, program('blink9'), [{ set: {} }, { wait: 2.2 }, { expect: { blinks: 'led1', atLeast, atMost }, else: 'no' }]).ok
    expect(go(4, 5)).toBe(true); expect(go(6, 99)).toBe(false)
  })
})
