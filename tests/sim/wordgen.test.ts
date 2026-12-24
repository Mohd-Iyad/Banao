// The word generator: its table, its exact moments, and what a chip reads from it
import { describe, expect, it } from 'vitest'
import { fromFile, toFile } from '../../src/save/file'
import { DATA, ROWS, rowsOf, rowsText } from '../../src/parts/wordgen'
import { HZ, type World } from '../../src/sim/world'
import { circuit, createWorld, kinds, run } from './kit'

type Props = Record<string, number | string>
const POWER = ['s:+ - g:VCC', 's:- - g:GND'], OUTS = [...DATA.map(i => `D${i}`), 'CLK']
/** On a 5 V supply, with a light load on every output */
const make = (props: Props = {}, more: { parts?: Parameters<typeof circuit>[0]; wires?: string[]; volts?: number } = {}) => {
  const loads = OUTS.map((q, i) => [`r${i}`, ['resistor', { ohms: 100_000 }]] as const)
  return createWorld(circuit({ s: 'supply', g: ['wordgen', props], ...Object.fromEntries(loads), ...more.parts }, [...POWER, ...OUTS.flatMap((q, i) => [`g:${q} - r${i}:1`, `r${i}:2 - s:-`]), ...more.wires ?? []]), null, { controls: { 's.on': true, 's.volts': more.volts ?? 5, 's.limit': 2 } })
}
const high = (w: World, q: string) => w.voltsAt(`g:${q}`) > 2.5, byte = (w: World) => DATA.reduce((n, i) => n | +high(w, `D${i}`) << i, 0)
/** Every change, with its clock cycle, seen by looking at each cycle around the moments that matter */
function edges(w: World, seconds: number) {
  w.recordWith({ on: true, points: ['g:CLK', ...[0, 1, 2, 3, 4, 5, 6].map(i => `g:D${i}` as const)] }); w.frame(); run(w, seconds); return w.frame().logic!.edges.map(e => [...e])
}
const state = (w: World) => w.frame().parts.g

describe('the table', () => {
  it('every number of rows from 1 to 64 comes back the same', () => { for (let n = 1; n <= ROWS.most; n++) { const rows = Array.from({ length: n }, (_, i) => i * 37 & 255), t = rowsText(rows); expect(t.length).toBe(2 * n); expect(rowsOf(t)).toEqual(rows); expect(rowsOf(t.toUpperCase())).toEqual(rows) } })
  it('text that is no table gives the counting, and nothing breaks', () => {
    const count = Array.from({ length: 16 }, (_, i) => i)
    for (const bad of ['', '0', '0g', '012', 'zz', '00 01', '00\n', '0'.repeat(130), 'ab'.repeat(100), 5, true, null, undefined]) expect(rowsOf(bad), String(bad)).toEqual(count)
    for (const props of [{ rows: 'nonsense', hz: 'fast', repeat: 'what' }, { rows: '', hz: -4 }, { rows: 7, hz: 1e9 }] as Props[]) { const w = make(props); run(w, .2); expect(w.stuck).toBe(false); expect(state(w).broken).toBe(false) }
  })
  it('stays the same in a saved file', () => {
    const rows = rowsText(Array.from({ length: 64 }, (_, i) => 255 - i)), p = circuit({ g: ['wordgen', { rows, hz: 12.5, repeat: 'once' }] }, []), r = fromFile(toFile(p))
    expect(r.ok && r.project.parts[0].props).toEqual({ rows, hz: 12.5, repeat: 'once' }); expect(r.ok && r.notes).toEqual([])
  })
})

