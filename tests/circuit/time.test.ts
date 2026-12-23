import { describe, expect, it } from 'vitest'
import { createEngine } from '../../src/sim/circuit/engine'
import { near } from './helpers'

describe('capacitors', () => {
  it.each([1e-6, 1e-5, 1e-4, 1e-3, 2e-3])('charges and discharges through a resistor, step %s s', (dt) => {
    const e = createEngine(), a = e.node(), b = e.node()
    const s = e.source(a, 0, 5, 0.2); e.resistor(a, b, 1000)
    const c = e.capacitor(b, 0, 1e-6)
    expect(e.dynamic).toBe(true)
    expect(e.solve()).toBe(true)
    near(e.volts(b), 0, 0, 1e-3)
    const tau = 1000.21e-6
    for (let t = dt; t < 4.5e-3; t += dt) {
      expect(e.step(dt)).toBe(true)
      near(c.volts, 5 * (1 - Math.exp(-t / tau)), 0, 0.02)
    }
    const from = c.volts
    s.volts = 0; e.touch()
    for (let t = dt; t < 4.5e-3; t += dt) {
      expect(e.step(dt)).toBe(true)
      near(c.volts, from * Math.exp(-t / tau), 0, 0.02)
    }
  })

  it('starts from a given voltage and keeps it when nothing is connected', () => {
    const e = createEngine(), a = e.node()
    const c = e.capacitor(a, 0, 1e-5, 3)
    expect(e.solve()).toBe(true)
    near(e.volts(a), 3, 1e-6, 0)
    for (let i = 0; i < 100; i++) expect(e.step(2e-3)).toBe(true)
    near(c.volts, 3, 1e-4, 0)
  })

  it('stays finite when two charged capacitors are joined', () => {
    const e = createEngine(), a = e.node(), b = e.node()
    const c = e.capacitor(a, 0, 1e-5, 6), d = e.capacitor(b, 0, 2e-5, 0)
    const r = e.resistor(a, b, 1e9)
    expect(e.step(1e-3)).toBe(true)
    r.ohms = 0; e.touch()
    expect(e.step(1e-3)).toBe(true)
    near(c.volts, 2, 0.01, 0); near(d.volts, 2, 0.01, 0)
  })

  it.each([0.1, 0.25, 0.5, 0.9])('smooths 490 Hz PWM to duty x 5 V, duty %s', (duty) => {
    const e = createEngine(), a = e.node(), b = e.node()
    const pin = e.source(a, 0, 0, 25); e.resistor(a, b, 10000)
    const c = e.capacitor(b, 0, 1e-6)
    const T = 1 / 490, tau = 10025e-6
    let lo = 9, hi = 0, sum = 0
    for (let i = 0; i < 60; i++) {
      if (i === 59) { lo = 9; hi = 0; sum = 0 }
      for (const [v, t] of [[5, duty * T], [0, (1 - duty) * T]]) {
        pin.volts = v; e.touch()
        expect(e.solve()).toBe(true)
        for (let k = 0; k < 4; k++) {
          const before = c.volts
          expect(e.step(t / 4)).toBe(true)
          sum += (before + c.volts) / 2 * t / 4
          lo = Math.min(lo, c.volts); hi = Math.max(hi, c.volts)
        }
      }
    }
    // Exact ripple of a first-order filter fed by a square wave
    const x = (t: number) => Math.exp(-t / tau)
    const ripple = 5 * (1 - x(duty * T)) * (1 - x((1 - duty) * T)) / (1 - x(T))
    near(sum / T, duty * 5, 0.01, 0.02)
    near(hi - lo, ripple, 0.01, 1e-3)
  })

  it('does not lose energy balance in an LC ring', () => {
    const e = createEngine(), a = e.node()
    const c = e.capacitor(a, 0, 1e-6, 5); e.inductor(a, 0, 1e-2, 0)
    const period = 2 * Math.PI * Math.sqrt(1e-8)
    for (let i = 0; i < 8; i++) expect(e.step(period / 8)).toBe(true)
    near(c.volts, 5, 0.05, 0)
  })
})

describe('coils', () => {
  it.each([1e-5, 1e-4, 1e-3, 2e-3])('ramps the current, step %s s', (dt) => {
    const e = createEngine(), a = e.node()
    e.source(a, 0, 5, 0.5)
    const l = e.inductor(a, 0, 10e-3, 4.5)
    expect(e.solve()).toBe(true)
    near(l.amps, 0, 0, 1e-9); near(e.volts(a), 5, 0.001, 0)
    for (let t = dt; t < 9e-3; t += dt) {
      expect(e.step(dt)).toBe(true)
      near(l.amps, 1 - Math.exp(-t / 2e-3), 0, 0.005)
    }
  })

  it('slows a motor by its back-EMF', () => {
    const e = createEngine(), a = e.node()
    e.source(a, 0, 6, 0.1)
    const m = e.inductor(a, 0, 2e-3, 5)
    m.emf = 4; e.touch()
    for (let i = 0; i < 20; i++) expect(e.step(1e-3)).toBe(true)
    near(m.amps, 2 / 5.1, 0.001, 0)
  })

  it('sparks but stays finite when a switch opens it', () => {
    const e = createEngine(), a = e.node(), b = e.node()
    e.source(a, 0, 9, 1)
    const l = e.inductor(a, b, 10e-3, 20), sw = e.resistor(b, 0, 0.05)
    for (let i = 0; i < 10; i++) expect(e.step(1e-3)).toBe(true)
    near(l.amps, 9 / 21.05, 0.001, 0)
    sw.ohms = 1e9; e.touch()
    expect(e.solve()).toBe(true)
    expect(e.volts(b)).toBeGreaterThan(300); expect(e.volts(b)).toBeLessThan(1000)
    expect(e.step(1e-3)).toBe(true)
    near(l.amps, 0, 0, 1e-4); near(e.volts(b), 9, 0.01, 0)
  })
})

it('costs almost nothing to step when nothing changes with time', () => {
  const e = createEngine(), a = e.node()
  e.source(a, 0, 5, 1); e.resistor(a, 0, 100)
  expect(e.dynamic).toBe(false)
  expect(e.step(1e-3)).toBe(true)
  near(e.volts(a), 500 / 101, 1e-6, 0)
  const from = performance.now()
  for (let i = 0; i < 100000; i++) e.step(1e-3)
  expect(performance.now() - from).toBeLessThan(100)
})
