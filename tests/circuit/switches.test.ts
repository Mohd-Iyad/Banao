import { describe, expect, it } from 'vitest'
import { createEngine } from '../../src/sim/circuit/engine'
import { BJT, DIODE, LED, MOSFET, OPAMP } from '../../src/sim/circuit/presets'
import { bisect, near } from './helpers'

const VT = 0.02585

describe('transistors', () => {
  it('NPN switches an LED, saturated', () => {
    const e = createEngine(), vcc = e.node(), pin = e.node(), b = e.node(), k = e.node(), c = e.node()
    e.source(vcc, 0, 5, 0.2)
    const p = e.source(pin, 0, 0, 25)
    e.resistor(pin, b, 1000); e.resistor(vcc, k, 220)
    const led = e.diode(k, c, LED.red), q = e.bjt(c, b, 0, BJT['2N2222'])
    expect(e.solve()).toBe(true)
    expect(Math.abs(led.amps)).toBeLessThan(1e-9)
    p.volts = 5; e.touch()
    expect(e.solve()).toBe(true)
    expect(e.volts(c)).toBeLessThan(0.15); expect(e.volts(c)).toBeGreaterThan(0)
    near(q.ib, (5 - 0.7) / 1025, 0.02, 0); near(q.ic, led.amps, 1e-6, 0)
    near(led.amps, (5 - 1.88 - e.volts(c)) / 220.2, 0.02, 0)
  })

  it('emitter follower: gain and drop match bisection', () => {
    const e = createEngine(), vcc = e.node(), b = e.node(), o = e.node(), i = e.node()
    e.source(vcc, 0, 9, 0.1); e.source(i, 0, 3, 1); e.resistor(i, b, 10000); e.resistor(o, 0, 470)
    const q = e.bjt(vcc, b, o, BJT['2N2222'])
    expect(e.solve()).toBe(true)
    const ib = bisect((x) => x * 10001 + VT * Math.log1p(200 * x / 1e-14) + 201 * x * 470 - 3, 0, 1e-3)
    near(q.ib, ib, 1e-4, 0); near(q.ic, 200 * ib, 1e-4, 0); near(e.volts(o), 201 * ib * 470, 1e-4, 0)
  })

  it('PNP switches the high side', () => {
    const e = createEngine(), vcc = e.node(), b = e.node(), c = e.node(), pin = e.node()
    e.source(vcc, 0, 5, 0.1)
    const p = e.source(pin, 0, 5, 25)
    e.resistor(pin, b, 1000); const load = e.resistor(c, 0, 100)
    const q = e.bjt(c, b, vcc, BJT['2N2907'])
    expect(e.solve()).toBe(true)
    near(e.amps(load), 0, 0, 1e-6)
    p.volts = 0; e.touch()
    expect(e.solve()).toBe(true)
    near(e.volts(c), 4.9, 0.03, 0); near(q.ic, -e.amps(load), 1e-6, 0)
  })

  it.each([['IRLZ44N', 5], ['IRLZ44N', 12], ['IRF520', 5], ['IRF520', 12]] as const)('%s drives 5 ohm from %s V at gate 0, 3, 5 and 10 V', (name, volts) => {
    const o = MOSFET[name]
    const e = createEngine(), vcc = e.node(), g = e.node(), d = e.node()
    e.source(vcc, 0, volts, 0.1); e.resistor(vcc, d, 5)
    const gate = e.source(g, 0, 0, 25), m = e.mosfet(d, g, 0, o)
    for (const vg of [0, 3, 5, 10]) {
      gate.volts = vg; e.touch()
      expect(e.solve()).toBe(true)
      const vov = Math.max(0, vg - o.vth)
      // Square law written out again, with the fixed resistance outside: find the current by bisection
      const flow = (vds: number) => (vds >= vov ? o.k / 2 * vov ** 2 : o.k * (vov - vds / 2) * vds)
      const i = bisect((x) => x - flow(Math.max(0, volts - x * (5.1 + o.rds))), 0, volts / 5.1)
      near(m.id, i, 0.05, 1e-6)
      near(e.volts(d), volts - m.id * 5.1, 0, 1e-4)
    }
  })

  it('a 5 V gate turns the logic-level part fully on and the other only partly', () => {
    const drop = (o: typeof MOSFET.IRLZ44N | typeof MOSFET.IRF520) => {
      const e = createEngine(), vcc = e.node(), g = e.node(), d = e.node()
      e.source(vcc, 0, 12, 0.1); e.resistor(vcc, d, 2); e.source(g, 0, 5, 25); e.mosfet(d, g, 0, o)
      expect(e.solve()).toBe(true)
      return e.volts(d)
    }
    expect(drop(MOSFET.IRLZ44N)).toBeLessThan(0.3); expect(drop(MOSFET.IRF520)).toBeGreaterThan(4)
  })

  it('PMOS switches the high side and its body diode conducts backwards', () => {
    const e = createEngine(), vcc = e.node(), g = e.node(), d = e.node()
    const s = e.source(vcc, 0, 12, 0.1), gate = e.source(g, 0, 12, 25), load = e.resistor(d, 0, 10)
    const m = e.mosfet(d, g, vcc, MOSFET.IRF9540)
    expect(e.solve()).toBe(true)
    near(e.amps(load), 0, 0, 1e-6)
    gate.volts = 0; e.touch()
    expect(e.solve()).toBe(true)
    near(e.amps(load), 12 / 10.3, 0.01, 0); near(m.id, -e.amps(load), 1e-6, 0)
    s.volts = 0; gate.volts = 5; e.source(d, 0, 5, 5); e.touch()
    expect(e.solve()).toBe(true)
    near(e.volts(d) - e.volts(vcc), 0.8, 0, 0.25)
  })
})

