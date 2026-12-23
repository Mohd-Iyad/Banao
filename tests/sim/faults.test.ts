import { describe, expect, it } from 'vitest'
import { PARTS } from '../../src/parts'
import { inspect } from '../../src/sim/faults'
import { after, circuit, createWorld, kinds, program, run } from './kit'

const look = (...x: Parameters<typeof circuit>) => inspect(circuit(...x), PARTS)

describe('while running', () => {
  it('finds 5V joined to GND, points at the wire, and does not freeze', () => {
    const w = createWorld(circuit({ uno: 'uno', bb: 'breadboard' }, ['uno:5V - bb:a1', 'bb:b1 - uno:GND.1']), program('blink9')), f = after(w, 0.5)
    expect(kinds(f)).toEqual(['short']); expect(['w1', 'w2']).toContain(f.faults[0].at.wire); expect(f.parts.uno.on).toBe(false); expect(f.volts[w.nets.of('uno:5V')]).toBeLessThan(0.1)
  })
  it('finds a pin joined to GND only when it is switched on', () => {
    const p = circuit({ uno: 'uno' }, ['uno:9 - uno:GND.1']), f = after(createWorld(p, program('on9')), 0.3)
    expect(kinds(f)).toEqual(['short']); expect(f.faults[0].at.ref).toBe('uno:9'); expect(f.faults[0].explain).toMatch(/200 mA/); expect(kinds(after(createWorld(p, program('empty')), 0.3))).toEqual([])
  })
  it('adds up what all pins give', () => {
    const parts: Record<string, string | [string, Record<string, number>]> = { uno: 'uno' }, wires: string[] = []
    for (let i = 2; i < 14; i++) { parts[`r${i}`] = ['resistor', { ohms: 200 }]; wires.push(`uno:${i} - r${i}:1`, `r${i}:2 - uno:GND.1`) }
    const f = after(createWorld(circuit(parts, wires), program('all')), 0.4); expect(kinds(f)).toEqual(['too-much-current']); expect(f.faults[0].explain).toContain('200 mA'); expect(f.faults[0].explain).toMatch(/26\d mA/); expect(f.faults[0].at).toEqual({ part: 'uno' })
  })
  it('breaks the board with 9 V on a pin, but not on VIN', () => {
    const f = after(createWorld(circuit({ uno: 'uno', b: 'battery9v' }, ['b:+ - uno:A0', 'b:- - uno:GND.1']), program('blink9')), 1); expect(kinds(f)).toContain('burned'); expect(f.parts.uno.broken).toBe(true); expect(f.parts.uno.on).toBe(false)
    const g = after(createWorld(circuit({ uno: 'uno', b: 'battery9v' }, ['b:+ - uno:VIN', 'b:- - uno:GND.1']), program('blink9')), 1); expect(kinds(g)).toEqual([]); expect(-g.amps.b).toBeGreaterThan(0.04)
  })
  it('burns a resistor that gets too hot, and warns first', () => {
    const p = circuit({ b: 'battery9v', r: ['resistor', { ohms: 100 }] }, ['b:+ - r:1', 'r:2 - b:-']), w = createWorld(p, null)
    expect(kinds(after(w, 1.6))).toEqual(['too-much-current']); expect(kinds(after(w, 8))).toEqual(['burned'])
    expect(kinds(after(createWorld(circuit({ b: 'battery9v', r: ['resistor', { ohms: 1000 }] }, ['b:+ - r:1', 'r:2 - b:-']), null), 5))).toEqual([])
  })
  it('runs a battery and an LED with no board', () => {
    const w = createWorld(circuit({ b: 'battery9v', r: ['resistor', { ohms: 1000 }], l: 'led' }, ['b:+ - r:1', 'r:2 - l:A', 'l:K - b:-']), null), f = after(w, 1); expect(f.faults).toEqual([]); expect(f.amps.l).toBeCloseTo(0.0071, 3); expect(f.volts[w.nets.of('b:+')]).toBeCloseTo(9, 1)
  })
  it('finds a battery with no shared ground', () => {
    const p = (wires: string[]) => circuit({ uno: 'uno', b: 'battery9v', q: 'nmos', r: ['resistor', { ohms: 470 }], l: 'led' }, ['uno:9 - q:G', 'q:S - b:-', 'b:+ - r:1', 'r:2 - l:A', 'l:K - q:D', ...wires])
    const f = after(createWorld(p([]), program('on9')), 0.5); expect(kinds(f)).toEqual(['no-common-ground']); expect(f.faults[0].at.ref).toBe('b:-'); expect(f.parts.l.bright).toBeLessThan(0.02)
    const g = after(createWorld(p(['b:- - uno:GND.1']), program('on9')), 0.5); expect(kinds(g)).toEqual([]); expect(g.parts.l.bright).toBeGreaterThan(0.5)
  })
  it('sees a MOSFET that is not fully on', () => {
    const many = Array.from({ length: 40 }, (_, i) => `r${i + 2}`)
    const p = (model: string) => circuit({ uno: 'uno', s: 'supply', q: ['nmos', { model }], r1: ['resistor', { ohms: 10000 }], ...Object.fromEntries(many.map(r => [r, ['resistor', { ohms: 150 }] as [string, { ohms: number }]])) },
      ['uno:9 - q:G', 'q:G - r1:1', 'r1:2 - uno:GND.1', 'q:S - uno:GND.1', 's:- - uno:GND.2', ...many.flatMap(r => [`s:+ - ${r}:1`, `${r}:2 - q:D`])])
    const go = (model: string) => kinds(after(createWorld(p(model), program('on9'), { controls: { 's.on': true, 's.volts': 9, 's.limit': 3 } }), 2.5))
    expect(go('standard')).toContain('gate'); expect(go('logic')).not.toContain('gate')
  })
  it('explains a pin that was never made an output', () => {
    const f = after(createWorld(circuit({ uno: 'uno', r: 'resistor', l: 'led' }, ['uno:8 - r:1', 'r:2 - l:A', 'l:K - uno:GND.1']), program('blink9')), 1); expect(kinds(f)).toEqual(['floating']); expect(f.faults[0].explain).toContain('pinMode(8, OUTPUT);')
  })
  it('keeps the bench supply at its limit', () => {
    const w = createWorld(circuit({ s: 'supply', r: ['resistor', { ohms: 10 }] }, ['s:+ - r:1', 'r:2 - s:-']), null, { controls: { 's.on': true, 's.volts': 5, 's.limit': 0.1 } })
    let f = after(w, 0.2); expect(f.parts.s).toMatchObject({ limiting: true, setVolts: 5, setLimit: 0.1 }); expect(f.parts.s.amps).toBeCloseTo(0.1, 3); expect(f.parts.s.volts).toBeCloseTo(1, 2)
    w.control('s', 'limit', 1); f = after(w, 0.2); expect(f.parts.s).toMatchObject({ limiting: false }); expect(f.parts.s.volts).toBeCloseTo(5, 1); w.control('s', 'on', false); expect(after(w, 0.2).parts.s).toMatchObject({ volts: 0, amps: 0 })
  })
  it('gives the same list many times in a row', () => {
    const w = createWorld(circuit({ uno: 'uno', r: ['resistor', { ohms: 82 }] }, ['uno:9 - r:1', 'r:2 - uno:GND.1']), program('pulse9')); run(w, 0.4); const ids = new Set<string>()
    for (let i = 0; i < 20; i++) { run(w, 0.033); ids.add(kinds(w.frame()).join()) }
    expect([...ids]).toEqual(['too-much-current'])
  })
})

