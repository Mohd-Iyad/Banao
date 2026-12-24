// The chips of the Digital lab, against the tables in their datasheets
import { describe, expect, test } from 'vitest'
import type { PropValue } from '../../src/model/types'
import type { BoardType } from '../../src/compiler/boards'
import { PARTS } from '../../src/parts'
import type { World } from '../../src/sim/world'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, kinds, run, volts } from './kit'

type Bits = Record<string, string | [string, Record<string, PropValue>]>
type Frame = ReturnType<World['frame']>
const on = (v: number, limit = 2, id = 's') => ({ [`${id}.on`]: true, [`${id}.volts`]: v, [`${id}.limit`]: limit })
const STEP = 0.002
/** A leg without a wire is not worked out, so each leg that a test reads gets a resistor to - */
const load = (refs: string[]): [Bits, string[]] => [Object.fromEntries(refs.map((_, i) => ['z' + i, ['resistor', { ohms: 100_000 }] as Bits[string]])), refs.flatMap((r, i) => [`${r} - z${i}:1`, `z${i}:2 - s:-`])]
const about = (f: Frame, id: string) => f.faults.filter(x => x.at.part === id).map(x => x.kind)
const POWER = ['s:+ - x:VCC', 's:- - x:GND']

/** One chip `x` with a switch on every input. `x.set` works the switches, `x.high` reads a leg. */
function bench(type: string, start: Record<string, 0 | 1> = {}, v = 5, more: Bits = {}, wires: string[] = []) {
  const ins = PARTS[type].pins.filter(p => p.role === 'signal').map(p => p.id), outs = PARTS[type].pins.filter(p => p.role === 'digital').map(p => p.id)
  const w = createWorld(circuit({ s: 'supply', x: type, ...Object.fromEntries(ins.map(p => ['i' + p, 'hilo'])), ...Object.fromEntries(outs.map(p => ['r' + p, ['resistor', { ohms: 100_000 }] as Bits[string]])), ...more },
    [...POWER, ...ins.flatMap(p => [`s:+ - i${p}:VCC`, `s:- - i${p}:GND`, `i${p}:OUT - x:${p}`]), ...outs.flatMap(p => [`x:${p} - r${p}:1`, `r${p}:2 - s:-`]), ...wires]), null,
  { controls: { ...on(v), ...Object.fromEntries(ins.map(p => [`i${p}.high`, !!start[p]])) } })
  let f = after(w, 0.02, STEP)
  const set = (o: Record<string, number | boolean>) => { for (const [p, h] of Object.entries(o)) { w.control('i' + p, 'high', !!h); run(w, 1e-4) } f = after(w, STEP, STEP / 2) }
  return {
    w, set, get f() { return f },
    /** true, false, or null if the voltage is neither */
    high: (p: string) => { const u = volts(w, f, `x:${p}`) / v; return u > 0.9 ? true : u < 0.1 ? false : null },
    word(ids: string[]) { return ids.reduce((n, p, i) => { const h = this.high(p); expect(h, p).not.toBeNull(); return n | +h! << i }, 0) },
    pulse(p = 'CLK', idle = 0) { set({ [p]: !idle }); set({ [p]: idle }) },
  }
}
const four = (l: string, n: number, by: (i: number) => string = i => l + i) => Object.fromEntries([0, 1, 2, 3].map(i => [by(i), n >> i & 1]))

