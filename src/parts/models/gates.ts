// Chips with logic gates. All five kinds work the same way and differ only in the rule from chips.ts.
import type { Kit, MakeModel } from './types'
import { GATES } from '../chips'
import { input } from './more-lights'
import { outputs } from './outputs'
import { powered } from './power-check'

/** Limits of a real one: 25 mA for one output, 50 mA for the whole chip */
const ONE_AMPS = 0.025, ALL_AMPS = 0.05
const chip = (type: string): MakeModel => () => {
  const { sign, count, rule } = GATES[type], name = `${sign} gate chip`
  const all = Array.from({ length: count }, (_, i) => { const ins = count === 6 ? [`${i + 1}A`] : [`${i + 1}A`, `${i + 1}B`]; return { out: `${i + 1}Y`, ins, seen: ins.map(p => input(p, 'VCC')) } })
  let kit: Kit, used: typeof all = []
  const power = powered({ name, min: 2, max: 6, signals: all.flatMap(g => [g.out, ...g.ins]) }), outs = outputs(name, all.map(g => g.out), ONE_AMPS, ALL_AMPS)
  const live = () => !outs.burned && power.ok(kit)
  return {
    build(k) {
      kit = k; used = all.filter(g => k.used(g.out)); outs.build(k); k.resistor('VCC', 'GND', 100_000)
      // An input takes almost nothing. With nothing on it, it rests LOW here, and the list of faults says what is missing.
      for (const g of all) for (const p of g.ins) k.resistor(p, 'GND', 1e7)
    },
    react() {
      const on = live(), changed: string[] = []
      for (const g of used) {
        g.seen.forEach(s => s.look(kit))
        // A gate that listens to one that has just changed waits its turn. So two gates that hold each other come to rest.
        if (on && g.ins.some(p => changed.some(o => kit.joined(p, o)))) continue
        if (outs.set(g.out, on ? rule(g.seen[0].high, !!g.seen[1]?.high) : null)) changed.push(g.out)
      }
      return changed.length > 0
    },
    tick(dt) {
      if (!outs.burned) power.tick(kit, dt)
      if (outs.burned || live()) outs.tick(dt)
      if (live()) for (const g of used) for (const p of g.ins) if (kit.floating(p)) kit.trouble({ kind: 'floating', level: 'warn', pin: p, symptom: `Output ${g.out} of the ${name} cannot be trusted.`,
        explain: kit.used(p) ? `Nothing holds its input ${p} at a steady voltage. If a button is on it, add a 10 kΩ resistor from ${p} to GND.` : `Nothing is connected to its input ${p}, so the gate has to guess. Connect it to a signal, to VCC or to GND.` })
    },
    read: () => ({ broken: outs.burned || power.broken }),
    repair() { outs.repair(); power.repair(); kit.touch() },
  }
}
export const gates: Record<string, MakeModel> = Object.fromEntries(Object.keys(GATES).map(type => [type, chip(type)]))
