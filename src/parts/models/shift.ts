// The shift register 74HC595: bits go in one by one, and appear on 8 outputs together.
import type { Kit, MakeModel } from './types'
import { between } from './levels'
import { input } from './more-lights'
import { outputs } from './outputs'
import { powered } from './power-check'

const OUTS = ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH', 'QHS']
export const hc595: MakeModel = () => {
  let kit: Kit, shift = 0, shown = 0
  const power = powered({ name: 'shift register', min: 2, max: 6, signals: ['SER', 'SRCLK', 'RCLK', 'OE', 'SRCLR', ...OUTS] })
  // Limits of a real one: 35 mA for one output, 70 mA for the whole chip
  const outs = outputs('shift register', OUTS, 0.035, 0.07)
  const ser = input('SER', 'VCC'), clock = input('SRCLK', 'VCC'), latch = input('RCLK', 'VCC'), off = input('OE', 'VCC'), keep = input('SRCLR', 'VCC')
  const steady = between('shift register'), live = () => !outs.burned && power.ok(kit), level = (i: number) => i === 8 ? shift >> 7 & 1 : shown >> i & 1
  /** Joins each output to plus or ground. True if one of them changed. */
  const drive = () => { const on = live(); return OUTS.reduce((changed, id, i) => outs.set(id, !on || i < 8 && off.high ? null : !!level(i)) || changed, false) }
  return {
    build(k) {
      kit = k; outs.build(k)
      k.resistor('VCC', 'GND', 100_000)
      // A leg with nothing on it: here it rests where the chip does nothing, and the list of faults says what is missing
      for (const p of ['SER', 'SRCLK', 'RCLK', 'SRCLR']) k.resistor(p, 'GND', 1e7); k.resistor('OE', 'VCC', 1e7)
      drive()
    },
    react() {
      // All chips look at the same moment. A second chip on the same clock so sees the old end of the first one.
      const tick = clock.look(kit), show = latch.look(kit); ser.look(kit); off.look(kit); keep.look(kit)
      if (!live()) { shift = shown = 0; return drive() }
      if (show > 0) shown = shift
      if (!keep.high) shift = 0; else if (tick > 0) shift = (shift << 1 | +ser.high) & 255
      return drive()
    },
    tick(dt) {
      if (!outs.burned) power.tick(kit, dt)
      if (outs.burned || live()) outs.tick(dt)
      if (live()) steady(kit, ['SER', 'SRCLK', 'RCLK', 'OE', 'SRCLR'], dt)
    },
    read: () => ({ broken: outs.burned || power.broken }),
    repair() { outs.repair(); power.repair(); shift = shown = 0; kit.touch() },
  }
}