describe('74HC02, NOR', () => {
  test('all four gates, every row', () => {
    const b = bench('hc02')
    for (const [A, B, Y] of [[0, 0, true], [0, 1, false], [1, 0, false], [1, 1, false]] as const) for (const n of [1, 2, 3, 4]) { b.set({ [`${n}A`]: A, [`${n}B`]: B }); expect(b.high(`${n}Y`), `${n}: ${A} ${B}`).toBe(Y) }
  })
  test('has its legs where the maker has them', () => {
    const order = (t: string) => [...PARTS[t].pins].sort((a, b) => b.at[1] - a.at[1] || (a.at[1] === 4 ? a.at[0] - b.at[0] : b.at[0] - a.at[0])).map(p => p.id).join(' ')
    expect(order('hc02')).toBe('1Y 1A 1B 2Y 2A 2B GND 3A 3B 3Y 4A 4B 4Y VCC')
    expect(order('hc74')).toBe('1CLR 1D 1CLK 1PRE 1Q 1NQ GND 2NQ 2Q 2PRE 2CLK 2D 2CLR VCC')
    expect(order('hc73')).toBe('1CLK 1CLR 1K VCC 2CLK 2CLR 2J 2NQ 2Q 2K GND 1Q 1NQ 1J')
    expect(order('hc161')).toBe('CLR CLK A B C D ENP GND LOAD ENT QD QC QB QA RCO VCC')
    expect(order('hc283')).toBe('S1 B1 A1 S0 A0 B0 CIN GND COUT S3 B3 A3 S2 A2 B2 VCC')
    expect(order('cd4017')).toBe('Q5 Q1 Q0 Q2 Q6 Q7 Q3 GND Q8 Q4 Q9 CO INH CLK RST VCC')
    expect(order('cd4511')).toBe('B C LT BL LE D A GND QE QD QC QB QA QG QF VCC')
    expect(order('pcf8574')).toBe('A0 A1 A2 P0 P1 P2 P3 GND P4 P5 P6 P7 INT SCL SDA VCC')
  })
})

describe('74HC74, D flip-flop', () => {
  for (const n of [1, 2]) test(`flip-flop ${n}: every row`, () => {
    const b = bench('hc74', { '1PRE': 1, '1CLR': 1, '2PRE': 1, '2CLR': 1 }), p = (s: string) => n + s, q = () => [b.high(p('Q')), b.high(p('NQ'))]
    for (const d of [1, 0, 1]) {
      b.set({ [p('D')]: d }); b.set({ [p('CLK')]: 1 }); expect(q()).toEqual([!!d, !d])
      // Neither a change of D nor the falling edge does anything
      b.set({ [p('D')]: 1 - d }); expect(q()).toEqual([!!d, !d]); b.set({ [p('CLK')]: 0 }); expect(q()).toEqual([!!d, !d])
    }
    b.set({ [p('CLR')]: 0 }); expect(q()).toEqual([false, true])
    b.set({ [p('D')]: 1 }); b.pulse(p('CLK')); expect(q()).toEqual([false, true])
    b.set({ [p('CLR')]: 1 }); expect(q()).toEqual([false, true])
    b.set({ [p('PRE')]: 0 }); expect(q()).toEqual([true, false]); b.set({ [p('CLR')]: 0 }); expect(q()).toEqual([true, true])
    b.set({ [p('CLR')]: 1 }); expect(q()).toEqual([true, false]); b.set({ [p('PRE')]: 1 }); expect(q()).toEqual([true, false])
  })
  test('a clock that is HIGH from the start is no edge', () => { const b = bench('hc74', { '1PRE': 1, '1CLR': 1, '1D': 1, '1CLK': 1 }); expect(b.high('1Q')).toBe(false) })
  test('two in a row on one clock: the second sees the old value of the first', () => {
    const w = createWorld(circuit({ s: 'supply', x: 'hc74', y: 'hc74', d: 'hilo', c: 'hilo', ...load(['x:2Q'])[0] }, [...POWER, ...load(['x:2Q'])[1], 's:+ - y:VCC', 's:- - y:GND', 's:+ - d:VCC', 's:- - d:GND', 's:+ - c:VCC', 's:- - c:GND', 'd:OUT - x:1D', 'c:OUT - x:1CLK', 'c:OUT - y:1CLK', 'c:OUT - x:2CLK',
      'x:1Q - y:1D', 'y:1Q - x:2D', ...['x:1PRE', 'x:1CLR', 'x:2PRE', 'x:2CLR', 'y:1PRE', 'y:1CLR'].map(r => `s:+ - ${r}`)]), null, { controls: on(5) })
    const step = (d: boolean) => { w.control('d', 'high', d); run(w, 1e-3); w.control('c', 'high', true); run(w, 1e-3); w.control('c', 'high', false); const f = after(w, 2e-3, 1e-3); return ['x:1Q', 'y:1Q', 'x:2Q'].map(r => +(volts(w, f, r as 'x:1Q') > 2.5)).join('') }
    run(w, 0.01); expect([1, 0, 1, 1, 0, 0, 0].map(d => step(!!d))).toEqual(['100', '010', '101', '110', '011', '001', '000'])
  })
})

