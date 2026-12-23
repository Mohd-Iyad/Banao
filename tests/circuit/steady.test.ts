import { describe, expect, it } from 'vitest'
import { createEngine } from '../../src/sim/circuit/engine'
import { DIODE, LED } from '../../src/sim/circuit/presets'
import { bisect, near } from './helpers'

const VT = 0.02585
/** Current through volts -> ohms -> diode -> ground, by bisection on the current */
const ledAmps = (volts: number, ohms: number, d: { is: number; n: number; rs: number }) =>
  bisect((i) => i * (ohms + d.rs) + d.n * VT * Math.log1p(i / d.is) - volts, 0, volts / ohms)

describe('resistors', () => {
  it('divides', () => {
    const e = createEngine(), a = e.node(), b = e.node()
    const s = e.source(a, 0, 5, 0.2)
    const r1 = e.resistor(a, b, 1000), r2 = e.resistor(b, 0, 2000)
    expect(e.solve()).toBe(true)
    const i = 5 / 3000.2
    near(e.volts(b), i * 2000, 1e-8, 1e-8)
    near(e.amps(r1), i, 1e-8, 1e-11); near(e.amps(r2), i, 1e-8, 1e-11); near(s.amps, i, 1e-8, 1e-11)
    s.volts = 9; e.touch()
    expect(e.solve()).toBe(true)
    near(e.volts(b), 6 * 3000 / 3000.2, 1e-8, 1e-8)
    s.on = false; e.touch()
    expect(e.solve()).toBe(true)
    near(e.volts(b), 0, 0, 1e-6); expect(s.amps).toBe(0)
    s.on = true; r2.ohms = 1000; e.touch()
    expect(e.solve()).toBe(true)
    near(e.volts(b), 9000 / 2000.2, 1e-8, 1e-8)
  })

  it('solves an unbalanced bridge', () => {
    const e = createEngine(), t = e.node(), l = e.node(), r = e.node()
    e.source(t, 0, 10, 1e-6)
    e.resistor(t, l, 100); e.resistor(l, 0, 200); e.resistor(t, r, 300); e.resistor(r, 0, 150)
    const m = e.resistor(l, r, 50)
    expect(e.solve()).toBe(true)
    // Thevenin by hand: 20/3 V behind 200/3 ohm, 10/3 V behind 100 ohm
    near(e.amps(m), (10 / 3) / (200 / 3 + 100 + 50), 1e-6, 0)
  })

  it('shows 25 A for a wire across 5 V with 0.2 ohm', () => {
    for (const ohms of [0, 1e-3]) {
      const e = createEngine(), a = e.node(), b = e.node()
      const s = e.source(a, 0, 5, 0.2)
      const w = e.resistor(a, b, ohms); e.resistor(b, 0, ohms)
      expect(e.solve()).toBe(true)
      near(s.amps, 25, 0.011, 0); near(e.amps(w), s.amps, 1e-6, 0)
    }
    const e = createEngine(), s = e.source(0, 0, 5, 0.2)
    expect(e.solve()).toBe(true)
    expect(s.amps).toBe(25)
  })

  it('handles shorts in series and side by side', () => {
    const e = createEngine(), n = [e.node(), e.node(), e.node(), e.node()]
    e.source(n[0], 0, 5, 0.2)
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) e.resistor(n[i], n[i + 1], 0)
    const load = e.resistor(n[3], 0, 10)
    expect(e.solve()).toBe(true)
    near(e.amps(load), 5 / 10.2, 1e-5, 0)
  })

  it('gives a floating island and a battery without ground a definite answer', () => {
    const e = createEngine(), a = e.node(), b = e.node(), c = e.node(), d = e.node()
    const s = e.source(a, b, 9, 1)
    e.resistor(a, b, 1000); e.resistor(c, d, 0)
    expect(e.solve()).toBe(true)
    near(e.volts(a) - e.volts(b), 9 * 1000 / 1001, 1e-6, 0); near(s.amps, 9 / 1001, 1e-6, 0)
    near(e.volts(a), -e.volts(b), 1e-3, 0)
    expect(e.volts(c)).toBe(0); expect(e.volts(d)).toBe(0)
  })
})

