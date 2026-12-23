import { describe, expect, test } from 'vitest'
import { fitVolts, measure, nextTime, stepOf, TIMES, triggerColumn, VOLTS } from '../../src/instruments/scope/wave'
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

describe('trigger position', () => {
  const t = (channel: 0 | 1, level: number, edge: 'rise' | 'fall') => ({ channel, level, edge, mode: 'auto' as const })
  // A rising edge at 5 ms, the middle of ten 1 ms squares
  const w = trace(pwm(100, 0.3, 5, -0.005), 1e-3)
  test('rising and falling edges', () => { expect(Math.abs(triggerColumn(w, t(0, 2.5, 'rise'), 250)! - 250)).toBeLessThanOrEqual(1); expect(Math.abs(triggerColumn(w, t(0, 2.5, 'fall'), 250)! - 400)).toBeLessThanOrEqual(1) })
  test('the crossing nearest to the lined-up place wins', () => { const many = trace(pwm(980, 0.5), 1e-3), c = triggerColumn(many, t(0, 1, 'rise'), 250)!; expect(Math.abs(c * 0.01 / 500 * 980 - Math.round(c * 0.01 / 500 * 980))).toBeLessThan(0.05); expect(Math.abs(c - 250)).toBeLessThan(27) })
  test('a slow slope crosses at the level', () => { expect(Math.abs(triggerColumn(trace(x => x * 500, 1e-3), t(0, 2, 'rise'), 0)! - 200)).toBeLessThanOrEqual(1) })
  test('no crossing, or not triggered: nothing is claimed', () => { expect(triggerColumn(w, t(0, 7, 'rise'), 250)).toBeNull(); expect(triggerColumn({ ...w, triggered: false }, t(0, 2.5, 'rise'), 250)).toBeNull() })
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