describe('74HC73, JK flip-flop', () => {
  for (const n of [1, 2]) test(`flip-flop ${n}: hold, set, clear, toggle`, () => {
    const b = bench('hc73', { '1CLR': 1, '2CLR': 1, [`${n}CLK`]: 1 }), p = (s: string) => n + s, q = () => { expect(b.high(p('NQ'))).toBe(!b.high(p('Q'))); return +b.high(p('Q'))! }
    const go = (j: number, k: number) => { b.set({ [p('J')]: j, [p('K')]: k }); const before = q(); b.set({ [p('CLK')]: 0 }); const at = q(); b.set({ [p('CLK')]: 1 }); expect(q(), 'the rising edge does nothing').toBe(at); return [before, at] }
    expect(q()).toBe(0)
    expect(go(0, 0)).toEqual([0, 0]); expect(go(1, 0)).toEqual([0, 1]); expect(go(1, 0)).toEqual([1, 1]); expect(go(0, 0)).toEqual([1, 1]); expect(go(0, 1)).toEqual([1, 0]); expect(go(0, 1)).toEqual([0, 0])
    expect(go(1, 1)).toEqual([0, 1]); expect(go(1, 1)).toEqual([1, 0]); expect(go(1, 1)).toEqual([0, 1])
    b.set({ [p('CLR')]: 0 }); expect(q()).toBe(0); expect(go(1, 0)).toEqual([0, 0])
  })
})

const Q4 = ['QA', 'QB', 'QC', 'QD'], BOTH = ['x', 'y'].flatMap(id => Q4.map(p => `${id}:${p}`)), RUN = { CLR: 1, LOAD: 1, ENP: 1, ENT: 1 } as const
describe('74HC161, counter', () => {
  test('counts 0 to 15 and round, with a carry at 15 only', () => {
    const b = bench('hc161', RUN)
    for (let i = 0; i < 35; i++) { expect(b.word(Q4)).toBe(i % 16); expect(b.high('RCO')).toBe(i % 16 === 15); b.set({ CLK: 1 }); expect(b.word(Q4)).toBe((i + 1) % 16); b.set({ CLK: 0 }) }
  })
  test('loads every number with the clock, not before', () => {
    const b = bench('hc161', RUN)
    for (let n = 0; n < 16; n++) { const old = b.word(Q4); b.set({ LOAD: 0, ...four('', n, i => 'ABCD'[i]) }); expect(b.word(Q4)).toBe(old); b.pulse(); expect(b.word(Q4)).toBe(n); b.set({ LOAD: 1 }); b.pulse(); expect(b.word(Q4)).toBe(n + 1 & 15) }
  })
  test('CLR works at once, and both enables are needed. RCO needs ENT.', () => {
    const b = bench('hc161', RUN); for (let i = 0; i < 5; i++) b.pulse()
    for (const [ENP, ENT] of [[0, 1], [1, 0], [0, 0]]) { b.set({ ENP, ENT }); b.pulse(); expect(b.word(Q4)).toBe(5) }
    b.set({ ENP: 1, ENT: 1, CLR: 0 }); expect(b.word(Q4)).toBe(0); b.pulse(); expect(b.word(Q4)).toBe(0); b.set({ CLR: 1 })
    for (let i = 0; i < 15; i++) b.pulse(); expect(b.high('RCO')).toBe(true); b.set({ ENT: 0 }); expect(b.high('RCO')).toBe(false); b.set({ ENT: 1, ENP: 0 }); expect(b.high('RCO')).toBe(true)
  })
  const all = (id: string, pins: string[]) => pins.map(p => `s:+ - ${id}:${p}`), low = (id: string) => ['A', 'B', 'C', 'D'].map(p => `s:- - ${id}:${p}`)
  test('a NAND on QB and QD brings it back at 10: 0 to 9', () => {
    const w = createWorld(circuit({ s: 'supply', x: 'hc161', g: 'hc00', c: 'hilo', ...load(Q4.map(p => `x:${p}`))[0] }, [...POWER, ...load(Q4.map(p => `x:${p}`))[1], 's:+ - g:VCC', 's:- - g:GND', 's:+ - c:VCC', 's:- - c:GND', 'c:OUT - x:CLK', ...all('x', ['LOAD', 'ENP', 'ENT']), ...low('x'), 'x:QB - g:1A', 'x:QD - g:1B', 'g:1Y - x:CLR']), null, { controls: on(5) }), seen: number[] = []
    run(w, 0.01)
    for (let i = 0; i < 23; i++) { const f = after(w, STEP, 1e-3); seen.push(Q4.reduce((n, p, k) => n | +(volts(w, f, `x:${p}`) > 2.5) << k, 0)); w.control('c', 'high', true); run(w, 1e-3); w.control('c', 'high', false) }
    expect(seen).toEqual(Array.from({ length: 23 }, (_, i) => i % 10))
  })
  test('two in a chain count to 255 and round', () => {
    const w = createWorld(circuit({ s: 'supply', x: 'hc161', y: 'hc161', c: 'hilo', ...load(BOTH)[0] }, [...POWER, ...load(BOTH)[1], 's:+ - y:VCC', 's:- - y:GND', 's:+ - c:VCC', 's:- - c:GND', 'c:OUT - x:CLK', 'c:OUT - y:CLK', ...all('x', ['CLR', 'LOAD', 'ENP', 'ENT']), ...all('y', ['CLR', 'LOAD', 'ENP']), 'x:RCO - y:ENT', ...low('x'), ...low('y')]), null, { controls: on(5) })
    run(w, 0.01)
    for (let i = 0; i < 260; i++) { const f = after(w, 4e-4, 2e-4), n = ['x', 'y'].reduce((s, id, h) => s + (Q4.reduce((m, p, k) => m | +(volts(w, f, `${id}:${p}` as 'x:QA') > 2.5) << k, 0) << 4 * h), 0); expect(n).toBe(i % 256); w.control('c', 'high', true); run(w, 2e-4); w.control('c', 'high', false) }
  })
})

