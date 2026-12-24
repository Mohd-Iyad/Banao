// The outputs of a 74HC chip
import type { Resistor } from '../../sim/circuit/types'
import type { Branch, Kit } from './types'
import { amps, slow } from './say'

/** An output that is on is like a small resistor to its rail. Off is as good as cut. */
const ON = 45, OFF = 1e9
/** `resist`: another resistance for HIGH and for LOW. `one` and `all`: the most amps for one output and for the whole chip. At twice as much it burns out. */
export function outputs(name: string, ids: string[], one: number, all: number, [toPlus, toGround]: [number, number] = [ON, ON]) {
  let kit: Kit, burned = false, killer = 0; const heat = slow(1.5), used = new Map<string, { up: Branch<Resistor>; down: Branch<Resistor> }>()
  /** HIGH, LOW, or null for off. True if something changed. */
  function set(id: string, high: boolean | null): boolean {
    const o = used.get(id); if (!o) return false
    const up = high === true ? toPlus : OFF, down = high === false ? toGround : OFF; if (o.up.dev.ohms === up && o.down.dev.ohms === down) return false
    o.up.dev.ohms = up; o.down.dev.ohms = down; return true
  }
  return {
    get burned() { return burned }, set,
    build(k: Kit) { kit = k; used.clear(); for (const id of ids) if (k.used(id)) used.set(id, { up: k.resistor('VCC', id, OFF), down: k.resistor(id, 'GND', OFF) }) },
    tick(dt: number) {
      if (burned) return kit.trouble({ kind: 'burned', level: 'part', symptom: `The ${name} burned out.`, explain: `${amps(killer)} went through it. All its outputs together can give about ${amps(all)}. Put a 470 Ω resistor before each LED, then click Replace part.` })
      let most = 0, pin = '', up = 0, down = 0
      for (const [id, o] of used) { const a = Math.abs(o.up.meanAmps), b = Math.abs(o.down.meanAmps); up += a; down += b; if (Math.max(a, b) > most) { most = Math.max(a, b); pin = id } }
      const sum = Math.max(up, down)
      if (heat.add(Math.max(most / one, sum / all), dt) > 2) { burned = true; killer = sum; for (const id of ids) set(id, null); kit.touch(); return }
      if (most > one) kit.trouble({ kind: 'too-much-current', level: 'part', pin, size: most, symptom: `Too much electricity goes through ${pin} of the ${name}.`, explain: `It gives ${amps(most)}. One output can give ${amps(one)} at most. Put a 470 Ω resistor between it and the LED.` })
      else if (sum > all) kit.trouble({ kind: 'too-much-current', level: 'part', size: sum, symptom: `The ${name} works too hard.`, explain: `Its outputs give ${amps(sum)} together. A real chip can give ${amps(all)}. Use a bigger resistor for each LED, such as 470 Ω.` })
    },
    repair() { burned = false; heat.clear() },
  }
}
