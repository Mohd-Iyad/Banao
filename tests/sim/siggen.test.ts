// The signal generator: its shapes, its numbers and what it does to a board
import { describe, expect, it } from 'vitest'
import { SIGGEN } from '../../src/parts/siggen'
import { HZ } from '../../src/sim/world'
import { nodeCompile } from '../../tools/precompile'
import { circuit, createWorld, kinds, run } from './kit'

type Set = Record<string, number | boolean>
const gen = (set: Set, load: string | [string, Record<string, number | string>] = ['resistor', { ohms: 1e6 }], more: string[] = []) =>
  createWorld(circuit({ g: 'siggen', r: load }, ['g:+ - r:1', 'r:2 - g:-', ...more]), null, { controls: Object.fromEntries(Object.entries({ on: true, ...set }).map(([k, v]) => [`g.${k}`, v])) })

/** Looks at the output in steps of `every` cycles: height, middle and how often it goes up through the middle in a second */
function look(w: ReturnType<typeof gen>, seconds: number, every = 16, at = 'g:+') {
  const v: number[] = []; for (const end = w.cycle + seconds * HZ; w.cycle < end;) { w.run(w.cycle + every); v.push(w.voltsAt(at)) }
  const top = Math.max(...v), low = Math.min(...v), mid = (top + low) / 2, ups: number[] = []
  for (let i = 1; i < v.length; i++) if (v[i - 1] < mid && v[i] >= mid) ups.push(i - (v[i] - mid) / (v[i] - v[i - 1]))
  return { v, top, low, height: top - low, middle: v.reduce((a, b) => a + b, 0) / v.length, hz: (ups.length - 1) / (ups.at(-1)! - ups[0]) * HZ / every }
}
const near = (is: number, want: number, part = .01) => expect(Math.abs(is - want) / Math.abs(want), `${is} for ${want}`).toBeLessThan(part)

describe('what comes out', () => {
  for (const shape of [0, 1, 2]) for (const hz of [20, 440, 1000, 2500, SIGGEN.most]) it(`shape ${shape} at ${hz} Hz has the right speed and height`, () => {
    const w = gen({ shape, hz, height: 3, middle: 1.5 }); run(w, .001); const l = look(w, Math.max(.004, 4 / hz), hz < 100 ? 160 : 8)
    near(l.hz, hz); near(l.height, 3); near(l.top, 3); expect(Math.abs(l.low)).toBeLessThan(.03)
  })
  it('a sine is a sine: its working value is height / 2.828', () => {
    const w = gen({ shape: 0, hz: 1000, height: 6, middle: 0 }), l = look(w, .01, 8)
    near(Math.sqrt(l.v.reduce((s, v) => s + v * v, 0) / l.v.length), 3 / Math.SQRT2)
  })
  it('nothing comes out when it is off', () => { const l = look(gen({ on: false }), .003); expect(l.height).toBeLessThan(1e-6) })
  it('cuts the tops off at 10 V and says so', () => {
    const w = gen({ shape: 0, hz: 500, height: 20, middle: 5 }), l = look(w, .01)
    near(l.top, 10); near(l.low, -5); expect(l.v.filter(v => v > 9.99).length / l.v.length).toBeGreaterThan(.3); expect(w.frame().parts.g.cut).toBe(true)
    expect(gen({ height: 20, middle: 0 }).frame().parts.g.cut).toBe(false)
  })
  it('gives half its volts to a load of 50 ohm', () => { const l = look(gen({ hz: 1000, height: 4, middle: 0 }, ['resistor', { ohms: 50 }]), .005); near(l.height, 2) })
  it('never goes faster than it may', () => { const w = gen({ shape: 1, hz: 1e6 }); near(look(w, .002, 4).hz, SIGGEN.most) })
  it('keeps its place in the wave when somebody turns the speed', () => {
    const w = gen({ shape: 0, hz: 100, height: 4, middle: 0 }); run(w, .0025); const was = w.voltsAt('g:+'); w.control('g', 'hz', 200); run(w, 1e-5)
    near(was, 2); near(w.voltsAt('g:+'), 2)
  })
})

