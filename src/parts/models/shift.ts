// The shift register 74HC595: bits go in one by one, and appear on 8 outputs together.
import type { Resistor } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { input } from './more-lights'
import { powered } from './power-check'
import { amps, slow } from './say'

const OUTS = ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH', 'QHS']
/** An output that is on is like a small resistor to its rail. Off is as good as cut. */
const ON = 45, OFF = 1e9
/** Limits of a real one: 35 mA for one output, 70 mA for the whole chip. At twice as much it burns out. */
const ONE_AMPS = 0.035, ALL_AMPS = 0.07
export const hc595: MakeModel = () => {
  let kit: Kit, up: Branch<Resistor>[] = [], down: Branch<Resistor>[] = [], used: string[] = [], shift = 0, shown = 0, last = '', hot = false, killer = 0
  const power = powered({ name: 'shift register', min: 2, max: 6, signals: ['SER', 'SRCLK', 'RCLK', 'OE', 'SRCLR', ...OUTS] }), heat = slow(1.5)
  const ser = input('SER', 'VCC'), clock = input('SRCLK', 'VCC'), latch = input('RCLK', 'VCC'), off = input('OE', 'VCC'), keep = input('SRCLR', 'VCC')
  const live = () => !hot && power.ok(kit), level = (i: number) => i === 8 ? shift >> 7 & 1 : shown >> i & 1
  /** Joins each output to plus or ground. True if one of them changed. */
  function drive(): boolean {
    const on = live(), now = `${on}${off.high}${shown}/${shift >> 7}`; if (now === last) return false
    last = now; let changed = false
    used.forEach((id, k) => {
      const i = OUTS.indexOf(id), open = !on || i < 8 && off.high, high = !!level(i), a = open || !high ? OFF : ON, b = open || high ? OFF : ON
      if (up[k].dev.ohms !== a || down[k].dev.ohms !== b) { up[k].dev.ohms = a; down[k].dev.ohms = b; changed = true }
    }); return changed
  }
  return {
    build(k) {
      kit = k; used = OUTS.filter(id => k.used(id)); up = used.map(id => k.resistor('VCC', id, OFF)); down = used.map(id => k.resistor(id, 'GND', OFF)); last = ''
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
      if (hot) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The shift register burned out.', explain: `${amps(killer)} went through it. All its outputs together can give about ${amps(ALL_AMPS)}. Put a 470 Ω resistor before each LED, then click Replace part.` })
      power.tick(kit, dt); if (!live()) return
      const each = used.map((_, k) => Math.max(Math.abs(up[k].meanAmps), Math.abs(down[k].meanAmps))), most = Math.max(0, ...each), k = each.indexOf(most)
      const all = Math.max(up.reduce((n, b) => n + Math.abs(b.meanAmps), 0), down.reduce((n, b) => n + Math.abs(b.meanAmps), 0))
      if (heat.add(Math.max(most / ONE_AMPS, all / ALL_AMPS), dt) > 2) { hot = true; killer = all; drive(); kit.touch(); return }
      if (most > ONE_AMPS) kit.trouble({ kind: 'too-much-current', level: 'part', pin: used[k], size: most, symptom: `Too much electricity goes through ${used[k]} of the shift register.`, explain: `It gives ${amps(most)}. One output can give ${amps(ONE_AMPS)} at most. Put a 470 Ω resistor between it and the LED.` })
      else if (all > ALL_AMPS) kit.trouble({ kind: 'too-much-current', level: 'part', size: all, symptom: 'The shift register works too hard.', explain: `Its outputs give ${amps(all)} together. A real chip can give ${amps(ALL_AMPS)}. Use a bigger resistor for each LED, such as 470 Ω.` })
    },
    read: () => ({ broken: hot || power.broken }),
    repair() { hot = false; heat.clear(); power.repair(); shift = shown = 0; last = ''; kit.touch() },
  }
}
