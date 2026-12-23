// Voltage regulators. A transistor passes current from IN to OUT, just enough to hold OUT at a fixed voltage above one leg.
import type { Bjt, Source } from '../../sim/circuit/types'
import { BJT, DIODE } from '../../sim/circuit/presets'
import { VT } from '../../sim/circuit/models'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'
import { amps, slow, volts, watts } from './say'

/** Banao has no metal coolers, so it does not say how hot a regulator would get. A real one with a good cooler can lose about this much heat, and more is too much for any. */
const MAX_WATTS = 15
/** Volts from the base of the transistor to OUT at this current */
const lost = (amps: number) => VT * Math.log(amps / BJT.regulator.is)
/** The part that both share: OUT is held `ref` volts above the leg `foot`. It can give `limit` amps, and never more than about one and a half times as much. */
function core(name: string, foot: string, ref: number, limit: number) {
  let kit: Kit, pass: Branch<Bjt>, base: Branch<Source>, aim = ref + lost(0.01); const heat = slow(1)
  return {
    get pass() { return pass },
    set open(open: boolean) { pass.dev.open = open },
    build(k: Kit) {
      kit = k; const a = k.node(), b = k.node()
      k.diode('IN', a, DIODE.regulator); base = k.source(b, foot, aim, 100_000); pass = k.bjt(a, b, 'OUT', BJT.regulator)
    },
    /** More current costs the transistor a little more, so its base has to follow. With too much current it goes down instead, to where the same parts would take just the most. */
    step() {
      const i = Math.max(pass.amps, 1e-9), top = 1.5 * limit, held = i < top / 2 ? Infinity : (kit.volts('OUT') - kit.volts(foot)) * top / i + lost(top)
      const want = Math.min(ref + lost(i), held); if (Math.abs(want - aim) < 1e-4) return false
      aim += (want - aim) / 2; base.dev.volts = aim; kit.touch(); return true
    },
    tick(dt: number) {
      const w = (kit.meanVolts('IN') - kit.meanVolts('OUT')) * pass.meanAmps
      if (pass.meanAmps > limit * 1.05) kit.trouble({ kind: 'too-much-current', level: 'part', pin: 'OUT', size: pass.meanAmps, symptom: `Too much electricity is taken from the ${name}.`, explain: `It can give about ${amps(limit)}, and this is ${amps(pass.meanAmps)}. So its voltage can fall. Take away some of the parts that it powers.` })
      else if (heat.add(w, dt) > MAX_WATTS) kit.trouble({ kind: 'too-much-current', level: 'part', size: w, symptom: `The ${name} is far too hot.`, explain: `It turns ${watts(w)} into heat. That is too much, even with a big metal cooler. Give IN a lower voltage, or power fewer parts.` })
    },
  }
}

export const reg7805: MakeModel = () => {
  let kit: Kit; const c = core('5 V regulator', 'GND', 5, 1), power = powered({ name: '5 V regulator', min: 7, max: 35, over: 3, plus: 'IN', from: 'the + of a 9 V battery', signals: ['OUT'] })
  return {
    build(k) { kit = k; c.build(k); c.open = power.broken; k.resistor('OUT', 'GND', 5600); k.resistor('IN', 'GND', 2200) },
    step: () => c.step(),
    tick(dt) { const was = power.broken; power.tick(kit, dt); if (power.broken) { if (!was) { c.open = true; kit.touch() } } else c.tick(dt) },
    read: () => ({ broken: power.broken }),
    main: () => c.pass,
    repair() { power.repair(); c.open = false; kit.touch() },
  }
}

const REF = 1.25
export const lm317: MakeModel = () => {
  let kit: Kit; const c = core('adjustable regulator', 'ADJ', REF, 1.5)
  return {
    // With nothing on ADJ, a real one gives as much as it can
    build(k) { kit = k; c.build(k); k.resistor('IN', 'ADJ', 1e8) },
    step: () => c.step(),
    tick(dt) {
      c.tick(dt); if (!['IN', 'OUT', 'ADJ'].every(p => kit.used(p))) return
      const v = kit.meanVolts('IN'), out = kit.meanVolts('OUT')
      if (out - kit.meanVolts('ADJ') < REF * 0.95 && v - out < 2.2) kit.trouble({ kind: 'unpowered', level: 'warn', pin: 'IN', symptom: 'The adjustable regulator cannot give the voltage that you set.',
        explain: `${v > 0.5 ? `IN gets only ${volts(v)}.` : 'IN has no power.'} It needs about 2 V more than you want on OUT. Connect IN to a higher voltage, or use a smaller resistor from ADJ to GND.` })
    },
    read: () => ({ broken: false }),
    main: () => c.pass,
  }
}