describe('LEDs and diodes', () => {
  it.each(Object.entries(LED))('%s LED with a resistor matches bisection', (_, d) => {
    for (const ohms of [47, 220, 1000, 100000]) {
      const e = createEngine(), a = e.node(), k = e.node()
      e.source(a, 0, 5, 25); e.resistor(a, k, ohms)
      const led = e.diode(k, 0, d)
      expect(e.solve()).toBe(true)
      const want = ledAmps(5, ohms + 25, d)
      near(led.amps, want, 1e-4, 0)
      near(e.volts(k), 5 - want * (ohms + 25), 1e-3, 1e-4)
    }
  })

  it('has the preset volts at 15 mA', () => {
    const volts = { red: 1.9, yellow: 2.0, green: 2.2, blue: 3.1, white: 3.1 }
    for (const [name, d] of Object.entries(LED)) near(0.015 * d.rs + d.n * VT * Math.log1p(0.015 / d.is), volts[name as keyof typeof volts], 0, 1e-3)
  })

  it('shares current between a red and a blue LED side by side', () => {
    const e = createEngine(), a = e.node(), k = e.node()
    e.source(a, 0, 5, 0.2); e.resistor(a, k, 100)
    const red = e.diode(k, 0, LED.red), blue = e.diode(k, 0, LED.blue)
    expect(e.solve()).toBe(true)
    const amps = (v: number, d: typeof LED.red) => (v <= 0 ? 0 : bisect((i) => i * d.rs + d.n * VT * Math.log1p(i / d.is) - v, 0, v / d.rs))
    const v = bisect((x) => amps(x, LED.red) + amps(x, LED.blue) - (5 - x) / 100.2, 0, 5)
    near(e.volts(k), v, 0, 1e-3); near(red.amps, amps(v, LED.red), 0.01, 0)
    expect(blue.amps).toBeLessThan(red.amps / 1000)
  })

  it('blocks backwards, opens, and comes back', () => {
    const e = createEngine(), a = e.node(), k = e.node()
    const s = e.source(a, 0, -5, 25); e.resistor(a, k, 220)
    const led = e.diode(k, 0, LED.red)
    expect(e.solve()).toBe(true)
    near(e.volts(k), -5, 0, 1e-3)
    s.volts = 5; led.open = true; e.touch()
    expect(e.solve()).toBe(true)
    near(e.volts(k), 5, 0, 1e-3); expect(led.amps).toBe(0)
    led.open = false; e.touch()
    expect(e.solve()).toBe(true)
    near(led.amps, ledAmps(5, 245, LED.red), 1e-4, 0)
  })

  it('holds a zener at its voltage', () => {
    const e = createEngine(), a = e.node(), k = e.node()
    const s = e.source(a, 0, 12, 1); e.resistor(a, k, 470)
    const z = e.diode(0, k, { ...DIODE['1N4148'], rs: 5, vz: 5.1 })
    expect(e.solve()).toBe(true)
    near(e.volts(k), 5.1, 0.03, 0); near(z.amps, -(12 - e.volts(k)) / 471, 1e-5, 0)
    s.volts = -12; e.touch()
    expect(e.solve()).toBe(true)
    near(e.volts(k), -0.8, 0.15, 0)
  })
})

describe('bench supply', () => {
  it('holds its limit into a short and into a bare LED', () => {
    const e = createEngine(), a = e.node()
    const s = e.source(a, 0, 5, 0.05, 0.1), r = e.resistor(a, 0, 0.01)
    expect(e.solve()).toBe(true)
    near(s.amps, 0.1, 1e-6, 0); expect(s.limiting).toBe(true); near(e.volts(a), 0.001, 1e-3, 0)
    r.ohms = 1e6; e.touch()
    expect(e.solve()).toBe(true)
    expect(s.limiting).toBe(false); near(e.volts(a), 5, 1e-4, 0)

    const f = createEngine(), b = f.node()
    const t = f.source(b, 0, 5, 0.05, 0.02), led = f.diode(b, 0, LED.red)
    expect(f.solve()).toBe(true)
    expect(t.limiting).toBe(true); near(led.amps, 0.02, 1e-6, 0)
    near(f.volts(b), 0.02 * LED.red.rs + LED.red.n * VT * Math.log(0.02 / LED.red.is), 0, 1e-4)
  })

  it('does not chatter around the limit', () => {
    const e = createEngine(), a = e.node()
    const s = e.source(a, 0, 5, 0.05, 0.1), r = e.resistor(a, 0, 49.95)
    for (let i = 0; i < 100; i++) {
      r.ohms = 49.95 + (i - 50) * 1e-10; e.touch()
      expect(e.solve()).toBe(true)
      near(s.amps, 0.1, 1e-6, 0)
    }
  })
})