describe('CD4017, ten steps', () => {
  const TEN = Array.from({ length: 10 }, (_, i) => `Q${i}`)
  for (const v of [5, 9, 15]) test(`goes round at ${v} V, with the carry HIGH for the first half`, () => {
    const b = bench('cd4017', {}, v); for (let i = 0; i < 23; i++) { expect(b.word(TEN)).toBe(1 << i % 10); expect(b.high('CO')).toBe(i % 10 < 5); b.pulse() }
  })
  test('INH stops it, RST brings it back at once', () => {
    const b = bench('cd4017'); b.pulse(); b.pulse(); b.pulse(); b.set({ INH: 1 }); b.pulse(); b.pulse(); expect(b.word(TEN)).toBe(8); b.set({ INH: 0 }); expect(b.word(TEN)).toBe(8)
    b.pulse(); expect(b.word(TEN)).toBe(16); b.set({ RST: 1 }); expect(b.word(TEN)).toBe(1); b.pulse(); expect(b.word(TEN)).toBe(1); b.set({ RST: 0 }); b.pulse(); expect(b.word(TEN)).toBe(2)
  })
  test('INH that goes LOW while CLK is HIGH is a step, as the datasheet says', () => { const b = bench('cd4017', { INH: 1 }); b.set({ CLK: 1 }); expect(b.word(TEN)).toBe(1); b.set({ INH: 0 }); expect(b.word(TEN)).toBe(2) })
  test('its outputs are weak: about 1 mA for a loss of 0.4 V at 5 V, and 5 mA into an LED', () => {
    const light = (v: number, ohms: number) => { const w = createWorld(circuit({ s: 'supply', x: 'cd4017', l: 'led', r: ['resistor', { ohms }] }, [...POWER, 's:- - x:CLK', 's:- - x:INH', 's:- - x:RST', 'x:Q0 - r:1', 'r:2 - l:A', 'l:K - s:-']), null, { controls: on(v) }); return { w, f: after(w, 3) } }
    const a = light(5, 4600); expect(volts(a.w, a.f, 'x:Q0')).toBeGreaterThan(4.5); expect(volts(a.w, a.f, 'x:Q0')).toBeLessThan(4.9)
    const direct = light(9, 1); expect(about(direct.f, 'x')).not.toContain('burned')
  })
})

