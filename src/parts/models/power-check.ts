// Shared by the modules that need a supply on VCC and GND
import type { Kit } from './types'
import { slow, volts } from './say'

export interface PowerNeeds { name: string; min: number; max: number; /** Volts above `max` that damage it. 1 if not given. */ over?: number; plus?: string; minus?: string; /** The pin of the board that must feed it, when only one will do */ from?: string; signals: string[] }

export function powered(o: PowerNeeds) {
  const plus = o.plus ?? 'VCC', minus = o.minus ?? 'GND', top = o.max + (o.over ?? 1), heat = slow(0.2)
  const now = (kit: Kit) => kit.volts(plus) - kit.volts(minus)
  const source = (kit: Kit) => o.from ?? kit.power(o.min)
  const label = (pin: string) => pin === 'V+' ? 'the red wire' : pin
  return {
    broken: false,
    ok(kit: Kit) { const v = now(kit); return !this.broken && v >= o.min - 0.02 && v < top },
    tick(kit: Kit, dt: number) {
      if (this.broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: `The ${o.name} is damaged.`, explain: `Too much voltage went into it, or its power was the wrong way round. Click Replace part, then connect ${label(plus)} to ${source(kit)} and ${minus} to GND.` })
      if (![plus, minus, ...o.signals].some(p => kit.used(p))) return
      const v = kit.meanVolts(plus) - kit.meanVolts(minus)
      if (heat.add(v > top || v < -1 ? 1 : 0, dt) > 0.8) { this.broken = true; return }
      if (v < -0.5) kit.trouble({ kind: 'reversed', level: 'part', pin: plus, symptom: `The ${o.name} does not work.`, explain: `Its power is the wrong way round. Connect ${label(plus)} to ${source(kit)} and ${minus} to GND.` })
      else if (v > o.max + 0.1) kit.trouble({ kind: 'too-much-voltage', level: 'part', pin: plus, size: v, symptom: `The ${o.name} is getting too much voltage.`, explain: `It is getting ${volts(v)} but it can only take ${volts(o.max)}. Connect ${label(plus)} to ${source(kit)}.` })
      else if (v < o.min - 0.1) {
        const low = v > 0.5 && kit.meanVolts(plus) > 0.5, pin = !kit.used(plus) ? plus : !kit.used(minus) ? minus : kit.meanVolts(plus) > o.min - 0.1 ? minus : plus
        kit.trouble({ kind: 'unpowered', level: 'warn', pin, symptom: `The ${o.name} does not work.`,
          explain: low && pin === plus ? `It is only getting ${volts(v)}. It needs at least ${volts(o.min)}. Connect ${label(plus)} to ${source(kit)}.` : `It has no power. Connect ${label(plus)} to ${source(kit)} and ${minus} to GND.` })
      }
    },
    repair() { this.broken = false; heat.clear() },
  }
}
