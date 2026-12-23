import { describe, expect, test } from 'vitest'
import { crosses, fitVolts, measure, nextTime, stepOf, TIMES, VOLTS } from '../../src/instruments/scope/wave'
import { Scope } from '../../src/sim/scope'
import type { ScopeSettings } from '../../src/sim/protocol'
import { pwm, sine, trace } from './waves'

const near = (v: number | null, want: number, share: number) => { expect(v).not.toBeNull(); expect(Math.abs(v! - want) / want).toBeLessThan(share) }
describe('automatic measurements', () => {
  for (const [hz, duty, sec] of [[490, 0.5, 1e-3], [490, 0.25, 1e-3], [980, 0.5, 1e-3], [980, 0.9, 5e-4], [490, 0.04, 1e-3]] as const) for (const shift of [0, 0.00037, 0.0011])
    test(`${hz} Hz PWM, on ${duty * 100}% of the time, moved ${shift * 1000} ms`, () => {
      const w = measure(trace(pwm(hz, duty, 5, shift), sec), 0, sec)!
      expect(w.high).toBe(5); expect(w.low).toBe(0); near(w.hz, hz, 0.01); expect(Math.abs(w.duty! - duty)).toBeLessThan(0.015); expect(Math.abs(w.mean / 5 - measureMean(hz, duty, shift, sec))).toBeLessThan(0.02)
    })
  test('sine', () => {
    const w = measure(trace(sine(1000, 2, 2.5), 5e-4), 0, 5e-4)!
    near(w.high, 4.5, 0.002); near(w.low, 0.5, 0.01); near(w.mean, 2.5, 0.005); near(w.hz, 1000, 0.005); near(w.duty, 0.5, 0.02)
  })
  test('sine with a little noise is not counted twice', () => {
    let k = 1; const noise = () => { k = k * 16807 % 2147483647; return (k / 2147483647 - 0.5) * 0.3 }
    near(measure(trace(t => sine(300, 2, 2.5)(t) + noise(), 1e-3), 0, 1e-3)!.hz, 300, 0.01)
  })
  test('one narrow spike is seen, but has no frequency', () => {
    const w = measure(trace(t => t > 0.00512 && t < 0.005122 ? 4.2 : 0.1, 1e-3), 0, 1e-3)!
    near(w.high, 4.2, 0.001); near(w.low, 0.1, 0.001); expect(w.hz).toBeNull(); expect(w.why).toBe('slow'); expect(w.mean).toBeLessThan(0.12)
  })
  test('repeating spikes narrower than a column are counted', () => { near(measure(trace(t => t * 1000 % 1 < 0.004 ? 5 : 0, 5e-4), 0, 5e-4)!.hz, 1000, 0.01) })
  test('a flat line, a wave too fast for the screen, and a broken trace', () => {
    expect(measure(trace(() => 3.3, 1e-3), 0, 1e-3)).toMatchObject({ hz: null, duty: null, why: 'flat' })
    expect(measure(trace(pwm(980, 0.5), 0.1), 0, 0.1)).toMatchObject({ hz: null, why: 'fast' })
    expect(measure(trace(() => NaN, 1e-3), 0, 1e-3)).toBeNull()
  })
  test('the second channel is measured by itself', () => { near(measure(trace(() => 0, 1e-3, { b: pwm(490, 0.5) }), 1, 1e-3)!.hz, 490, 0.01) })
})
const measureMean = (hz: number, duty: number, shift: number, sec: number) => { const f = pwm(hz, duty, 1, shift); let s = 0; for (let i = 0; i < 20000; i++) s += f(i / 20000 * sec * 10); return s / 20000 }

/** Lets the real oscilloscope of the simulation watch a wave */
function watch(f: (t: number) => number, set: Partial<ScopeSettings['trigger']>, secPerDiv = 1e-3, seconds = 0.05) {
  const s = new Scope({ on: true, a: 'x', b: null, ground: null, secPerDiv, coupling: ['dc', 'dc'], trigger: { channel: 0, level: 2.5, edge: 'rise', mode: 'auto', ...set } }), dt = secPerDiv / 100
  // Quiet on the far side of the level first, so the wave starts after the left edge is filled
  const rest = set.level === 7 ? null : set.edge === 'fall' ? 5 : 0
  for (let i = 1; i * dt < seconds; i++) s.add(dt, rest !== null && i < 120 ? rest : f(i * dt), 0)
  return { t: s.trace(), trigger: s.set.trigger }
}
describe('trigger position, with the real simulated oscilloscope', () => {
  for (const [name, f] of [['PWM 490 Hz', pwm(490, 0.3, 5, 0.0007)], ['PWM 980 Hz', pwm(980, 0.6)], ['sine', sine(300, 2, 2.5)]] as const) for (const edge of ['rise', 'fall'] as const) for (const mode of ['auto', 'normal', 'single'] as const)
    test(`${name}, ${edge}, ${mode}`, () => { const { t, trigger } = watch(f, { edge, mode }); expect(t.triggered).toBe(true); expect(t.held).toBe(mode === 'single'); expect(crosses(t, trigger)).toBe(true); expect(crosses(t, { ...trigger, edge: edge === 'rise' ? 'fall' : 'rise' })).toBe(false) })
  test('a level the wave never reaches', () => { for (const mode of ['auto', 'normal'] as const) { const { t, trigger } = watch(pwm(490, 0.5), { level: 7, mode }); expect(t.triggered).toBe(false); expect(crosses(t, trigger)).toBe(false); expect(measure(t, 0, 1e-3) === null).toBe(mode === 'normal') } })
  test('a trace that has just begun is measured from where it starts', () => { const { t } = watch(pwm(980, 0.5), { level: 7 }, 1e-3, 0.006); expect(t.lo[0][0]).toBeNaN(); near(measure(t, 0, 1e-3)!.hz, 980, 0.01) })
})

describe('auto set', () => {
  const run = (f: (t: number) => number, from: number) => { let s = from; const tried: number[] = []; for (let i = 0; i < 12; i++) { const n = nextTime(measure(trace(f, s), 0, s), s, tried); tried.push(s); s = n.secPerDiv; if (n.done) return { s, i } } throw new Error('never ends') }
  for (const hz of [2, 50, 490, 980, 20000]) for (const from of [1e-5, 1e-3, 0.5]) test(`${hz} Hz from ${from} s a square`, () => { const { s } = run(pwm(hz, 0.5), from), cycles = s * 10 * hz; expect(cycles).toBeGreaterThanOrEqual(2); expect(cycles).toBeLessThanOrEqual(10) })
  test('a flat line ends quickly', () => { expect(run(() => 5, 1e-3).i).toBeLessThan(5) })
  test('height and zero line', () => {
    expect(fitVolts({ high: 5, low: 0 } as never)).toEqual({ volts: 1, pos: -2 }); const s = fitVolts({ high: 12, low: -12 } as never); expect(24 / s.volts).toBeLessThanOrEqual(8); expect(s.pos).toBe(0)
  })
  test('steps', () => { expect(stepOf(VOLTS, 1, 1)).toBe(2); expect(stepOf(VOLTS, 10, 1)).toBe(10); expect(stepOf(TIMES, 0.001, -1)).toBe(500e-6) })
})
