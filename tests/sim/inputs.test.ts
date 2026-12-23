import { describe, expect, it } from 'vitest'
import { after, circuit, createWorld, kinds, program, run, volts } from './kit'

const button = (down: string[]) => circuit({ uno: 'uno', b: 'button', r1: ['resistor', { ohms: 10000 }], r2: 'resistor', led1: 'led' }, ['uno:5V - b:1a', 'b:2a - uno:2', ...down, 'uno:9 - r2:1', 'r2:2 - led1:A', 'led1:K - uno:GND.1'])
const numbers = (s: string) => s.trim().split(/\s+/).slice(1, -1).map(Number)

describe('button', () => {
  it('works with a pull-down resistor', () => {
    const w = createWorld(button(['b:2b - r1:1', 'r1:2 - uno:GND.2']), program('copy'))
    let f = after(w, 0.5); expect(f.parts.led1.bright).toBe(0); expect(new Set(numbers(f.serial))).toEqual(new Set([0])); expect(f.faults).toEqual([])
    w.control('b', 'down', true); f = after(w, 0.5); expect(f.parts.led1.bright).toBeGreaterThan(0.9); expect(f.parts.b.down).toBe(true); expect(volts(w, f, 'uno:2')).toBeGreaterThan(4.9)
    w.control('b', 'down', false); f = after(w, 0.5); expect(f.parts.led1.bright).toBe(0); expect(f.faults).toEqual([])
  })
  it('reads random values without one, the same for the same seed, and is reported', () => {
    const go = (seed: number) => { const w = createWorld(button([]), program('copy'), { seed }); run(w, 3); return w.frame() }
    const f = go(1), n = numbers(f.serial), ones = n.filter(x => x === 1).length / n.length
    expect(ones).toBeGreaterThan(0.1); expect(ones).toBeLessThan(0.9); expect(go(1).serial).toBe(f.serial); expect(go(2).serial).not.toBe(f.serial)
    const x = f.faults.filter(y => y.kind === 'floating'); expect(x).toHaveLength(1); expect(x[0].at.ref).toBe('uno:2'); expect(x[0].explain).toContain('10 kΩ')
  })
  it('keeps the floating fault steady while the button is pressed', () => {
    const w = createWorld(button([]), program('copy')); run(w, 1); w.control('b', 'down', true)
    const f = after(w, 5); expect(kinds(f)).toEqual(['floating']); expect(f.parts.led1.bright).toBeGreaterThan(0.9)
  })
})

describe('potentiometer', () => {
  const pot = (left: string, right: string) => circuit({ uno: 'uno', pot1: 'potentiometer' }, [`uno:5V - pot1:${right}`, `uno:GND.1 - pot1:${left}`, 'pot1:SIG - uno:A0'])
  const reads = (p: ReturnType<typeof pot>, turn: number) => { const w = createWorld(p, program('read'), { controls: { 'pot1.turn': turn } }); run(w, 0.2); const f = w.frame(); expect(f.faults).toEqual([]); return numbers(f.serial).at(-1)! }
  it('reaches analogRead over its whole range', () => { for (const t of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) expect(Math.abs(reads(pot('GND', 'VCC'), t) - Math.min(1023, t * 1024))).toBeLessThanOrEqual(2) })
  it('turns the other way with its outer legs swapped', () => { for (const t of [0, 0.3, 1]) expect(Math.abs(reads(pot('VCC', 'GND'), t) - Math.min(1023, (1 - t) * 1024))).toBeLessThanOrEqual(2) })
  it('is reported when the middle leg is swapped with an outer one', () => {
    const w = createWorld(circuit({ uno: 'uno', pot1: 'potentiometer' }, ['uno:5V - pot1:SIG', 'uno:GND.1 - pot1:GND', 'pot1:VCC - uno:A0']), program('read')), f = after(w, 0.3)
    expect(kinds(f)).toEqual(['pins-swapped']); expect(f.faults[0].at.ref).toBe('pot1:SIG'); expect(numbers(f.serial).every(n => n > 1020)).toBe(true)
  })
  it('smooths PWM through a resistor and capacitor', () => {
    const p = circuit({ uno: 'uno', r1: ['resistor', { ohms: 10000 }], c1: ['capacitor', { uF: 10 }] }, ['uno:9 - r1:1', 'r1:2 - c1:1', 'c1:2 - uno:GND.1', 'c1:1 - uno:A0'])
    const f = after(createWorld(p, program('filter')), 1); expect(f.faults).toEqual([])
    for (const n of numbers(f.serial)) expect(Math.abs(n - 1023 * 128 / 255)).toBeLessThan(12)
  })
  it('sees a slow voltage cross 3 V at the right moment', () => {
    const p = circuit({ uno: 'uno', r1: ['resistor', { ohms: 10000 }], c1: ['capacitor', { uF: 1 }] }, ['uno:9 - r1:1', 'r1:2 - c1:1', 'c1:2 - uno:GND.1', 'c1:1 - uno:2'])
    const w = createWorld(p, program('charge')); run(w, 0.3); const us = +w.frame().serial
    expect(Math.abs(us - 10025 * 1e-6 * Math.log(5 / 2) * 1e6)).toBeLessThan(40)
  })
})
