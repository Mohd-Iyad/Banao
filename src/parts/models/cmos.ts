// The outputs of the CD4000 chips. They are weaker than those of a 74HC chip, and how weak depends on the supply.
import type { Source } from '../../sim/circuit/types'
import type { Branch, Kit } from './types'
import { amps, slow } from './say'

/** By volts of supply: how much an output resists, and the most it lets through. From the curves of the CD4017B. */
const TABLE = [[3, 900, 0.0015], [5, 400, 0.0055], [10, 190, 0.015], [15, 200, 0.028], [18, 200, 0.034]] as const
export function weakness(v: number): [ohms: number, most: number] {
  const i = Math.max(1, TABLE.findIndex(([at]) => v <= at)), [a, b] = v >= 18 ? [TABLE[3], TABLE[4]] : [TABLE[i - 1], TABLE[i]], t = Math.min(1, Math.max(0, (v - a[0]) / (b[0] - a[0])))
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
/** One output may turn this much electricity into heat, and the whole chip that much */
const ONE_WATTS = 0.1, ALL_WATTS = 0.5
/** An output of the CD4511 that is HIGH is a transistor: it loses this much, and then a little more with the current. It gives 25 mA at most. */
const LOSS = 0.55, STRONG_OHMS = 37, STRONG_AMPS = 0.025

/** The same as outputs() for a 74HC chip. `strong`: HIGH can light an LED at full, as on the CD4511. */
export function cmos(name: string, ids: string[], strong = false) {
  let kit: Kit, burned = false, supply = 0; const heat = slow(1.5), used = new Map<string, { up: Branch<Source>; down: Branch<Source> }>()
  const tune = () => {
    const v = Math.round((kit.volts('VCC') - kit.volts('GND')) * 5) / 5; if (v === supply) return false; supply = v
    const [ohms, most] = weakness(v); for (const o of used.values()) { o.down.dev.ohms = ohms; o.down.dev.limit = most; if (!strong) { o.up.dev.ohms = ohms; o.up.dev.limit = most } }
    return true
  }
  function set(id: string, high: boolean | null): boolean {
    const o = used.get(id); if (!o || o.up.dev.on === (high === true) && o.down.dev.on === (high === false)) return false
    o.up.dev.on = high === true; o.down.dev.on = high === false; return true
  }
  return {
    get burned() { return burned }, set,
    /** Fits the outputs to the supply. True if they changed. */
    tune,
    build(k: Kit) {
      kit = k; used.clear(); supply = 0
      for (const id of ids) if (k.used(id)) {
        // A source of 0 V with a limit is a resistor that lets only so much through
        const up = strong ? k.source(id, 'VCC', -LOSS, STRONG_OHMS) : k.source(id, 'VCC', 0, 400, 0.005), down = k.source(id, 'GND', 0, 400, 0.005)
        up.dev.on = down.dev.on = false; k.resistor(id, 'GND', 1e9); used.set(id, { up, down })
      }
    },
    tick(dt: number) {
      if (burned) return kit.trouble({ kind: 'burned', level: 'part', symptom: `The ${name} burned out.`, explain: `Too much electricity went through its outputs. Put a resistor before each LED, never join an output to GND or VCC, then click Replace part.` })
      let watts = 0, worst = 0, pin = '', flow = 0
      for (const [id, o] of used) {
        const w = Math.abs(o.up.meanWatts) + Math.abs(o.down.meanWatts), i = Math.max(Math.abs(o.up.meanAmps), Math.abs(o.down.meanAmps)), load = Math.max(w / ONE_WATTS, strong ? i / STRONG_AMPS : 0); watts += w
        if (load > worst) { worst = load; pin = id; flow = i }
      }
      const load = Math.max(worst, watts / ALL_WATTS)
      if (heat.add(load, dt) > 2) { burned = true; for (const id of ids) set(id, null); kit.touch(); return }
      if (load > 1) kit.trouble({ kind: 'too-much-current', level: 'part', pin, size: flow, symptom: `Too much electricity goes through ${pin} of the ${name}.`, explain: `It gives ${amps(flow)}, and that makes the chip too hot. Put a resistor of 330 Ω or more between it and the LED.` })
    },
    repair() { burned = false; heat.clear() },
  }
}