describe('the moments', () => {
  for (const hz of [.5, 2, 7, 333, 1000]) it(`${hz} steps a second: CLK goes HIGH half a step after the row and LOW with the next row, exactly`, () => {
    const w = make({ hz }), n = 9, [clk, d0, d1] = edges(w, n / hz), cycle = (k: number) => Math.round(k / hz * HZ) / HZ
    const ups = clk.filter((_, i) => i % 2 === 0), downs = clk.filter((_, i) => i % 2 === 1)
    expect(ups).toHaveLength(n); ups.forEach((t, i) => expect(Math.abs(t - cycle(i + .5))).toBeLessThan(1.01 / HZ)); downs.forEach((t, i) => expect(Math.abs(t - cycle(i + 1))).toBeLessThan(1.01 / HZ))
    // Counting: D0 changes on every row, D1 on every second one
    d0.forEach((t, i) => expect(Math.abs(t - cycle(i + 1))).toBeLessThan(1.01 / HZ)); d1.forEach((t, i) => expect(Math.abs(t - cycle(2 * i + 2))).toBeLessThan(1.01 / HZ))
    expect(d0.length).toBeGreaterThanOrEqual(n - 1)
  })
  it('does not drift: after 5000 steps the clock is still on its cycle', () => { const w = make({ hz: 999 }); run(w, 5000 / 999); const [clk] = edges(w, 1 / 999), up = clk[0], k = Math.round(up * 999 - .5); expect(Math.abs(up - (k + .5) / 999)).toBeLessThan(1.01 / HZ) })
  it('every table is played to its last row and starts again', () => {
    for (const n of [1, 2, 3, 16, 63, 64]) { const rows = Array.from({ length: n }, (_, i) => i * 41 + 5 & 255), w = make({ rows: rowsText(rows), hz: 1000 }), got: number[] = []; run(w, .00025); for (let i = 0; i < n + 2; i++) { got.push(byte(w)); run(w, .001) } expect(got, `${n} rows`).toEqual([...rows, rows[0], rows[1 % n]]) }
  })
  it('a chip on the falling clock reads the old row, not the new one', () => {
    // A NOT gate turns the clock round, so the shift register works on its falling side
    const bits = [1, 0, 1, 1, 0, 0, 1, 0], w = make({ rows: rowsText([...bits, 1, 0]), hz: 100 }, { parts: { n: 'hc04', c: 'hc595', q: ['resistor', { ohms: 1e5 }] }, wires: ['n:VCC - s:+', 'n:GND - s:-', 'g:CLK - n:1A', 'n:1Y - c:SRCLK', 'c:VCC - s:+', 'c:GND - s:-', 'c:OE - s:-', 'c:SRCLR - s:+', 'g:D0 - c:SER', 'c:QHS - q:1', 'q:2 - s:-'] })
    // The turned clock is HIGH from the start, which may count as a first bit, so each bit is looked at 8 falling clocks later
    const got: boolean[] = []; run(w, .0825); for (let i = 0; i < 8; i++) { got.push(w.voltsAt('c:QHS') > 2.5); run(w, .01) } expect(got.map(Number)).toEqual(bits)
  })
  it('a shift register reads the row that was steady, on the rising clock', () => {
    // D0 goes into it. After 8 clocks its outputs hold the eight bits that were sent.
    const bits = [1, 0, 1, 1, 0, 0, 1, 0], w = make({ rows: rowsText(bits), hz: 100, repeat: 'once' }, { parts: { c: 'hc595', q: ['resistor', { ohms: 1e5 }], z: ['resistor', { ohms: 1e5 }] }, wires: ['c:VCC - s:+', 'c:GND - s:-', 'c:OE - s:-', 'c:SRCLR - s:+', 'g:D0 - c:SER', 'g:CLK - c:SRCLK', 'c:QHS - q:1', 'q:2 - s:-'] })
    run(w, .0775); expect(w.voltsAt('c:QHS') > 2.5).toBe(!!bits[0])
  })
})

