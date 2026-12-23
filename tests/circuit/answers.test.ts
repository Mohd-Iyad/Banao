import { describe, expect, it } from 'vitest'
import { createEngine } from '../../src/sim/circuit/engine'
import { DIODE, LED } from '../../src/sim/circuit/presets'
import { near } from './helpers'

describe('one part by itself can be solved', () => {
  it('a diode with nothing on it', () => {
    const e = createEngine(), a = e.node(), k = e.node(), d = e.diode(a, k, DIODE['1N4148'])
    expect(e.solve()).toBe(true); near(d.amps, 0, 0, 1e-9)
  })
  it('a supply with a current limit and nothing on it', () => {
    const e = createEngine(), a = e.node(), s = e.source(a, 0, 5, 0.01, 1)
    expect(e.solve()).toBe(true); near(e.volts(a), 5, 1e-4); near(s.amps, 0, 0, 1e-6)
  })
  it('an LED straight across a limited supply', () => {
    const e = createEngine(), a = e.node(), s = e.source(a, 0, 9, 0.01, 0.1), d = e.diode(a, 0, LED.red)
    expect(e.solve()).toBe(true); near(s.amps, 0.1); near(d.amps, 0.1)
  })
})

describe('remembered answers are the same as fresh ones', () => {
  /** Six pins through resistors and LEDs that share one ground wire, and one of them on a supply with a limit */
  const build = (limit?: number) => {
    const e = createEngine(), ground = e.node(), wire = e.resistor(ground, 0, 5)
    const pins = Array.from({ length: 6 }, (_, i) => {
      const a = e.node(), b = e.node(), pin = e.source(a, 0, 0, 25, i ? undefined : limit)
      return { b, pin, r: e.resistor(a, b, 100 + 40 * i), led: e.diode(b, ground, LED.red) }
    })
    return { e, wire, pins }
  }
  for (const limit of [undefined, 0.004]) it(limit ? 'with a supply at its limit' : 'with pins going on and off', () => {
    const kept = build(limit); let x = 7
    const next = () => (x = (x * 1103515245 + 12345) & 0x7fffffff) >> 8
    for (let i = 0; i < 3000; i++) {
      const on = next() % 64, ohms = i % 500 === 499 ? 5 + next() % 50 : kept.wire.ohms
      const fresh = i % 10 === 0 ? build(limit) : null
      for (const c of fresh ? [kept, fresh] : [kept]) { c.wire.ohms = ohms; c.pins.forEach((p, k) => { p.pin.volts = on >> k & 1 ? 5 : 0 }); c.e.touch(); expect(c.e.solve()).toBe(true) }
      fresh?.pins.forEach((p, k) => {
        near(kept.e.volts(kept.pins[k].b), fresh.e.volts(p.b), 1e-6, 1e-6); near(kept.pins[k].led.amps, p.led.amps, 1e-5, 1e-8); near(kept.pins[k].pin.amps, p.pin.amps, 1e-5, 1e-8)
      })
    }
  })
})