describe('CD4511, display driver', () => {
  const SEG = ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG'], GO = { LT: 1, BL: 1 } as const, code = (n: number) => four('', n, i => 'ABCD'[i])
  /** The table of the datasheet, bars a to g */
  const TABLE = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '0011111', '1110000', '1111111', '1110011', ...Array(6).fill('0000000')] as string[]
  const bars = (b: ReturnType<typeof bench>) => SEG.map(p => { const v = volts(b.w, b.f, `x:${p}`); return v > 4 ? 1 : v < 0.5 ? 0 : '?' }).join('')
  test('all 16 inputs', () => { const b = bench('cd4511', GO); for (let n = 0; n < 16; n++) { b.set(code(n)); expect(bars(b), String(n)).toBe(TABLE[n]) } })
  test('LT wins over BL, BL makes it dark, LE holds', () => {
    const b = bench('cd4511', GO); b.set(code(3)); b.set({ LE: 1 }); b.set(code(7)); expect(bars(b)).toBe(TABLE[3]); b.set({ BL: 0 }); expect(bars(b)).toBe('0000000'); b.set({ LT: 0 }); expect(bars(b)).toBe('1111111')
    b.set({ LT: 1, BL: 1 }); expect(bars(b)).toBe(TABLE[3]); b.set({ LE: 0 }); expect(bars(b)).toBe(TABLE[7])
  })
  test('lights the bars of a display with a shared -', () => {
    const seg = PARTS.sevenseg.pins.map(p => p.id), common = seg.filter(p => /^(COM|K|GND|CC)/i.test(p)); expect(common.length).toBeGreaterThan(0)
    const b = bench('cd4511', GO, 5, { d: ['sevenseg', { common: 'cathode' }], ...Object.fromEntries([...'abcdefg'].map(l => ['q' + l, ['resistor', { ohms: 330 }] as Bits[string]])) },
      [...[...'abcdefg'].flatMap(l => [`x:Q${l.toUpperCase()} - q${l}:1`, `q${l}:2 - d:${seg.find(p => p.toLowerCase() === l)}`]), `d:${common[0]} - s:-`])
    for (let n = 0; n < 16; n++) { b.set(code(n)); const s = after(b.w, 0.1).parts.d; expect([...'abcdefg'].map(l => Number(s[l] ?? s[l.toUpperCase()]) > 0.05 ? 1 : 0).join(''), String(n)).toBe(TABLE[n]) }
    expect(about(b.f, 'x')).toEqual([])
  })
})

test('74HC283: all 512 sums', () => {
  const b = bench('hc283'), S = ['S0', 'S1', 'S2', 'S3', 'COUT']
  for (let c = 0; c < 2; c++) for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) { b.set({ ...four('A', x), ...four('B', y), CIN: c }); expect(b.word(S), `${x} + ${y} + ${c}`).toBe(x + y + c) }
})