describe('looking at the wiring', () => {
  it('says nothing about loose parts nobody has wired yet, or about good circuits', () => {
    expect(look({ uno: 'uno', l: 'led', r: 'resistor', s: 'hcsr04', m: 'motor', q: 'nmos', b: 'battery9v' }, [])).toEqual([])
    expect(look({ uno: 'uno', b: 'button', r: 'resistor' }, ['uno:5V - b:1a', 'b:2a - uno:2', 'b:2a - r:1', 'r:2 - uno:GND.1'])).toEqual([])
    expect(look({ uno: 'uno', r: 'resistor', l: 'led' }, ['uno:5V - r:1', 'r:2 - l:A', 'l:K - uno:9'])).toEqual([])
  })
  it('says nothing about a group of parts with no path to a board, battery or supply', () => {
    const parts = { uno: 'uno', bb: 'breadboard', r: 'resistor', l: 'led', r2: 'resistor', l2: 'led', s: 'hcsr04' }
    const p = circuit(parts, ['uno:9 - r:1', 'r:2 - l:A', 'l:K - uno:GND.1', 'bb:a20 - s:VCC'])
    p.parts.find(x => x.id === 'r2')!.leads = { 1: 'bb:a10', 2: 'bb:a14' }; p.parts.find(x => x.id === 'l2')!.leads = { A: 'bb:b14', K: 'bb:b15' }
    expect(inspect(p, PARTS)).toEqual([]); expect(kinds(after(createWorld(p, program('on9')), 0.5))).toEqual([])
    expect(look({ r: 'resistor', l: 'led' }, ['r:2 - l:A'])).toEqual([])
  })
  it('warns when a group is wired at one end only', () => {
    const p = circuit({ uno: 'uno', bb: 'breadboard', r: 'resistor', l: 'led' }, ['uno:9 - bb:c10'])
    p.parts.find(x => x.id === 'r')!.leads = { 1: 'bb:a10', 2: 'bb:a14' }; p.parts.find(x => x.id === 'l')!.leads = { A: 'bb:b14', K: 'bb:b15' }
    expect(inspect(p, PARTS).map(f => [f.kind, f.at.ref])).toEqual([['loose-leg', 'l:K']])
    expect(look({ b: 'battery9v', r: 'resistor', l: 'led' }, ['b:+ - r:1', 'r:2 - l:A']).map(f => f.at.ref)).toContain('l:K')
  })
  it('finds each mistake and points at it', () => {
    const one = (parts: Parameters<typeof circuit>[0], wires: string[]) => { const f = look(parts, wires); expect(f.map(x => x.kind)).toHaveLength(1); return [f[0].kind, f[0].at.ref ?? f[0].at.part] }
    expect(one({ uno: 'uno', l: 'led' }, ['uno:9 - l:A'])).toEqual(['loose-leg', 'l:K'])
    expect(one({ uno: 'uno', s: 'hcsr04' }, ['uno:5V - s:VCC', 'uno:9 - s:TRIG', 'uno:10 - s:ECHO'])).toEqual(['unpowered', 's:GND'])
    expect(one({ uno: 'uno', s: 'dht11' }, ['uno:5V - s:GND', 'uno:GND.1 - s:VCC', 'uno:7 - s:DATA'])).toEqual(['reversed', 's:VCC'])
    expect(one({ uno: 'uno', c: 'rgbled', r: 'resistor' }, ['uno:9 - r:1', 'r:2 - c:R', 'c:K - uno:5V'])).toEqual(['reversed', 'c:K'])
    expect(one({ uno: 'uno' }, ['uno:5V - uno:3V3'])).toEqual(['short', 'uno:3V3'])
    expect(one({ uno: 'uno', b: 'battery9v' }, ['uno:5V - b:+', 'b:- - uno:GND.1'])).toEqual(['too-much-voltage', 'uno:5V'])
    expect(one({ uno: 'uno', p: 'potentiometer' }, ['uno:5V - p:VCC', 'uno:A0 - p:SIG'])).toEqual(['loose-leg', 'p:GND'])
    expect(one({ uno: 'uno', m: 'motor', q: 'nmos' }, ['uno:9 - q:G', 'uno:GND.1 - q:S', 'q:D - m:-', 'm:+ - uno:5V'])).toEqual(['no-flyback', 'm'])
  })
  it('sees two legs in one row of the breadboard', () => {
    const p = circuit({ uno: 'uno', bb: 'breadboard', r: 'resistor' }, ['uno:9 - bb:a5', 'bb:b5 - uno:A0']); p.parts[2].leads = { 1: 'bb:c5', 2: 'bb:e5' }
    const f = inspect(p, PARTS); expect(f.map(x => x.kind)).toEqual(['same-row']); expect(f[0].explain).toContain('same row')
  })
})
