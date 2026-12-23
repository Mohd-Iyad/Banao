// The 555 timer: two comparators, a latch, an output and a switch that empties the capacitor.
import type { Resistor } from '../../sim/circuit/types'
import { DIODE } from '../../sim/circuit/presets'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'
import { amps, slow } from './say'

const OFF = 1e9
/** The three resistors that make the two levels, and the output and the DIS leg when they are joined to GND */
const LADDER = 5000, LOW = 12, EMPTY = 7
/** RESET stops the timer below this */
const RESET_VOLTS = 0.7
/** More than this wears it out, and twice as much burns it */
const MAX_AMPS = 0.2
/** The first look after a change comes this soon. Closer to a level than this share of the way counts as there. Changes slower than this never come near a level. */
const FIRST = 2e-6, NEAR = 1e-3, STILL = 1e-4
export const timer555: MakeModel = () => {
  let kit: Kit, up: Branch<Resistor>, down: Branch<Resistor>, empty: Branch<Resistor>, inner = 0
  let on = false, live = false, burned = false, killer = 0, hot = ''
  /** How far THR and TRIG are above their levels, how fast that changes in volts per second, and if both are known */
  let end = 0, start = 0, endRate = 0, startRate = 0, known = false
  const power = powered({ name: '555 timer', min: 4.5, max: 16, over: 2, from: '5V, or to the + of a 9 V battery,', signals: ['TRIG', 'OUT', 'RESET', 'CTRL', 'THR', 'DIS'] }), heat = slow(0.5)
  const at = (pin: string | number) => kit.volts(pin) - kit.volts('GND')
  const look = () => { end = at('THR') - at('CTRL'); start = at('TRIG') - at(inner) }
  function set(): boolean {
    const u = live && on ? 1 : OFF, d = live && !on ? LOW : OFF, e = live && !on ? EMPTY : OFF
    if (up.dev.ohms === u && down.dev.ohms === d && empty.dev.ohms === e) return false
    up.dev.ohms = u; down.dev.ohms = d; empty.dev.ohms = e; known = false; return true
  }
  return {
    build(k) {
      kit = k; inner = k.node(); known = false
      k.resistor('VCC', 'CTRL', LADDER); k.resistor('CTRL', inner, LADDER); k.resistor(inner, 'GND', LADDER)
      // What the chip uses itself: about 3 mA at 5 V
      k.resistor('VCC', 'GND', 2200)
      k.resistor('RESET', 'VCC', 100_000); k.resistor('THR', 'GND', 1e9); k.resistor('TRIG', 'VCC', 1e9)
      const top = k.node(); up = k.resistor('VCC', top, OFF); k.diode(top, 'OUT', DIODE.timer); down = k.resistor('OUT', 'GND', OFF); k.resistor('OUT', 'GND', 100_000)
      empty = k.resistor('DIS', 'GND', OFF); set()
    },
    react() {
      const v = at('VCC'); live = !burned && !power.broken && v > (live ? 3 : 4.2); look()
      // TRIG wins over THR, and RESET wins over both
      if (!live || at('RESET') < RESET_VOLTS) on = false
      else if (start < 0) on = true
      else if (end > 0) on = false
      return set()
    },
    step(dt) { const e = end, s = start; look(); endRate = (end - e) / dt; startRate = (start - s) / dt; known = true; return false },
    /** Seconds until THR or TRIG gets to its level, if it goes on like this. A capacitor slows down on its way, so the guess is always early, and each new one is better. */
    pace() {
      if (!live) return Infinity
      if (!known) return FIRST
      const [gap, rate] = !on ? [start, -startRate] : end < 0 ? [-end, endRate] : [-start, startRate]
      return rate < STILL ? Infinity : Math.max(gap, NEAR * at(inner)) / rate
    },
    tick(dt) {
      if (burned) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The 555 timer burned out.', explain: `${amps(killer)} went through its ${hot} leg. It can only take ${amps(MAX_AMPS)}. ${hot === 'DIS' ? 'Put a resistor of 1 kΩ or more between DIS and VCC' : 'Put a 470 Ω resistor before the LED'}, then click Replace part.` })
      power.tick(kit, dt); if (!live) return
      const out = Math.max(Math.abs(up.meanAmps), Math.abs(down.meanAmps)), dis = Math.abs(empty.meanAmps), most = Math.max(out, dis), pin = dis > out ? 'DIS' : 'OUT'
      if (heat.add(most, dt) > 2 * MAX_AMPS) { burned = true; live = false; killer = most; hot = pin; set(); kit.touch(); return }
      if (most > MAX_AMPS) kit.trouble({ kind: 'too-much-current', level: 'part', pin, size: most, symptom: `Too much electricity goes through ${pin} of the 555 timer.`, explain: `It is ${amps(most)}, and it can only take ${amps(MAX_AMPS)}. ${pin === 'DIS' ? 'Put a resistor of 1 kΩ or more between DIS and VCC.' : 'Use a bigger resistor, or let a transistor switch the big part.'}` })
      for (const p of ['TRIG', 'THR']) if (kit.used(p) && kit.floating(p)) kit.trouble({ kind: 'floating', level: 'warn', pin: p, symptom: `The 555 timer starts and stops by itself.`, explain: `Nothing holds its ${p} leg at a steady voltage. ${p === 'TRIG' ? 'If a button is on it, add a 10 kΩ resistor from TRIG to VCC.' : 'Connect it to the capacitor that sets the time.'}` })
    },
    read: () => ({ broken: burned || power.broken }),
    main: () => on ? up : down,
    repair() { burned = on = false; heat.clear(); power.repair(); kit.touch() },
  }
}