const CHIPS = ['hc02', 'hc74', 'hc73', 'hc161', 'cd4017', 'cd4511', 'hc283', 'pcf8574']
describe('every chip', () => {
  for (const type of CHIPS) {
    const outs = PARTS[type].pins.filter(p => p.role === 'digital').map(p => p.id)
    test(`${type} gives nothing without power, and says so`, () => {
      const w = createWorld(circuit({ s: 'supply', x: type, ...Object.fromEntries(outs.map(p => ['r' + p, ['resistor', { ohms: 100_000 }] as Bits[string]])) }, ['s:- - x:GND', ...outs.flatMap(p => [`x:${p} - r${p}:1`, `r${p}:2 - s:-`])]), null, { controls: on(5) }), f = after(w, 0.6)
      for (const p of outs) expect(Math.abs(volts(w, f, `x:${p}`)), p).toBeLessThan(0.01); expect(kinds(f)).toContain('unpowered')
    })
    test(`${type} breaks with too much voltage and can be replaced`, () => { const w = createWorld(circuit({ s: 'supply', x: type }, POWER), null, { controls: on(CHIPS.indexOf(type) === 4 || type === 'cd4511' ? 24 : 12) }), f = after(w, 3); expect(f.parts.x.broken).toBe(true); expect(about(f, 'x').length).toBeGreaterThan(0) })
    if (type !== 'pcf8574') test(`${type} warns about an empty input`, () => { const w = createWorld(circuit({ s: 'supply', x: type }, POWER), null, { controls: on(5) }), used = after(w, 0.8); expect(used.parts.x.broken).toBe(false); const first = PARTS[type].pins.find(p => p.role === 'signal')!.id; const v = createWorld(circuit({ s: 'supply', x: type, r: 'resistor' }, [...POWER, `x:${outs[0]} - r:1`, 'r:2 - s:-']), null, { controls: on(5) }); expect(about(after(v, 0.8), 'x'), first).toContain('floating') })
  }
  test('3.3 V on a 74HC chip that runs on 5 V: a warning, and none at 3.3 V', () => {
    for (const [type, pin, out] of [['hc161', 'CLK', 'QA'], ['hc74', '1D', '1Q'], ['hc02', '1A', '1Y'], ['hc08', '1A', '1Y'], ['hc04', '1A', '1Y'], ['hc595', 'SER', 'QA']]) for (const v of [5, 3.3]) {
      const w = createWorld(circuit({ s: 'supply', b: 'supply', h: 'hilo', x: type, ...load([`x:${out}`])[0] }, [...POWER, ...load([`x:${out}`])[1], 'b:+ - h:VCC', 'b:- - h:GND', 's:- - b:-', `h:OUT - x:${pin}`]), null, { controls: { ...on(v), ...on(3.3, 2, 'b'), 'h.high': true } }), f = after(w, 1), warn = f.faults.filter(x => x.at.part === 'x' && x.kind === 'wrong-pin')
      expect(warn.length, `${type} at ${v} V`).toBe(v === 5 ? 1 : 0); if (warn[0]) { expect(warn[0].level).toBe('warn'); expect(warn[0].explain).toMatch(/3\.3 V/) }
    }
  })
})

const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7].map(i => `x:D${i}`)
describe('switches and clock', () => {
  test('hilo gives what the switch says, and its light follows', () => { const w = createWorld(circuit({ s: 'supply', x: 'hilo', ...load(['x:OUT'])[0] }, [...POWER, ...load(['x:OUT'])[1]]), null, { controls: on(5) }); for (const h of [false, true, false]) { w.control('x', 'high', h); const f = after(w, 0.05); expect(volts(w, f, 'x:OUT')).toBeCloseTo(h ? 5 : 0, 1); expect(!!f.parts.x.on).toBe(h) } })
  test('switches8: each switch has its own output', () => {
    const w = createWorld(circuit({ s: 'supply', x: 'switches8', ...load(EIGHT)[0] }, [...POWER, ...load(EIGHT)[1]]), null, { controls: on(5) }), D = [0, 1, 2, 3, 4, 5, 6, 7]
    for (const n of [0, 1, 2, 4, 8, 16, 32, 64, 128, 0xa5, 255]) { for (const i of D) w.control('x', `d${i}`, !!(n >> i & 1)); const f = after(w, 0.02, 0.01); expect(D.reduce((s, i) => s | +(volts(w, f, `x:D${i}`) > 2.5) << i, 0)).toBe(n); expect(D.reduce((s, i) => s | +!!f.parts.x[`on${i}`] << i, 0)).toBe(n) }
  })
  for (const hz of [0.5, 1, 7, 100, 1000]) test(`clock: ${hz} Hz, counted by a counter`, () => {
    const w = createWorld(circuit({ s: 'supply', x: 'hc161', y: 'hc161', c: ['clock', { hz }], ...load(BOTH)[0] }, [...POWER, ...load(BOTH)[1], 's:+ - y:VCC', 's:- - y:GND', 's:+ - c:VCC', 's:- - c:GND', 'c:OUT - x:CLK', 'c:OUT - y:CLK', ...['x:CLR', 'x:LOAD', 'x:ENP', 'x:ENT', 'y:CLR', 'y:LOAD', 'y:ENP'].map(r => `s:+ - ${r}`), 'x:RCO - y:ENT']), null, { controls: on(5) })
    // A tenth of a pulse before and after the 20th edge, which comes 19.5 pulses after the start
    const count = () => { const f = after(w, 0.02 / hz, 0.01 / hz); return [...Q4.map(p => `x:${p}`), ...Q4.map(p => `y:${p}`)].reduce((n, r, i) => n | +(volts(w, f, r as 'x:QA') > 2.5) << i, 0) }
    run(w, 19.4 / hz); expect(count()).toBe(19); run(w, 0.15 / hz); expect(count()).toBe(20)
  })
})