describe('motor and MOSFET', () => {
  const build = (diode: boolean) => {
    const e = createEngine(), vcc = e.node(), g = e.node(), d = e.node()
    e.source(vcc, 0, 9, 0.5)
    const gate = e.source(g, 0, 5, 25), m = e.mosfet(d, g, 0, MOSFET.IRLZ44N)
    const motor = e.inductor(vcc, d, 2e-3, 10)
    const fly = diode ? e.diode(d, vcc, DIODE['1N4007']) : null
    for (let i = 0; i < 20; i++) expect(e.step(1e-3)).toBe(true)
    near(motor.amps, 9 / 10.52, 0.002, 0)
    gate.volts = 0; e.touch()
    expect(e.solve()).toBe(true)
    return { e, d, vcc, motor, fly, m }
  }
  it('a diode clamps the spike and the current dies slowly', () => {
    const { e, d, vcc, motor, fly } = build(true)
    near(e.volts(d) - e.volts(vcc), 0.92, 0, 0.05); near(fly!.amps, motor.amps, 0.001, 0)
    expect(e.step(1e-4)).toBe(true)
    // L di/dt = -(10 i + about 0.88)
    near(motor.amps, (0.8555 + 0.088) * Math.exp(-0.5) - 0.088, 0.01, 0)
    for (let i = 0; i < 20; i++) expect(e.step(1e-3)).toBe(true)
    near(motor.amps, 0, 0, 1e-4); near(e.volts(d), 9, 0.01, 0)
  })
  it('without one the MOSFET breaks down at about 60 V and eats the energy', () => {
    const { e, d, motor, m } = build(false)
    expect(e.volts(d)).toBeGreaterThan(59); expect(e.volts(d)).toBeLessThan(63)
    // About 51 V plus the coil's own drop pulls the current down
    const wait = (9 - 60) / 10
    const zero = 2e-4 * Math.log((0.8555 - wait) / -wait)
    let t = 0, energy = 0
    while (motor.amps > 1e-3 && t < 1e-3) {
      const p = e.volts(d) * m.id
      expect(e.step(1e-6)).toBe(true)
      energy += (p + e.volts(d) * m.id) / 2 * 1e-6; t += 1e-6
    }
    near(t, zero, 0.06, 0); expect(energy).toBeGreaterThan(0.5 * 2e-3 * 0.8555 ** 2 * 0.8)
    expect(e.step(1e-3)).toBe(true)
    near(e.volts(d), 9, 0.01, 0)
  })
  it('gets the end right in one long step too', () => {
    const { e, d, motor } = build(false)
    expect(e.step(2e-5)).toBe(true)
    near(motor.amps, (0.8555 + 5.15) * Math.exp(-0.1) - 5.15, 0.03, 0)
    expect(e.step(2e-3)).toBe(true)
    near(motor.amps, 0, 0, 1e-5); near(e.volts(d), 9, 0.01, 0)
  })
})

