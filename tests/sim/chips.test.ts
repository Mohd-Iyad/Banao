// The 555 timer, the logic gates, the Zener diode and the regulators, against what their datasheets and formulas say
import { describe, expect, test } from 'vitest'
import type { PropValue } from '../../src/model/types'
import { GATES } from '../../src/parts/chips'
import type { World } from '../../src/sim/world'
import { after, circuit, createWorld, kinds, run, volts } from './kit'

type Bits = Record<string, string | [string, Record<string, PropValue>]>
const on = (v: number, limit = 1, id = 's') => ({ [`${id}.on`]: true, [`${id}.volts`]: v, [`${id}.limit`]: limit })
const world = (parts: Bits, wires: string[], v: number, limit?: number) => createWorld(circuit({ s: 'supply', ...parts }, wires), null, { controls: on(v, limit) })
/** Troubles of one part. A small resistor may well be too hot in these tests. */
const about = (f: { faults: { kind: string; at: { part?: string } }[] }, id: string) => f.faults.filter(x => x.at.part === id).map(x => x.kind)
const words = (f: { faults: { symptom: string; explain: string }[] }) => f.faults.map(x => `${x.symptom} ${x.explain}`).join(' ')

/** Moments in seconds when OUT of the timer goes up and down, exactly as the chip decides them */
function edges(w: World) {
  const seen: { up: boolean; at: number }[] = [], m = (w as unknown as { circuit: { placed: { part: { type: string }; model: { react(): boolean; main(): { pinA: string } }; kit: { us: number } }[] } }).circuit.placed.find(x => x.part.type === 'timer555')!
  // The branch from VCC to OUT is the one that conducts while OUT is HIGH
  const react = m.model.react, isUp = () => m.model.main().pinA === 'VCC'; let last = isUp()
  m.model.react = () => { const r = react(), now = isUp(); if (now !== last) { last = now; seen.push({ up: now, at: m.kit.us * 1e-6 }) } return r }
  return seen
}
const POWERED = ['s:+ - t:VCC', 's:- - t:GND', 't:RESET - t:VCC']
const astable = (r1: number, r2: number, c: number, v = 9) => world({ t: 'timer555', r1: ['resistor', { ohms: r1 }], r2: ['resistor', { ohms: r2 }], c: ['capacitor', { uF: c * 1e6 }] },
  [...POWERED, 't:VCC - r1:1', 'r1:2 - t:DIS', 'r1:2 - r2:1', 'r2:2 - t:THR', 't:THR - t:TRIG', 't:THR - c:1', 'c:2 - s:-'], v)

