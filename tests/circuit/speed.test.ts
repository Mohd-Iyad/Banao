import { expect, it } from 'vitest'
import { createEngine } from '../../src/sim/circuit/engine'
import { LED } from '../../src/sim/circuit/presets'

it('solves 25 nodes with 3 LEDs in under 20 microseconds when one pin changes', () => {
  const e = createEngine(), n = Array.from({ length: 25 }, () => e.node())
  e.source(n[0], 0, 5, 0.2)
  const pins = [LED.red, LED.green, LED.blue].map((led, i) => {
    e.resistor(n[1 + i], n[4 + i], 220)
    e.diode(n[4 + i], 0, led)
    return e.source(n[1 + i], 0, 0, 25)
  })
  for (let i = 7; i < 25; i++) { e.resistor(n[i], n[(i * 7) % i], 1000); e.resistor(n[i], i % 3 ? n[(i * 5) % i] : 0, 4700) }
  let best = Infinity
  for (let run = 0; run < 8; run++) {
    const from = performance.now()
    for (let i = 0; i < 5000; i++) {
      const p = pins[i % 3]
      p.volts = p.volts ? 0 : 5
      e.touch()
      if (!e.solve()) expect.fail('not solved')
    }
    best = Math.min(best, (performance.now() - from) / 5)
  }
  expect(best).toBeLessThan(20)
})