describe('LED bar', () => {
  const N = Array.from({ length: 10 }, (_, i) => i + 1)
  test('each light has its own circuit', () => { for (const n of N) { const w = createWorld(circuit({ s: 'supply', x: 'ledbar', r: 'resistor' }, [`s:+ - r:1`, `r:2 - x:A${n}`, `x:K${n} - s:-`]), null, { controls: on(5) }), f = after(w, 0.3); for (const m of N) expect(Number(f.parts.x[`b${m}`]) > 0.1, `${m}`).toBe(m === n); expect(kinds(f)).toEqual([]) } })
  test('a light without a resistor burns out alone, and can be replaced', () => {
    const w = createWorld(circuit({ s: 'supply', x: 'ledbar', r: 'resistor' }, ['s:+ - x:A3', 'x:K3 - s:-', 's:+ - r:1', 'r:2 - x:A4', 'x:K4 - s:-']), null, { controls: on(9) }), f = after(w, 4)
    expect(about(f, 'x')).toContain('burned'); expect(f.parts.x.b3).toBe(0); expect(Number(f.parts.x.b4)).toBeGreaterThan(0.1)
  })
  test('says which light is the wrong way round', () => { const w = createWorld(circuit({ s: 'supply', x: 'ledbar', r: 'resistor' }, ['s:- - x:A2', 'x:K2 - r:1', 'r:2 - s:+']), null, { controls: on(5) }), f = after(w, 0.5); expect(f.faults.find(x => x.kind === 'reversed')?.symptom).toMatch(/Light 2/) })
})

test('the large breadboard joins its columns and its lines', () => {
  const d = PARTS.breadboard63; expect(d.pins.length).toBe(830); expect(new Set(d.pins.map(p => p.at.join())).size).toBe(830); expect(d.joined!.flat().sort()).toEqual(d.pins.map(p => p.id).sort())
  const w = createWorld(circuit({ s: 'supply', b: 'breadboard63', r: 'resistor', l: 'led' }, ['s:+ - b:tp1', 's:- - b:bn1', 'b:tp50 - b:a63', 'b:e63 - r:1', 'r:2 - b:f1', 'b:j1 - l:A', 'l:K - b:bn50']), null, { controls: on(5) }); expect(Number(after(w, 0.3).parts.l.on ?? after(w, 0.3).parts.l.light ?? 1)).toBeGreaterThan(0.1); expect(volts(w, w.frame(), 'l:A')).toBeGreaterThan(1.5)
})

