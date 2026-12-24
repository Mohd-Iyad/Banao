// What can be wrong with the signal on an input of a logic chip
import type { Kit } from './types'
import { volts } from './say'

/** A maker promises that anything above this share of the supply is HIGH, and anything below the other one is LOW */
const HIGH = 0.7, LOW = 0.3
/** Seconds that a signal must stand still between the two before it counts. A signal that only passes by is fine. */
const STILL = 0.25

/** An input that nothing holds. `what`: what cannot be trusted then. */
export function loose(kit: Kit, pin: string, name: string, what = `The ${name} cannot be trusted.`) {
  if (!kit.floating(pin)) return
  kit.trouble({ kind: 'floating', level: 'warn', pin, symptom: what,
    explain: kit.used(pin) ? `Nothing holds its input ${pin} at a steady voltage. If a button is on it, add a 10 kΩ resistor from ${pin} to GND.` : `Nothing is connected to its input ${pin}, so the chip has to guess. Connect it to a signal, to VCC or to GND.` })
}

/** Watches for a signal that stands still between LOW and HIGH, such as 3.3 V on a chip that runs on 5 V */
export function between(name: string) {
  const seen = new Map<string, { at: number; time: number }>()
  return (kit: Kit, pins: readonly string[], dt: number) => {
    const ground = kit.volts('GND'), full = kit.volts('VCC') - ground
    for (const pin of pins) {
      const v = kit.volts(pin) - ground; if (v < full * LOW + 0.05 || v > full * HIGH - 0.05 || !kit.used(pin)) continue
      const s = seen.get(pin); if (!s || Math.abs(s.at - v) > 0.03) { seen.set(pin, { at: v, time: 0 }); continue }
      if ((s.time += dt) < STILL) continue
      kit.trouble({ kind: 'wrong-pin', level: 'warn', pin, symptom: `The ${name} may not understand the signal on ${pin}.`,
        explain: `It gets ${volts(v)}. With ${volts(full)} of power, only ${volts(full * HIGH)} or more is surely HIGH, and ${volts(full * LOW)} or less is surely LOW. ${Math.abs(v - 3.3) < 0.15 ? 'Give the chip its power from 3.3 V too.' : 'Look at what is connected to it.'}` })
    }
  }
}
