import { describe, expect, it } from 'vitest'
import { after, circuit, createWorld, kinds, program, run } from './kit'

describe('buzzer', () => {
  it('plays the right note', () => {
    const p = circuit({ uno: 'uno', z: 'buzzer' }, ['uno:9 - z:+', 'z:- - uno:GND.1']), f = after(createWorld(p, program('tone440')), 0.3)
    expect(Math.abs(f.parts.z.hz as number - 440)).toBeLessThan(4.4); expect(f.parts.z.loud).toBeGreaterThan(0.9); expect(f.faults).toEqual([])
    const quiet = after(createWorld(p, program('on9')), 0.3); expect(quiet.parts.z).toMatchObject({ hz: 0, loud: 0 })
  })
})
describe('servo', () => {
  const p = circuit({ uno: 'uno', s: 'servo', pot1: 'potentiometer' }, ['uno:5V - s:V+', 'uno:GND.1 - s:GND', 'uno:9 - s:SIG', 'uno:5V - pot1:VCC', 'uno:GND.2 - pot1:GND', 'uno:A0 - pot1:SIG'])
  it('turns to the angle in the code, within 2 degrees', () => {
    const w = createWorld(p, program('sweep'))
    for (const t of [0, 0.25, 0.5, 0.8, 1]) { w.control('pot1', 'turn', t); const f = after(w, 0.7); expect(Math.abs(f.parts.s.angle as number - Number(f.serial.trim().split('\n').at(-2)))).toBeLessThan(2); expect(Math.abs(f.parts.s.angle as number - t * 180)).toBeLessThan(3); expect(f.faults).toEqual([]) }
  })
  it('takes time to move', () => { const w = createWorld(p, program('sweep'), { controls: { 'pot1.turn': 0 } }); run(w, 0.6); w.control('pot1', 'turn', 1); const f = after(w, 0.2, 0.01); expect(f.parts.s.angle).toBeGreaterThan(20); expect(f.parts.s.angle).toBeLessThan(120) })
})
describe('motor', () => {
  const fet = (extra: string[], model = 'logic') => circuit({ uno: 'uno', m: 'motor', q: ['nmos', { model }], r1: ['resistor', { ohms: 10000 }], d: 'diode', s: 'supply' },
    ['uno:9 - q:G', 'q:G - r1:1', 'r1:2 - uno:GND.1', 'q:S - uno:GND.1', 's:- - uno:GND.2', 's:+ - m:+', 'm:- - q:D', ...extra])
  const on = { 's.on': true, 's.volts': 6, 's.limit': 2 }, safe = ['d:K - m:+', 'd:A - m:-']
  it('spins from a MOSFET, faster with more PWM, with no faults when it has a diode', () => {
    const half = after(createWorld(fet(safe), program('motor'), { controls: on }), 1.5), full = after(createWorld(fet(safe), program('on9'), { controls: on }), 1.5)
    expect(full.parts.m.rpm).toBeGreaterThan(5000); expect(full.parts.m.rpm).toBeLessThan(8000); expect(half.parts.m.rpm).toBeGreaterThan(2000); expect(half.parts.m.rpm).toBeLessThan((full.parts.m.rpm as number) * 0.8)
    expect(half.faults).toEqual([]); expect(full.faults).toEqual([])
  })
  it('gives a spike without the diode, with the measured volts', () => {
    const f = after(createWorld(fet([]), program('motor'), { controls: on }), 0.5), x = f.faults.find(y => y.kind === 'no-flyback')!; expect(x.at.part).toBe('m'); expect(Number(x.explain.match(/reached (\d+) V/)![1])).toBeGreaterThan(40)
  })
  it('is too much for a pin', () => { const f = after(createWorld(circuit({ uno: 'uno', m: 'motor' }, ['uno:9 - m:+', 'm:- - uno:GND.1']), program('on9')), 0.5), x = f.faults.find(y => y.kind === 'too-much-current')!; expect(x.at.ref).toBe('uno:9'); expect(x.explain).toContain('transistor') })
})
describe('relay', () => {
  it('switches a separate circuit after 5 ms', () => {
    const p = circuit({ uno: 'uno', k: 'relay', b: 'battery9v', r1: ['resistor', { ohms: 1000 }], led1: 'led' }, ['uno:5V - k:VCC', 'uno:GND.1 - k:GND', 'uno:9 - k:IN', 'b:+ - k:COM', 'k:NO - r1:1', 'r1:2 - led1:A', 'led1:K - b:-'])
    const w = createWorld(p, program('on9')); expect(after(w, 0.004, 0.001).parts.led1.bright).toBeLessThan(0.01); const f = after(w, 0.1, 0.05)
    expect(f.parts.k.on).toBe(true); expect(f.amps.led1).toBeCloseTo(0.007, 3); expect(kinds(f)).toEqual([])
  })
})
