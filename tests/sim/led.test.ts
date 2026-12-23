import { describe, expect, it } from 'vitest'
import { after, circuit, createWorld, kinds, program, run, volts } from './kit'

const lamp = (ohms: number, color = 'red') => circuit({ uno: 'uno', r1: ['resistor', { ohms }], led1: ['led', { color }] }, ['uno:9 - r1:1', 'r1:2 - led1:A', 'led1:K - uno:GND.1'])
const bare = circuit({ uno: 'uno', led1: 'led' }, ['uno:9 - led1:A', 'led1:K - uno:GND.2'])

describe('LED', () => {
  it('is bright with 220 ohm and has no faults', () => {
    const f = after(createWorld(lamp(220), program('on9')), 2)
    expect(f.parts.led1.bright).toBeGreaterThan(0.9); expect(f.amps.led1).toBeGreaterThan(0.011); expect(f.amps.led1).toBeLessThan(0.0135)
    expect(f.wires.w1).toBeCloseTo(f.amps.led1, 5); expect(f.wires.w3).toBeCloseTo(f.amps.led1, 5); expect(f.faults).toEqual([])
    expect(f.pins['9']).toEqual({ mode: 'output', high: true, duty: 1 })
  })
  it('burns within two seconds with no resistor, stays broken, and works again after a new one', () => {
    const w = createWorld(bare, program('on9')), hot = after(w, 0.1, 0.05)
    expect(hot.parts.led1.broken).toBe(false); expect(kinds(hot)).toContain('too-much-current')
    const f = after(w, 1.9); expect(f.parts.led1).toEqual({ bright: 0, broken: true })
    const burned = f.faults.find(x => x.kind === 'burned')!
    expect(burned.at.part).toBe('led1'); expect(burned.explain).toMatch(/no resistor, so \d+ mA/)
    w.replacePart('led1'); const g = after(w, 0.05, 0.02); expect(g.parts.led1.broken).toBe(false); expect(g.parts.led1.bright).toBe(1); expect(kinds(g)).not.toContain('burned')
  })
  it('gives the average light when dimmed', () => {
    const full = after(createWorld(lamp(330), program('on9')), 0.3).parts.led1.bright as number, dim = after(createWorld(lamp(330), program('dim9')), 0.3)
    expect(dim.parts.led1.bright as number / full).toBeCloseTo(64 / 255, 1.5); expect(dim.pins['9'].duty).toBeCloseTo(64 / 255, 2)
    expect(volts(createWorld(lamp(330), null), dim, 'uno:9')).toBeCloseTo(5 * 64 / 255, 0)
  })
  it('stays dark the wrong way round, and says so', () => {
    const p = circuit({ uno: 'uno', r1: 'resistor', led1: 'led' }, ['uno:9 - r1:1', 'r1:2 - led1:K', 'led1:A - uno:GND.1']), f = after(createWorld(p, program('on9')), 0.5)
    expect(f.parts.led1.bright).toBeLessThan(0.001); expect(kinds(f)).toEqual(['reversed'])
  })
  it('blinks at the right times', () => {
    const w = createWorld(lamp(220), program('blink9')); let ups = 0, was = false, first = 0, last = 0
    for (let i = 0; i < 300; i++) { run(w, 0.01); const on = (w.frame().parts.led1.bright as number) > 0.5; if (on && !was) { ups++; last = w.t; first ||= w.t } was = on }
    expect(ups).toBe(6); expect((last - first) / 5).toBeCloseTo(0.5, 2)
  })
})