describe('op-amp', () => {
  const build = (volts = 9) => {
    const e = createEngine(), vp = e.node(), i = e.node(), n = e.node(), o = e.node()
    e.source(vp, 0, volts, 0.1)
    return { e, vp, i, n, o, input: e.source(i, 0, 1, 10) }
  }
  it('follows its input', () => {
    const { e, vp, i, o, input } = build()
    e.opamp(i, o, o, vp, 0); e.resistor(o, 0, 1000)
    for (const v of [0.5, 1, 4, 8, 2]) { input.volts = v; e.touch(); expect(e.solve()).toBe(true); near(e.volts(o), v, 0, 1e-3) }
  })
  it('amplifies 11 times and stops at its rails', () => {
    const { e, vp, i, n, o, input } = build()
    const a = Object.assign(e.opamp(i, n, o, vp, 0, OPAMP.LM358.gain), { headroom: OPAMP.LM358.headroom })
    e.resistor(o, n, 10000); e.resistor(n, 0, 1000); e.resistor(o, 0, 10000)
    input.volts = 0.3; e.touch(); expect(e.solve()).toBe(true); near(e.volts(o), 3.3, 0.001, 0)
    input.volts = 2; e.touch(); expect(e.solve()).toBe(true); near(e.volts(o), 7.5, 0.01, 0)
    a.headroom = 0; e.touch(); expect(e.solve()).toBe(true); near(e.volts(o), 9, 0.01, 0)
    input.volts = -1; e.touch(); expect(e.solve()).toBe(true); near(e.volts(o), 0, 0, 0.02)
  })
  it('compares, and limits its output to about 40 mA', () => {
    const { e, vp, i, n, o, input } = build(5)
    e.source(n, 0, 2.5, 100)
    const a = e.opamp(i, n, o, vp, 0), r = e.resistor(o, 0, 10000)
    for (const v of [0, 2.49, 2.51, 5, 1]) { input.volts = v; e.touch(); expect(e.solve()).toBe(true); near(e.volts(o), v > 2.5 ? 5 : 0, 0, 0.03) }
    input.volts = 5; r.ohms = 1; e.touch()
    expect(e.solve()).toBe(true)
    near(a.amps, 0.04, 0.03, 0); near(e.volts(o), a.amps, 0.001, 0)
  })
  it('snaps with positive feedback and remembers', () => {
    const { e, vp, i, n, o, input } = build(5)
    // Input on the - pin; thresholds about 1.25 V and 3.75 V
    e.opamp(n, i, o, vp, 0); e.resistor(vp, n, 20000); e.resistor(n, 0, 20000); e.resistor(o, n, 10000)
    for (const [v, want] of [[0, 5], [3, 5], [3.6, 5], [4, 0], [3, 0], [1.4, 0], [1, 5]]) {
      input.volts = v; e.touch()
      expect(e.solve()).toBe(true)
      near(e.volts(o), want, 0, 0.05)
    }
  })
  it('stays at rest without power', () => {
    const { e, vp, i, n, o } = build(0)
    Object.assign(e.opamp(i, n, o, vp, 0), { headroom: 1.5 }); e.resistor(n, 0, 1000); e.resistor(o, 0, 1000)
    expect(e.solve()).toBe(true)
    near(e.volts(o), 0, 0, 0.02)
  })
})