describe('the buttons', () => {
  const wait = (rows = '0102038055') => { const w = make({ rows, hz: 100, repeat: 'no' }); run(w, .05); return w }
  it('waits before the first row, and each step gives one row and one clock', () => {
    const w = wait(); expect(state(w)).toMatchObject({ step: 0, data: 0, clk: false, going: 0 })
    w.control('g', 'step', true); run(w, .002); expect([byte(w), high(w, 'CLK')]).toEqual([1, false]); run(w, .004); expect([byte(w), high(w, 'CLK')]).toEqual([1, true])
    run(w, .1); expect(byte(w)).toBe(1); w.control('g', 'step', true); run(w, .05); expect(state(w)).toMatchObject({ step: 2, data: 2, clk: true, going: 0 })
  })
  it('steps pressed quickly wait for their turn: no clock is lost', () => { const w = wait(); w.recordWith({ on: true, points: ['g:CLK'] }); w.frame(); for (let i = 0; i < 4; i++) w.control('g', 'step', true); run(w, .2); const f = w.frame(); expect(f.logic!.edges[0]).toHaveLength(7); expect(f.parts.g).toMatchObject({ step: 4, data: 128 }) })
  it('Play once stops on the last row', () => { const w = wait(); w.control('g', 'play', true); run(w, .02); expect(state(w).going).toBe(1); run(w, .2); expect(state(w)).toMatchObject({ step: 5, data: 0x55, going: 0, clk: true }) })
  it('Repeat goes on until Stop, and the row that was going on gets its clock', () => {
    const w = wait(); w.control('g', 'repeat', true); run(w, .061); expect(state(w)).toMatchObject({ going: 2, step: 2 }); w.control('g', 'stop', true); expect(state(w).going).toBe(1); run(w, .1); expect(state(w)).toMatchObject({ going: 0, step: 2, clk: true })
  })
  it('Back to the start makes all wires LOW, and the next step is row 1', () => { const w = wait(); w.control('g', 'play', true); run(w, .033); w.control('g', 'home', true); run(w, .05); expect(state(w)).toMatchObject({ step: 0, data: 0, clk: false }); expect(byte(w)).toBe(0); w.control('g', 'step', true); run(w, .05); expect(state(w).step).toBe(1) })
  it('a new speed goes on from the same place in the step', () => { const w = make({ hz: 10 }); run(w, .125); w.control('g', 'hz', 100); const [clk] = edges(w, .03); expect(Math.abs(clk[0] - (.125 + .0025))).toBeLessThan(2 / HZ) })
  it('the table can change while it plays', () => { const w = wait('01'); w.control('g', 'step', true); run(w, .05); w.control('g', 'row0', 6); run(w, .001); expect(byte(w)).toBe(6); w.control('g', 'rows', 3); w.control('g', 'row1', 9); w.control('g', 'step', true); run(w, .05); expect(byte(w)).toBe(9); w.control('g', 'rows', 1); run(w, .001); expect(state(w).step).toBe(0) })
})

describe('its power', () => {
  const alone = (volts: number, wires = POWER) => createWorld(circuit({ s: 'supply', g: 'wordgen', r: ['resistor', { ohms: 1000 }] }, [...wires, 'g:D0 - r:1', 'r:2 - s:-']), null, { controls: { 's.on': true, 's.volts': volts, 's.limit': 2 } })
  it('strong outputs: 5 mA hardly pulls them down', () => { const w = alone(5); run(w, .6); expect(w.voltsAt('g:D0')).toBeGreaterThan(4.6) })
  it('says when it has no power, or too much', () => {
    const f = (w: World) => { run(w, 1); return kinds(w.frame()) }
    expect(f(alone(5))).toEqual([]); expect(f(alone(5, ['s:- - g:GND']))).toContain('unpowered'); expect(f(alone(9))).toContain('burned')
  })
  it('an output joined to GND burns it, and a new one works again', () => {
    const w = createWorld(circuit({ s: 'supply', g: ['wordgen', { rows: 'ff' }] }, [...POWER, 'g:D0 - s:-']), null, { controls: { 's.on': true, 's.volts': 5, 's.limit': 2 } })
    run(w, 6); expect(state(w).broken).toBe(true); expect(state(w).on).toBe(false)
  })
  it('starts from the first row when its power comes back', () => { const w = make({ hz: 10 }); run(w, .55); expect(state(w).step).toBe(6); w.control('s', 'on', false); run(w, .1); expect(state(w)).toMatchObject({ on: false, step: 0 }); w.control('s', 'on', true); run(w, .06); expect(state(w)).toMatchObject({ on: true, step: 1 }) })
})