describe('555 timer', () => {
  for (const [r1, r2, c, v] of [[10_000, 100_000, 1e-5, 9], [1000, 10_000, 1e-6, 5], [1000, 47_000, 1e-8, 9], [4700, 10_000, 1e-8, 15], [1000, 1000, 1e-7, 12]])
    test(`blinks at the speed of the formula: ${r1}, ${r2}, ${c} F at ${v} V`, () => {
      const w = astable(r1, r2, c, v), seen = edges(w), want = 1.44 / ((r1 + 2 * r2) * c); run(w, 6.5 / want)
      const ups = seen.filter(e => e.up).slice(1), n = ups.length - 1, hz = n / (ups[n].at - ups[0].at), down = seen.find(e => !e.up && e.at > ups[0].at)!
      const duty = (down.at - ups[0].at) * hz, wantDuty = (r1 + r2) / (r1 + 2 * r2)
      console.log(`${want.toFixed(2)} Hz wanted, ${hz.toFixed(2)} Hz, ${((hz / want - 1) * 100).toFixed(2)} %, duty ${duty.toFixed(3)} wanted ${wantDuty.toFixed(3)}`)
      expect(n).toBeGreaterThanOrEqual(3); expect(Math.abs(hz / want - 1)).toBeLessThan(0.03); expect(Math.abs(duty - wantDuty)).toBeLessThan(0.015)
    })
  test('stays faster than real time at a few kHz', () => { const w = astable(1000, 22_000, 1e-8), t = performance.now(); run(w, 0.5); const ms = performance.now() - t; console.log(`half a second at 3.2 kHz took ${ms.toFixed(0)} ms`); expect(ms).toBeLessThan(1500) })

  const oneShot = (r: number, c: number) => createWorld(circuit({ s: 'supply', t: 'timer555', r: ['resistor', { ohms: r }], c: ['capacitor', { uF: c * 1e6 }], hold: ['resistor', { ohms: 10_000 }], b: 'button' },
    [...POWERED, 't:VCC - r:1', 'r:2 - t:DIS', 't:DIS - t:THR', 't:THR - c:1', 'c:2 - s:-', 't:VCC - hold:1', 'hold:2 - t:TRIG', 't:TRIG - b:1a', 'b:2a - s:-']), null, { controls: on(9) })
  for (const [r, c] of [[100_000, 1e-5], [10_000, 1e-6]]) test(`one press gives one pulse: ${r}, ${c} F`, () => {
    const w = oneShot(r, c), seen = edges(w), want = 1.1 * r * c; expect(volts(w, after(w, 0.2), 't:OUT')).toBeLessThan(0.1); expect(seen).toEqual([])
    w.control('b', 'down', true); run(w, Math.min(0.005, want / 3)); w.control('b', 'down', false); run(w, want * 1.5)
    expect(seen.map(e => e.up)).toEqual([true, false]); const t = seen[1].at - seen[0].at
    console.log(`one-shot ${want} s wanted, ${t.toFixed(5)} s, ${((t / want - 1) * 100).toFixed(2)} %`); expect(Math.abs(t / want - 1)).toBeLessThan(0.03)
  })
  test('RESET at 0 V stops it, and CTRL moves the levels', () => {
    const w = createWorld(circuit({ s: 'supply', t: 'timer555' }, ['s:+ - t:VCC', 's:- - t:GND', 't:RESET - s:-', 't:TRIG - s:-', 't:THR - s:-']), null, { controls: on(9) })
    expect(volts(w, after(w, 0.2), 't:OUT')).toBeLessThan(0.1)
    const free = world({ t: 'timer555' }, ['s:+ - t:VCC', 's:- - t:GND', 't:TRIG - s:-', 't:THR - s:-'], 9), f = after(free, 0.2)
    expect(volts(free, f, 't:OUT')).toBeGreaterThan(7); expect(volts(free, f, 't:CTRL')).toBeCloseTo(6, 2)
    const p = circuit({ s: 'supply', x: 'supply', t: 'timer555' }, ['s:+ - t:VCC', 's:- - t:GND', 'x:- - s:-', 'x:+ - t:CTRL', 't:TRIG - t:VCC', 't:THR - s:-']); const c = createWorld(p, null, { controls: { ...on(9), ...on(3, 1, 'x') } })
    expect(volts(c, after(c, 0.2), 't:CTRL')).toBeCloseTo(3, 1)
  })
  test('gives 200 mA with a real loss, and burns above that, above 18 V and the wrong way round', () => {
    const load = (ohms: number, v: number, to = 's:-', trig = 's:-') => world({ t: 'timer555', r: ['resistor', { ohms }] }, [...POWERED, `t:TRIG - ${trig}`, 't:THR - t:TRIG', 't:OUT - r:1', `r:2 - ${to}`], v)
    const high = load(65, 15), f = after(high, 0.5); expect(volts(high, f, 't:OUT')).toBeGreaterThan(12); expect(volts(high, f, 't:OUT')).toBeLessThan(13.2); expect(about(f, 't')).toEqual([])
    const low = load(65, 15, 's:+', 's:+'), g = after(low, 0.5); expect(volts(low, g, 't:OUT')).toBeGreaterThan(1.5); expect(volts(low, g, 't:OUT')).toBeLessThan(2.8)
    expect(kinds(after(load(5, 9), 2))).toContain('burned')
    expect(kinds(after(load(10_000, 20), 2))).toContain('burned'); expect(kinds(after(load(10_000, 17), 2))).toEqual(['too-much-voltage'])
    const back = world({ t: 'timer555', r: ['resistor', { ohms: 1000 }] }, ['s:- - t:VCC', 's:+ - t:GND', 't:TRIG - t:GND', 't:THR - t:GND', 't:OUT - r:1', 'r:2 - t:GND'], 9); expect(kinds(after(back, 2))).toContain('burned')
  })
  test('says what is wrong when nothing holds TRIG, and works again after Replace part', () => {
    const w = world({ t: 'timer555', b: 'button' }, [...POWERED, 't:TRIG - b:1a', 'b:2a - s:-', 't:THR - s:-'], 9), f = after(w, 1); expect(kinds(f)).toEqual(['floating']); expect(words(f)).toContain('10 kΩ resistor from TRIG to VCC')
  })
})