describe('in a circuit', () => {
  it('a resistor and a capacitor make a fast sine smaller, as the sum says', () => {
    // 1 kΩ and 1 uF let 159 Hz through at 70.7%. The 50 ohm of the generator count too.
    const w = createWorld(circuit({ g: 'siggen', r: ['resistor', { ohms: 950 }], c: ['capacitor', { uF: 1 }] }, ['g:+ - r:1', 'r:2 - c:1', 'c:2 - g:-']), null, { controls: { 'g.on': true, 'g.hz': 1591.5, 'g.height': 10, 'g.middle': 0 } })
    run(w, .02); near(look(w, .004, 8, 'c:1').height, 10 / Math.sqrt(101), .02)
  })
  const board = (set: Set, resistor = 0) => createWorld(circuit({ uno: 'uno', g: 'siggen', ...(resistor ? { r: ['resistor', { ohms: resistor }] as [string, Record<string, number>] } : {}) },
    ['g:- - uno:GND.1', ...(resistor ? ['g:+ - r:1', 'r:2 - uno:A0'] : ['g:+ - uno:A0'])]), null, { controls: { 'g.on': true, ...Object.fromEntries(Object.entries(set).map(([k, v]) => [`g.${k}`, v])) } })
  it('is safe for a pin between 0 and 5 V', () => { const w = board({ hz: 1000, height: 5, middle: 2.5 }); run(w, 1); expect(kinds(w.frame())).toEqual([]) })
  for (const [name, set] of Object.entries({ 'below 0 V': { height: 4, middle: 0 }, 'above 5 V': { height: 4, middle: 6 }, 'both ways': { height: 14, middle: 2.5 } })) for (const hz of [50, 1000]) for (const shape of [0, 1])
    it(`going ${name} into a pin is a fault (${hz} Hz, shape ${shape})`, () => { const w = board({ hz, shape, ...set }); run(w, .4); expect(kinds(w.frame()).some(k => k === 'too-much-voltage' || k === 'burned')).toBe(true) })
  it('knows a short circuit and a battery on its output', () => {
    const w = gen({}, ['resistor', { ohms: 1 }]); run(w, .3); expect(kinds(w.frame())).toContain('short')
    const b = createWorld(circuit({ g: 'siggen', b: 'battery9v' }, ['g:+ - b:+', 'g:- - b:-']), null, { controls: { 'g.on': true } }); run(b, .3); expect(kinds(b.frame())).toContain('too-much-voltage')
  })
  it('does not call an LED reversed, because the signal goes both ways', () => {
    const w = createWorld(circuit({ g: 'siggen', r: ['resistor', { ohms: 220 }], l: 'led' }, ['g:+ - r:1', 'r:2 - l:K', 'l:A - g:-']), null, { controls: { 'g.on': true, 'g.middle': 0, 'g.height': 8 } })
    run(w, .3); const f = w.frame(); expect(kinds(f)).toEqual([]); expect(+f.parts.l.bright).toBeGreaterThan(.02)
  })
  it('a program on the board measures the right time and the right volts', async () => {
    const r = await nodeCompile('void setup(){Serial.begin(115200);}\nvoid loop(){long t=pulseIn(2,HIGH);int top=0;for(int i=0;i<400;i++)top=max(top,analogRead(A0));Serial.print(t);Serial.print(" ");Serial.println(top);}', 'uno'); if (!r.ok) throw Error('code')
    const w = createWorld(circuit({ uno: 'uno', g: 'siggen' }, ['g:- - uno:GND.1', 'g:+ - uno:2', 'g:+ - uno:A0']), r.program, { controls: { 'g.on': true, 'g.shape': 1, 'g.hz': 500, 'g.height': 4, 'g.middle': 2 } })
    run(w, .4); const [t, top] = w.frame().serial.split('\n')[1].split(' ').map(Number); near(t, 1000); near(top, 4 / 5 * 1023)
  })
})