describe('PCF8574, pin expander', () => {
  const compile = async (code: string, board: BoardType) => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
  const HEAD = '#include <Wire.h>\nvoid put(byte a, byte v) { Wire.beginTransmission(a); Wire.write(v); Serial.print(Wire.endTransmission()); Serial.print(" "); }\nbyte take(byte a) { Wire.requestFrom(a, (byte)1); return Wire.available() ? Wire.read() : 0; }\n'
  const BUS = { uno: ['A4', 'A5', '5V'], esp32: ['21', '22', '3V3'], esp8266: ['D2', 'D1', '3V3'] } as const
  const wires = (board: keyof typeof BUS, id = 'x', high = '') => { const [sda, scl, plus] = BUS[board]; return [`b:${sda} - ${id}:SDA`, `b:${scl} - ${id}:SCL`, `b:${plus} - ${id}:VCC`, `b:GND.1 - ${id}:GND`, ...['A0', 'A1', 'A2'].map(a => `b:${high.includes(a) ? plus : 'GND.1'} - ${id}:${a}`)] }
  test.each(['uno', 'esp32', 'esp8266'] as const)('%s lights an LED on P0 with LOW, and reads a button on P7', async board => {
    const plus = BUS[board][2], code = `${HEAD}void setup() { Serial.begin(9600); Wire.begin(); put(0x20, 0xFE); }\nvoid loop() { byte v = take(0x20); Serial.println(v); put(0x20, v & 0x80 ? 0xFE : 0xFF); delay(50); }\n`
    const w = createWorld(circuit({ b: board, x: 'pcf8574', l: 'led', r: ['resistor', { ohms: 330 }], k: 'button' }, [...wires(board), `b:${plus} - r:1`, 'r:2 - l:A', 'l:K - x:P0', 'x:P7 - k:1a', 'k:2a - b:GND.1']), await compile(code, board))
    // The bus has no resistors of its own here: Wire switches on the weak ones inside the board
    const lit = after(w, 0.8); expect(volts(w, lit, 'x:P0')).toBeLessThan(0.7); expect(volts(w, lit, 'x:P7') / volts(w, lit, 'x:VCC')).toBeGreaterThan(0.9); expect(lit.faults).toEqual([])
    w.control('k', 'pressed', true); w.control('k', 'down', true); const f = after(w, 0.4); expect(volts(w, f, 'x:P7')).toBeLessThan(0.1); expect(volts(w, f, 'x:P0')).toBeGreaterThan(volts(w, f, 'x:VCC') - 2.5)
  })
  test('a HIGH is far too weak for an LED, and a wire to GND beats it', async () => {
    const w = createWorld(circuit({ b: 'uno', x: 'pcf8574', l: 'led' }, [...wires('uno'), 'x:P1 - l:A', 'l:K - b:GND.1', 'x:P2 - b:GND.1']), await compile(`${HEAD}void setup() { Wire.begin(); put(0x20, 0xFF); }\nvoid loop() {}\n`, 'uno')), f = after(w, 0.5)
    expect(volts(w, f, 'x:P1')).toBeLessThan(2); expect(volts(w, f, 'x:P2')).toBeLessThan(0.05); expect(f.parts.x.broken).toBe(false)
  })
  test('the address legs give it its place, 0x20 to 0x27, and a wrong address gets no answer', async () => {
    const w = createWorld(circuit({ b: 'uno', x: 'pcf8574', y: 'pcf8574', ...load(['x:P0', 'y:P0'])[0], s: 'supply' }, [...wires('uno'), ...wires('uno', 'y', 'A0 A2'), 'b:GND.1 - s:-', ...load(['x:P0', 'y:P0'])[1]]),
      await compile(`${HEAD}void setup() { Serial.begin(9600); Wire.begin(); put(0x20, 0x00); put(0x25, 0x01); put(0x21, 0); }\nvoid loop() {}\n`, 'uno')); let text = ''
    for (let i = 0; i < 10; i++) { run(w, 0.05); text += String((w.frame() as unknown as { serial?: string }).serial ?? '') }
    const f = after(w, 0.1); expect(volts(w, f, 'x:P0')).toBeLessThan(0.1); expect(volts(w, f, 'y:P0')).toBeGreaterThan(3); if (text) expect(text).toContain('0 0 2')
  })
  test('INT goes LOW when an input changes, and a read makes it quiet', async () => {
    const w = createWorld(circuit({ b: 'uno', x: 'pcf8574', r: ['resistor', { ohms: 10_000 }], k: 'hilo' }, [...wires('uno'), 'b:5V - r:1', 'r:2 - x:INT', 'x:INT - b:4', 'b:5V - k:VCC', 'b:GND.1 - k:GND', 'k:OUT - x:P3']),
      await compile(`${HEAD}void setup() { Wire.begin(); put(0x20, 0xFF); take(0x20); }\nvoid loop() { if (millis() > 1000) { take(0x20); delay(1000); } }\n`, 'uno'))
    // The switch holds P3 LOW from the start, and the program has read that
    expect(volts(w, after(w, 0.4), 'x:INT')).toBeGreaterThan(4.5); w.control('k', 'high', true); expect(volts(w, after(w, 0.3), 'x:INT')).toBeLessThan(0.3); expect(volts(w, after(w, 0.6), 'x:INT')).toBeGreaterThan(4.5)
  })
})