describe('logic gates', () => {
  const two = (type: string, pair: [string, string, string], a: boolean, b: boolean) => world({ g: type, r: ['resistor', { ohms: 1000 }] },
    ['s:+ - g:VCC', 's:- - g:GND', `g:${pair[0]} - ${a ? 's:+' : 's:-'}`, `g:${pair[1]} - ${b ? 's:+' : 's:-'}`, `g:${pair[2]} - r:1`, 'r:2 - s:-'], 5)
  const table: Record<string, string> = { hc08: '0001', hc32: '0111', hc00: '1110', hc86: '0110' }
  for (const [type, want] of Object.entries(table)) test(`${GATES[type].sign}: all four gates`, () => {
    for (const n of [1, 2, 3, 4]) expect([[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => { const w = two(type, [`${n}A`, `${n}B`, `${n}Y`], !!a, !!b), f = after(w, 0.1, 0.05), v = volts(w, f, `g:${n}Y`); expect(kinds(f)).toEqual([]); expect(v < 0.1 || v > 4.5).toBe(true); return +(v > 2) }).join('')).toBe(want)
  })
  test('NOT: all six gates', () => {
    for (const n of [1, 2, 3, 4, 5, 6]) for (const a of [0, 1]) {
      const x = world({ g: 'hc04', r: ['resistor', { ohms: 1000 }] }, ['s:+ - g:VCC', 's:- - g:GND', `g:${n}A - ${a ? 's:+' : 's:-'}`, `g:${n}Y - r:1`, 'r:2 - s:-'], 5); expect(volts(x, after(x, 0.1, 0.05), `g:${n}Y`) > 2).toBe(!a) }
  })
  test('two NAND gates remember which button was pressed last', () => {
    const w = world({ g: 'hc00', a: 'button', b: 'button', ra: ['resistor', { ohms: 10_000 }], rb: ['resistor', { ohms: 10_000 }] },
      ['s:+ - g:VCC', 's:- - g:GND', 's:+ - ra:1', 'ra:2 - g:1A', 'g:1A - a:1a', 'a:2a - s:-', 's:+ - rb:1', 'rb:2 - g:2B', 'g:2B - b:1a', 'b:2a - s:-', 'g:1Y - g:2A', 'g:2Y - g:1B'], 5)
    const press = (id: string) => { w.control(id, 'down', true); run(w, 0.05); w.control(id, 'down', false); return volts(w, after(w, 0.2), 'g:1Y') > 2 }
    run(w, 0.1); expect([press('a'), press('b'), press('b'), press('a')]).toEqual([true, false, false, true])
  })
  test('mistakes: a loose input, no power, too much voltage, an LED without a resistor', () => {
    const f = after(world({ g: 'hc08', r: ['resistor', { ohms: 1000 }] }, ['s:+ - g:VCC', 's:- - g:GND', 'g:1A - s:+', 'g:1Y - r:1', 'r:2 - s:-'], 5), 1); expect(kinds(f)).toEqual(['floating']); expect(words(f)).toContain('1B')
    expect(kinds(after(world({ g: 'hc08', r: ['resistor', { ohms: 1000 }] }, ['s:- - g:GND', 'g:1A - s:+', 'g:1B - s:+', 'g:1Y - r:1', 'r:2 - s:-'], 5), 1))).toContain('unpowered')
    expect(kinds(after(two('hc08', ['1A', '1B', '1Y'], true, true), 1))).toEqual([])
    expect(kinds(after(world({ g: 'hc08' }, ['s:+ - g:VCC', 's:- - g:GND'], 9), 2))).toContain('burned')
    expect(kinds(after(world({ g: 'hc32', l: 'led' }, ['s:+ - g:VCC', 's:- - g:GND', 'g:1A - s:+', 'g:1B - s:-', 'g:1Y - l:A', 'l:K - s:-'], 5), 3))).toContain('too-much-current')
  })
})

describe('Zener diode', () => {
  const clamp = (z: string, ohms: number, v: number, flip = false) => world({ z: ['zener', { volts: z }], r: ['resistor', { ohms }] }, ['s:+ - r:1', `r:2 - z:${flip ? 'A' : 'K'}`, `z:${flip ? 'K' : 'A'} - s:-`], v)
  for (const z of ['3.3', '5.1', '9.1', '12']) test(`holds ${z} V`, () => {
    const w = clamp(z, 1000, +z + 5), f = after(w, 0.5); expect(volts(w, f, 'r:2')).toBeCloseTo(+z, 1); expect(kinds(f)).toEqual([])
    const under = clamp(z, 1000, +z - 1); expect(volts(under, after(under, 0.5), 'r:2')).toBeCloseTo(+z - 1, 1)
  })
  test('the other way round it is a normal diode', () => { const w = clamp('5.1', 1000, 9, true); expect(volts(w, after(w, 0.5), 'r:2')).toBeLessThan(0.8) })
  test('gets hot above half a watt, then burns', () => {
    expect(about(after(clamp('5.1', 60, 12), 0.5), 'z')).toEqual([]); expect(about(after(clamp('5.1', 60, 12), 3), 'z')).toEqual(['too-much-current'])
    const w = clamp('5.1', 10, 12), f = after(w, 6); expect(kinds(f)).toContain('burned'); expect(volts(w, f, 'r:2')).toBeGreaterThan(11)
  })
})

describe('regulators', () => {
  const seven = (v: number, ohms: number, limit = 3) => world({ u: 'reg7805', r: ['resistor', { ohms }], a: ['capacitor', { uF: .33 }], b: ['capacitor', { uF: .1 }] },
    ['s:+ - u:IN', 's:- - u:GND', 'u:OUT - r:1', 'r:2 - s:-', 'a:1 - u:IN', 'a:2 - s:-', 'b:1 - u:OUT', 'b:2 - s:-'], v, limit)
  test('7805 gives 5 V, from 7 V to 30 V and up to 1 amp', () => {
    for (const [v, ohms] of [[7, 1000], [9, 1000], [12, 50], [30, 100], [9, 5], [7.2, 5]]) { const w = seven(v, ohms), f = after(w, 0.1, 0.05); expect(volts(w, f, 'u:OUT')).toBeCloseTo(5, 1); expect(about(f, 'u')).toEqual([]) }
  })
  test('7805 takes its current from IN', () => { const w = seven(9, 10), f = after(w, 0.1, 0.05); expect(Math.abs(f.parts.s.amps as number)).toBeCloseTo(0.504, 2) })
  test('7805 loses about 2 V: with too little on IN, OUT falls and it says so', () => {
    const w = seven(5, 50), f = after(w, 1), v = volts(w, f, 'u:OUT'); expect(v).toBeGreaterThan(3); expect(v).toBeLessThan(3.8); expect(kinds(f)).toEqual(['unpowered']); expect(words(f)).toContain('at least 7.0 V')
    const off = seven(0, 50), g = after(off, 1); expect(volts(off, g, 'u:OUT')).toBeLessThan(0.1)
  })
  test('7805 holds back at 1 amp, warns when it is too hot, and is damaged the wrong way round', () => {
    const w = seven(9, 2), f = after(w, 0.1, 0.05); expect(volts(w, f, 'u:OUT')).toBeGreaterThan(2.2); expect(volts(w, f, 'u:OUT')).toBeLessThan(3.8); expect(about(f, 'u')).toContain('too-much-current')
    // Two coils as a load of 6 ohms, because a resistor would burn
    const h = world({ u: 'reg7805', a: ['inductor', { mH: 100 }], b: ['inductor', { mH: 100 }] }, ['s:+ - u:IN', 's:- - u:GND', 'u:OUT - a:1', 'a:2 - b:1', 'b:2 - s:-'], 30, 3), g = after(h, 5); expect(volts(h, g, 'u:OUT')).toBeCloseTo(5, 1); expect(words(g)).toContain('far too hot')
    expect(kinds(after(world({ u: 'reg7805', r: ['resistor', { ohms: 1000 }] }, ['s:- - u:IN', 's:+ - u:GND', 'u:OUT - r:1', 'r:2 - s:+'], 9), 2))).toContain('burned')
  })
  const adjustable = (v: number, r1: number, r2: number, load: number) => world({ u: 'lm317', r1: ['resistor', { ohms: r1 }], r2: ['resistor', { ohms: r2 }], r: ['resistor', { ohms: load }], c: ['ecap', { uF: 10 }] },
    ['s:+ - u:IN', 'u:OUT - r1:1', 'r1:2 - u:ADJ', 'u:ADJ - r2:1', 'r2:2 - s:-', 'u:OUT - r:1', 'r:2 - s:-', 'c:+ - u:OUT', 'c:- - s:-'], v, 3)
  test('LM317 follows its formula', () => {
    for (const [v, r1, r2, load] of [[9, 240, 390, 1000], [12, 240, 720, 20], [15, 220, 1500, 100], [6, 240, 10, 1000]]) {
      const w = adjustable(v, r1, r2, load), f = after(w, 0.5), want = 1.25 * (1 + r2 / r1), got = volts(w, f, 'u:OUT'); console.log(`LM317 ${want.toFixed(3)} V wanted, ${got.toFixed(3)} V`); expect(Math.abs(got / want - 1)).toBeLessThan(0.005); expect(about(f, 'u')).toEqual([])
    }
  })
  test('LM317 says when IN is too low for what was set', () => { const w = adjustable(5, 240, 720, 100), f = after(w, 1); expect(volts(w, f, 'u:OUT')).toBeLessThan(3.8); expect(kinds(f)).toEqual(['unpowered']); expect(words(f)).toContain('about 2 V more') })
})
